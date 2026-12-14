import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { fechasSemaforoPorOf } from '@/lib/sap/fechasSemaforo';
import { fetchSAP, SAP_BASE_URL } from '@/lib/sap';
import { familiasDeArticulos, esFamiliaSuperficies } from '@/lib/sap/familiasItems';
import { barrerOfCerradasSap } from '@/lib/fibra/cierreSap';

async function fetchSapQueryPages(baseUrl: string, sessionId: string, queryName: string): Promise<any[]> {
    const headers = {
        Cookie: `B1SESSION=${sessionId}`,
        Prefer: 'odata.maxpagesize=1000'
    }
    let url: string | null = `${baseUrl}/SQLQueries('${queryName}')/List`
    const rows: any[] = []

    for (let page = 0; page < 15 && url; page++) {
        const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
        if (!res.ok) break
        const data = await res.json()
        if (Array.isArray(data.value)) rows.push(...data.value)
        const next = data['@odata.nextLink'] as string | undefined
        if (!next) break
        url = next.startsWith('http') ? next : `${baseUrl}/${String(next).replace(/^\//, '')}`
    }

    return rows
}

// Carga automática (vercel.json): lunes a viernes a las 12:00 m. y 4:00 p. m. hora Colombia (17:00 y 21:00 UTC).
// Es la misma carga del botón "Cargar Órdenes" / "Actualizar SAP".
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
    try {
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

        let rawRows: any[] = [];
        let marmolRawRows: any[] = [];
        let fetchedFromSap = false;

        // Helper para normalizar fechas de SAP o Cloudflare a formato ISO YYYY-MM-DDTHH:mm:ss sin desfasar zona horaria
        const formatSapDate = (raw: any): string | null => {
            if (!raw) return null;
            const str = String(raw).trim();
            if (!str || str === 'null' || str === 'undefined') return null;
            if (/^\d{8}$/.test(str)) {
                return `${str.substring(0, 4)}-${str.substring(4, 6)}-${str.substring(6, 8)}T00:00:00`;
            }
            const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (match) {
                return `${match[1]}-${match[2]}-${match[3]}T00:00:00`;
            }
            const parsed = new Date(str);
            if (!isNaN(parsed.getTime())) {
                const y = parsed.getFullYear();
                const m = String(parsed.getMonth() + 1).padStart(2, '0');
                const d = String(parsed.getDate()).padStart(2, '0');
                return `${y}-${m}-${d}T00:00:00`;
            }
            return null;
        };

        const cloudflareBaseUrl = process.env.SEMAFORO_API_URL 
            ? process.env.SEMAFORO_API_URL.replace(/\/semaforo\/?$/, '')
            : "https://bags-julie-vegetarian-ohio.trycloudflare.com";
        const cloudflareApiKey = process.env.SEMAFORO_API_KEY || '';

        let fibraExtraMap = new Map<string, any>();

        // 1. Consultar SAP Service Layer directamente (fuente primaria con U_FRealLiberacion para fecha ideal)
        try {
            console.log('Consultando órdenes directamente en SAP Service Layer...');
            const sapUrl = process.env.SAP_API_URL || 'https://200.7.96.194:50000/b1s/v1/Login';
            const sapDb = process.env.SAP_COMPANY_DB || 'Firplak_SA';
            const sapUser = process.env.SAP_USERNAME || 'manager';
            const sapPass = process.env.SAP_PASSWORD;

            const loginUrl = sapUrl.endsWith('/Login') ? sapUrl : `${sapUrl.replace(/\/$/, '')}/Login`;
            const loginRes = await fetch(loginUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ CompanyDB: sapDb, Password: sapPass, UserName: sapUser }),
                signal: AbortSignal.timeout(12000)
            });

            if (loginRes.ok) {
                const loginData = await loginRes.json();
                const sessionId = loginData.SessionId;
                if (sessionId) {
                    const baseUrl = loginUrl.replace('/Login', '');
                    const [genResult, marmolResult] = await Promise.allSettled([
                        fetchSapQueryPages(baseUrl, sessionId, 'ordenes_pendientes_clean'),
                        fetchSapQueryPages(baseUrl, sessionId, 'ordenes_marmol_sl136')
                    ]);
                    const genRows = genResult.status === 'fulfilled' ? genResult.value : [];
                    const marmolRows = marmolResult.status === 'fulfilled' ? marmolResult.value : [];

                    if (genRows.length > 0) {
                        rawRows = genRows;
                        fetchedFromSap = true;
                        console.log(`SAP Service Layer (general) devolvió ${rawRows.length} órdenes liberadas.`);
                    }

                    if (marmolRows.length > 0) {
                        marmolRawRows = marmolRows;
                        console.log(`SAP Service Layer (Mármol Sintético) devolvió ${marmolRawRows.length} órdenes.`);
                    }
                }
            }
        } catch (sapErr) {
            console.warn('Fallo o timeout conectando a SAP Service Layer directo:', sapErr);
        }

        // 2. Si no se obtuvieron datos directos de SAP, intentar API Cloudflare como fallback
        if (rawRows.length === 0 || marmolRawRows.length === 0) {
            try {
                console.log('Intentando fallback vía API Cloudflare...');
                const [cfMarmolRes, cfGenRes, cfFibraRes] = await Promise.allSettled([
                    fetch(`${cloudflareBaseUrl}/ordenes_marmol/`, {
                        headers: { 'api-key': cloudflareApiKey },
                        cache: 'no-store',
                        signal: AbortSignal.timeout(12000)
                    }),
                    fetch(`${cloudflareBaseUrl}/ordenesliberadasms`, {
                        headers: { 'api-key': cloudflareApiKey },
                        cache: 'no-store',
                        signal: AbortSignal.timeout(12000)
                    }),
                    fetch(`${cloudflareBaseUrl}/ordenes_fibra/`, {
                        headers: { 'api-key': cloudflareApiKey },
                        cache: 'no-store',
                        signal: AbortSignal.timeout(12000)
                    })
                ]);

                if (marmolRawRows.length === 0 && cfMarmolRes.status === 'fulfilled' && cfMarmolRes.value.ok) {
                    const mData = await cfMarmolRes.value.json();
                    const mItems = Array.isArray(mData) ? mData : (mData.response || []);
                    if (mItems.length > 0) marmolRawRows = mItems;
                }

                if (rawRows.length === 0 && cfGenRes.status === 'fulfilled' && cfGenRes.value.ok) {
                    const gData = await cfGenRes.value.json();
                    const gItems = Array.isArray(gData) ? gData : (gData.response || []);
                    if (gItems.length > 0) {
                        rawRows = gItems;
                        fetchedFromSap = true;
                    }
                }

                if (cfFibraRes.status === 'fulfilled' && cfFibraRes.value.ok) {
                    const fData = await cfFibraRes.value.json();
                    const fItems = Array.isArray(fData) ? fData : (fData.response || []);
                    fItems.forEach((item: any) => {
                        const doc = String(item.orden_fabricacion || item.DocNum);
                        fibraExtraMap.set(doc, item);
                    });
                }
            } catch (cfErr) {
                console.warn('Fallo en API Cloudflare:', cfErr);
            }
        }

        // Helper para distinguir SKUs que NO pertenecen a Mármol Sintético / Fibra / Vaciado (Muebles, Empaque, Cajas, Insumos)
        const isNonMarmolSku = (sku: string, desc?: string) => {
            if (/^(VHPT|VTIN|VHEM|VEXH|VMUB|MUEB|PEMP|CEMP|PZCO|CMPD)/i.test(sku)) return true;
            if (desc && /^CAJA\s/i.test(desc.trim())) return true;
            return false;
        };

        // 3. Mapear datos para el frontend (page.tsx), Power Automate y Supabase
        const mappedRows = rawRows.map(item => {
            const docNum = item.DocNum || item.orden_fabricacion || '';
            const typeStr = item.Type === 'S' ? 'Estándar' : (item.Type === 'D' ? 'Desmontar' : (item.type || 'Especial'));
            const statusStr = item.Status === 'R' ? 'Liberado' : (item.Status === 'L' ? 'Cerrado' : (item.Status === 'C' ? 'Cancelado' : (item.Status || 'Planificado')));
            const plannedQty = Number(item.PlannedQty !== undefined ? item.PlannedQty : (item['Cant.Planificada'] !== undefined ? item['Cant.Planificada'] : item.cantidad)) || 1;
            const cmpltQty = Number(item.CmpltQty !== undefined ? item.CmpltQty : (item['Cant.Completada'] !== undefined ? item['Cant.Completada'] : 0)) || 0;
            const pendienteQty = item.Pendiente !== undefined ? Number(item.Pendiente) : (item['PENDIENTE-OJO cuando sea superior a 1'] !== undefined ? Number(item['PENDIENTE-OJO cuando sea superior a 1']) : (plannedQty - cmpltQty));
            const prodDesc = item.ItemName || item.Itemname || item.producto_descripcion || '';

            const fechaFin = formatSapDate(item.DueDate || item['Fecha Finalización'] || item.fecha_entrega_estimada);
            const fechaFab = formatSapDate(item.PostDate || item['Fecha Fabricación'] || item.fecha_liberacion || item.StartDate) || '';

            const rawIdeal = item.U_FRealLiberacion ||
                             item['fecha_ideal_producción'] ||
                             item['fecha_ideal_produccion'] ||
                             item['fecha_ideal_producci n'] ||
                             item.fecha_ideal_produccion ||
                             item.U_FLiberacionPlan ||
                             item.U_FechaLibToc ||
                             item.fecha_liberacion ||
                             item.RlsDate ||
                             fechaFin;
            const fechaIdeal = formatSapDate(rawIdeal) || fechaFin;

            const extraFibra = fibraExtraMap.get(String(docNum));

            return {
                docNum: docNum,
                tipo: typeStr,
                status: statusStr,
                fechaFabricacion: fechaFab,
                fechaFinalizacion: fechaFin || '',
                fechaCierre: item.CloseDate ? formatSapDate(item.CloseDate) : null,
                codigoCliente: item.CardCode || item.cliente || '',
                nombreSN: item.CardName || item.Cliente || item.cliente || 'FIRPLAK S A',
                itemCode: item.ItemCode || item.producto_sku || '',
                itemName: prodDesc,
                almacen: item.Warehouse || item.almacen || '',
                cantPlanificada: plannedQty,
                cantCompletada: cmpltQty,
                pendiente: pendienteQty,
                usuario: item.U_name || item.U_NAME || item.usuario || 'Sistema SAP',

                orden_fabricacion: String(docNum),
                // Orden de venta: la trae el endpoint de Fibra de Sistemas (la consulta general no la tiene). Nunca el Nº de la OF
                numero_pedido: String(extraFibra?.numero_pedido || item.numero_pedido || item.OriginNum || "").split("-")[0].trim(), // solo la OV (sin "-004-004")
                producto_sku: item.ItemCode || item.producto_sku || '',
                producto_descripcion: prodDesc,
                color: item.color || '',
                cantidad: plannedQty,
                cliente: item.CardName || item.Cliente || item.cliente || 'FIRPLAK S A',
                comentario: item.comentarios || item.comentario || '',
                fecha_entrega_estimada: fechaFin,
                fecha_ideal_produccion: fechaIdeal,
                tamano: item.tamano || '',
                linea: item.U_Linea || item.linea || 'F02',
                molde_sku: item.molde_sku || '',
                molde_descripcion: item.molde_descripcion || prodDesc,
                kilos_gelcoat: item['Kilos Gelcoat'] !== undefined && item['Kilos Gelcoat'] !== null ? Number(item['Kilos Gelcoat']) : null,
                componentes: extraFibra ? extraFibra.componentes : (item.componentes || null),
                modificado_por: 'Sistema SAP'
            };
        });

        // Superficies (RTM / Inyección): se reconocen por la familia del artículo en SAP (U_Familia RTM o RTMM) y no
        // entran a MS ni a FV (el prefijo no sirve: VCOC también es de MS y PPRD de FV). Sin familia conocida no se mueven.
        let familiasSku = new Map<string, string>();
        try {
            familiasSku = await familiasDeArticulos([
                ...mappedRows.map(r => r.producto_sku),
                ...marmolRawRows.map((r: any) => r.producto_sku || r.ItemCode)
            ]);
        } catch (e) {
            console.warn('[ordenes-liberadas] no se pudo consultar la familia de los artículos:', e);
        }
        const esRtm = (sku: string | undefined | null) => esFamiliaSuperficies(familiasSku.get(String(sku || '').trim()));

        // 4. Preparar los registros EXCLUSIVOS de Mármol Sintético para la tabla 'ordenes_fabricacion'
        let msUpsertBatch: any[] = [];

        if (marmolRawRows.length > 0) {
            msUpsertBatch = marmolRawRows.filter((item: any) => !esRtm(item.producto_sku || item.ItemCode)).map(item => {
                const rawDesc = (item.producto_descripcion || item.ItemName || '').trim();
                // Se conserva la descripción completa de SAP (incluye sufijos como "(CAJA CERRADA)")
                const cleanDesc = rawDesc;

                const rawIdeal = item.U_FRealLiberacion ||
                                 item.fecha_ideal_produccion ||
                                 item['fecha_ideal_producción'] ||
                                 item['fecha_ideal_produccion'] ||
                                 item['fecha_ideal_producci n'] ||
                                 item.U_FLiberacionPlan ||
                                 item.fecha_liberacion ||
                                 item.RlsDate ||
                                 item.fecha_entrega_estimada ||
                                 item.DueDate;
                const rawFin = item.fecha_entrega_estimada || item.DueDate;
                const fechaFin = formatSapDate(rawFin);
                const fechaIdeal = formatSapDate(rawIdeal) || fechaFin;

                return {
                    orden_fabricacion: String(item.orden_fabricacion || item.DocNum),
                    numero_pedido: item.numero_pedido || String(item.orden_fabricacion || item.DocNum),
                    producto_sku: item.producto_sku || item.ItemCode || '',
                    producto_descripcion: cleanDesc,
                    cantidad: Number(item.cantidad || item.PlannedQty) || 1,
                    cliente: item.cliente || item.CardName || 'FIRPLAK S A',
                    comentario: item.comentarios || item.comentario || '',
                    fecha_entrega_estimada: fechaFin,
                    fecha_ideal_produccion: fechaIdeal,
                    tamano: item.tamano || '',
                    linea: item.linea || 'F02',
                    molde_sku: item.molde_sku || '',
                    molde_descripcion: item.molde_descripcion || '',
                    kilos_gelcoat: item.kilos_gelcoat !== undefined && item.kilos_gelcoat !== null ? Number(item.kilos_gelcoat) : null,
                    modificado_por: 'Sistema SAP'
                };
            });
        } else if (process.env.MS_RESPALDO_LISTA_GENERAL === '1') {
            // La lista general trae las órdenes de TODAS las plantas (muebles, espejos, herrajes, fibra…) y el filtro por
            // prefijo no alcanza: si la consulta de Mármol (SAP ordenes_marmol_sl136 o el túnel de Sistemas) no responde,
            // NO se usa salvo que se active a propósito. Así el Control de Piso MS no se llena con órdenes de otras plantas.
            msUpsertBatch = mappedRows
                .filter(r => !isNonMarmolSku(r.producto_sku, r.producto_descripcion) && !esRtm(r.producto_sku))
                .map(r => {
                    const rawDesc = (r.producto_descripcion || r.itemName || '').trim();
                    // Se conserva la descripción completa de SAP (incluye sufijos como "(CAJA CERRADA)")
                    const cleanDesc = rawDesc;
                    return {
                        orden_fabricacion: r.orden_fabricacion,
                        numero_pedido: r.numero_pedido,
                        producto_sku: r.producto_sku,
                        producto_descripcion: cleanDesc,
                        cantidad: r.cantidad,
                        cliente: r.cliente,
                        comentario: r.comentario,
                        fecha_entrega_estimada: r.fecha_entrega_estimada,
                        fecha_ideal_produccion: r.fecha_ideal_produccion,
                        tamano: r.tamano,
                        linea: r.linea,
                        molde_sku: r.molde_sku,
                        molde_descripcion: r.molde_descripcion,
                        kilos_gelcoat: r.kilos_gelcoat,
                        modificado_por: 'Sistema SAP'
                    };
                });
        } else {
            console.warn('[ordenes-liberadas] La consulta de órdenes de Mármol no respondió: no se actualiza ordenes_fabricacion (MS) en esta corrida.');
        }

        // Sincronizar catálogo de productos en 'productos' para asegurar que el join en query_ordenes_fabricacion siempre funcione
        const productosMap = new Map<string, { producto_sku: string; producto_descripcion: string }>();
        msUpsertBatch.forEach(item => {
            if (item.producto_sku && item.producto_descripcion) {
                productosMap.set(item.producto_sku, {
                    producto_sku: item.producto_sku,
                    producto_descripcion: item.producto_descripcion
                });
            }
        });
        const productosBatch = Array.from(productosMap.values());
        if (productosBatch.length > 0) {
            await supabase.from('productos').upsert(productosBatch, { onConflict: 'producto_sku' });
        }

        // Upsert a la tabla ordenes_fabricacion (Mármol Sintético / Vaciado / Fibra / Pintura)
        if (msUpsertBatch.length > 0) {
            // Consultar órdenes ya cerradas o canceladas (pendiente = false) en Supabase para NO reactivarlas
            const { data: nonPendingRows } = await supabase
                .from('ordenes_fabricacion')
                .select('orden_fabricacion')
                .eq('pendiente', false);

            const nonPendingSet = new Set((nonPendingRows || []).map(r => String(r.orden_fabricacion)));

            // Filtrar batch excluyendo las órdenes marcadas como no pendientes / canceladas / eliminadas
            const cleanBatch = msUpsertBatch.filter(item => !nonPendingSet.has(String(item.orden_fabricacion)));

            const BATCH_SIZE = 50;
            for (let i = 0; i < cleanBatch.length; i += BATCH_SIZE) {
                const batch = cleanBatch.slice(i, i + BATCH_SIZE);
                const { error } = await supabase
                    .from('ordenes_fabricacion')
                    .upsert(batch, { onConflict: 'orden_fabricacion' });
                if (error) {
                    console.error('Error upserting ordenes_fabricacion (MS):', error);
                }
            }
            console.log(`Upserted ${cleanBatch.length} Mármol Sintético orders to ordenes_fabricacion (excluidas ${msUpsertBatch.length - cleanBatch.length} canceladas/cerradas).`);

            // Cierre automático de órdenes que ya completaron 100% en CEDI y están cerradas en SAP.
            // Regla: Si cedi >= cantidad, todos los pasos en planta están en 0 y ya no vienen en la lista de liberadas de SAP,
            // se marcan como pendiente = false para no saturar Control de Piso.
            try {
                const sapActiveSet = new Set(mappedRows.map(r => String(r.orden_fabricacion)).filter(Boolean));
                const { data: pendingPlantOrders } = await supabase
                    .from('query_ordenes_fabricacion')
                    .select('id, orden_fabricacion, cantidad, cedi, pintura, vaciado, pulido, acabado, empaque, digitado, transito')
                    .eq('pendiente', true);

                if (pendingPlantOrders && pendingPlantOrders.length > 0) {
                    const pasosEval = ['pintura', 'vaciado', 'pulido', 'acabado', 'empaque', 'digitado', 'transito'];
                    const idsToClose = pendingPlantOrders
                        .filter(ord => {
                            const cant = Number(ord.cantidad) || 0;
                            const cedi = Number(ord.cedi) || 0;
                            const stepsZero = pasosEval.every(p => (Number((ord as any)[p]) || 0) === 0);
                            const ofDoc = String(ord.orden_fabricacion);
                            return cant > 0 && cedi >= cant && stepsZero && !sapActiveSet.has(ofDoc);
                        })
                        .map(o => o.id)
                        .filter(Boolean);

                    if (idsToClose.length > 0) {
                        const { error: closeErr } = await supabase
                            .from('ordenes_fabricacion')
                            .update({
                                pendiente: false,
                                fecha_entrega_real: new Date().toISOString(),
                                modificado_por: 'Sistema SAP (Cierre Automático)'
                            })
                            .in('id', idsToClose);

                        if (!closeErr) {
                            console.log(`✅ Cierre automático: ${idsToClose.length} órdenes finalizadas en CEDI y cerradas en SAP fueron marcadas como pendiente = false.`);
                        } else {
                            console.error('Error en cierre automático de órdenes:', closeErr);
                        }
                    }
                }
            } catch (autoCloseErr) {
                console.warn('Advertencia evaluando cierre automático de órdenes:', autoCloseErr);
            }
        }

        // 4. Preparar y sincronizar registros de Fibra de Vidrio para la tabla 'ordenes_fabricacion_fibra'
        const isFibraSku = (sku: string, desc?: string) => {
            if (/^(VHPT|VTIN|VHEM|PPRD)/i.test(sku)) return true;
            if (desc) {
                const upper = desc.toUpperCase();
                if (upper.includes('HIDROMASAJE') || upper.includes('BAÑERA') || upper.includes('JACUZZI') || upper.includes('SPA ') || upper.includes('TINA ') || upper.includes('FALDON')) {
                    return true;
                }
            }
            return false;
        };

        const fibraRows = mappedRows.filter(r => isFibraSku(r.producto_sku, r.producto_descripcion) && !esRtm(r.producto_sku));

        // Pedido vinculado (orden de venta) de las OF de Fibra: la consulta directa de SAP no lo trae (solo el respaldo de
        // Cloudflare), así que se completa con el "Pedido vinculado" de la OF en SAP (ProductionOrderOriginNumber),
        // de a 20 OF por consulta y una consulta a la vez. Si SAP no responde, el pedido queda como venía.
        const sinPedido = fibraRows.filter(r => !String(r.numero_pedido || '').trim() && /^\d+$/.test(String(r.orden_fabricacion)));
        for (let i = 0; i < sinPedido.length; i += 20) {
            const lote = sinPedido.slice(i, i + 20);
            try {
                const filtro = lote.map(r => `DocumentNumber eq ${r.orden_fabricacion}`).join(' or ');
                const res = await fetchSAP(`${SAP_BASE_URL}/ProductionOrders?$select=DocumentNumber,ProductionOrderOriginNumber&$filter=${encodeURIComponent(filtro)}`,
                    { method: 'GET', headers: { Prefer: 'odata.maxpagesize=50' } });
                if (!res.ok) { console.warn(`[ordenes-liberadas] SAP no entregó el pedido vinculado (${res.status})`); continue; }
                const pedidos = new Map<string, string>(((await res.json()).value || [])
                    .filter((o: any) => o.ProductionOrderOriginNumber)
                    .map((o: any) => [String(o.DocumentNumber), String(o.ProductionOrderOriginNumber)]));
                for (const r of lote) { const p = pedidos.get(String(r.orden_fabricacion)); if (p) r.numero_pedido = p; }
            } catch (e) {
                console.warn('[ordenes-liberadas] Error trayendo el pedido vinculado de SAP:', e);
            }
        }
        let totalFibraUpserted = 0;
        let avisoFechasSemaforo: string | null = null;

        if (fibraRows.length > 0) {
            const { data: nonPendingFibra } = await supabase
                .from('ordenes_fabricacion_fibra')
                .select('orden_fabricacion, modificado_por')
                .eq('pendiente', false);

            // Las cerradas a mano (o canceladas) no se reactivan. Las que cerró el cierre automático porque no vinieron
            // en una carga de SAP sí: si SAP las vuelve a traer liberadas, siguen abiertas (caso OF 2264019, 17/11/2026).
            const CIERRE_AUTO = 'Sistema SAP (Cierre automático)';
            const nonPendingFibraSet = new Set((nonPendingFibra || []).filter(r => r.modificado_por !== CIERRE_AUTO).map(r => String(r.orden_fabricacion)));
            const reactivarFibra = new Set((nonPendingFibra || []).filter(r => r.modificado_por === CIERRE_AUTO).map(r => String(r.orden_fabricacion)));

            // 4.1 Las 4 fechas del Semáforo (T, Real Liberación, W y AF) viajan en el mismo upsert de la orden
            // (un upsert aparte solo con las fechas viola el NOT NULL de cantidad y no guardaba nada).
            // Si el Semáforo no responde, las órdenes se cargan igual y las fechas guardadas no se tocan.
            let fechas: Awaited<ReturnType<typeof fechasSemaforoPorOf>> | null = null;
            try {
                fechas = await fechasSemaforoPorOf();
            } catch (errSem: any) {
                avisoFechasSemaforo = `No se actualizaron las fechas del Semáforo (se conservan las anteriores): ${errSem?.message || errSem}`;
            }
            const ahoraFechas = new Date().toISOString();
            const sinFecha = { fecha_entrega_lote: null, fecha_real_liberacion: null, fecha_ideal_entrega_produccion: null, fecha_prometida_entrega: null };

            const cleanFibraBatch = fibraRows
                .filter(item => !nonPendingFibraSet.has(String(item.orden_fabricacion)))
                .map(r => ({
                    orden_fabricacion: String(r.orden_fabricacion),
                    numero_pedido: String(r.numero_pedido || ""),
                    producto_sku: r.producto_sku,
                    cantidad: r.cantidad,
                    fecha_entrega_estimada: r.fecha_entrega_estimada,
                    fecha_ideal_produccion: r.fecha_ideal_produccion,
                    pendiente: true,
                    cliente: r.cliente,
                    comentario: r.comentario,
                    tamano: r.tamano,
                    linea: r.linea,
                    molde_sku: r.molde_sku,
                    molde_descripcion: r.molde_descripcion,
                    kilos_gelcoat: r.kilos_gelcoat,
                    componentes: r.componentes || null,
                    // Unidades ya completadas (recibidas) en SAP: cuentan como CEDI aunque no se registraran en planta
                    cantidad_completada_sap: Number(r.cantCompletada) || 0,
                    modificado_por: 'Sistema SAP',
                    ...(reactivarFibra.has(String(r.orden_fabricacion)) ? { fecha_entrega_real: null } : {}),
                    ...(fechas ? {
                        ...(fechas.get(String(r.orden_fabricacion).trim()) ?? sinFecha),
                        fechas_semaforo_actualizadas: ahoraFechas
                    } : {})
                }));

            const BATCH_SIZE = 50;
            let sinColumnaCompletada = false;
            for (let i = 0; i < cleanFibraBatch.length; i += BATCH_SIZE) {
                let batch: Record<string, unknown>[] = cleanFibraBatch.slice(i, i + BATCH_SIZE);
                if (sinColumnaCompletada) batch = batch.map(({ cantidad_completada_sap, ...resto }) => resto);
                let { error: errFibra } = await supabase
                    .from('ordenes_fabricacion_fibra')
                    .upsert(batch, { onConflict: 'orden_fabricacion' });
                // Sin la columna cantidad_completada_sap (falta fibra_completada_sap.sql): se guardan las órdenes sin ella
                if (errFibra && /cantidad_completada_sap/i.test(errFibra.message)) {
                    sinColumnaCompletada = true;
                    batch = batch.map(({ cantidad_completada_sap, ...resto }) => resto);
                    ({ error: errFibra } = await supabase.from('ordenes_fabricacion_fibra').upsert(batch, { onConflict: 'orden_fabricacion' }));
                }
                if (errFibra) {
                    console.error('Error upserting ordenes_fabricacion_fibra:', errFibra);
                    if (fechas && !avisoFechasSemaforo) {
                        avisoFechasSemaforo = /column .*(fecha_entrega_lote|fecha_real_liberacion|fecha_ideal_entrega_produccion|fecha_prometida_entrega|fechas_semaforo_actualizadas).* does not exist|Could not find the '(fecha|fechas_semaforo)/i.test(errFibra.message)
                            ? 'Faltan las columnas de fechas del Semáforo: ejecute fibra_fechas_semaforo.sql en Supabase.'
                            : `No se pudieron guardar las órdenes de Fibra con sus fechas: ${errFibra.message}`;
                    }
                } else {
                    totalFibraUpserted += batch.length;
                }
            }
            console.log(`Upserted ${cleanFibraBatch.length} Fibra orders to ordenes_fabricacion_fibra.`);

            if (fechas && !avisoFechasSemaforo) {
                const sinDatos = cleanFibraBatch.filter(r => !fechas!.has(String(r.orden_fabricacion).trim())).length;
                if (sinDatos > 0) avisoFechasSemaforo = `${sinDatos} OF de Fibra no están en el Semáforo: quedaron sin sus 4 fechas.`;
            }
            if (avisoFechasSemaforo) console.warn('Fechas Semáforo:', avisoFechasSemaforo)
        }

        let totalFibraCerradas = 0
        if (fetchedFromSap && rawRows.length > 0) {
            const sapAbiertas = new Set(
                rawRows
                    .map(item => String(item.DocNum || item.orden_fabricacion || '').trim())
                    .filter(Boolean)
            )

            const { data: fibraAbiertas, error: fibraAbiertasErr } = await supabase
                .from('ordenes_fabricacion_fibra')
                .select('orden_fabricacion')
                .eq('pendiente', true)

            if (fibraAbiertasErr) {
                console.error('Error listando órdenes de fibra abiertas:', fibraAbiertasErr)
            } else {
                const ausentes = (fibraAbiertas || [])
                    .map(o => String(o.orden_fabricacion))
                    .filter(of => of && !sapAbiertas.has(of))

                // No basta con que la OF no venga en la consulta (una carga incompleta cerraba OF liberadas): se confirma
                // en SAP que ya no está Liberada. Si SAP no responde, no se cierra nada (nunca un cierre sin confirmar).
                const porCerrar: string[] = []
                for (let i = 0; i < ausentes.length; i += 20) {
                    const lote = ausentes.slice(i, i + 20)
                    const numericas = lote.filter(of => /^[0-9]+$/.test(of))
                    if (numericas.length === 0) continue
                    try {
                        const filtro = numericas.map(of => `DocumentNumber eq ${of}`).join(' or ')
                        const res = await fetchSAP(`${SAP_BASE_URL}/ProductionOrders?$select=DocumentNumber,ProductionOrderStatus&$filter=${encodeURIComponent(filtro)}`,
                            { method: 'GET', headers: { Prefer: 'odata.maxpagesize=50' } })
                        if (!res.ok) { console.warn(`[ordenes-liberadas] SAP no confirmó el estado de ${numericas.length} OF de fibra (${res.status}): no se cierran`); continue }
                        const estado = new Map<string, string>(((await res.json()).value || []).map((o: any) => [String(o.DocumentNumber), String(o.ProductionOrderStatus)]))
                        for (const of of numericas) {
                            const e = estado.get(of)
                            if (e && e !== 'boposReleased') porCerrar.push(of)
                        }
                    } catch (e) {
                        console.warn('[ordenes-liberadas] Error confirmando en SAP el cierre de OF de fibra:', e)
                    }
                }

                for (let i = 0; i < porCerrar.length; i += 100) {
                    const lote = porCerrar.slice(i, i + 100)
                    const { error: closeErr } = await supabase
                        .from('ordenes_fabricacion_fibra')
                        .update({
                            pendiente: false,
                            fecha_entrega_real: new Date().toISOString(),
                            modificado_por: 'Sistema SAP (Cierre automático)'
                        })
                        .in('orden_fabricacion', lote)

                    if (closeErr) {
                        console.error('Error cerrando órdenes de fibra ausentes en SAP:', closeErr)
                    } else {
                        totalFibraCerradas += lote.length
                    }
                }

                if (totalFibraCerradas > 0) {
                    console.log(`Cierre fibra: ${totalFibraCerradas} órdenes ya cerradas en SAP se ocultaron del control de piso.`)
                }
            }
        }

        // 5. Superficies (RTM): órdenes liberadas de la familia RTM/RTMM → ordenes_fabricacion_rtm
        let totalRtm = 0
        let totalRtmCerradas = 0
        let avisoRtm: string | null = null
        const rtmRows = mappedRows.filter(r => esRtm(r.producto_sku))
        try {
            const { data: rtmNoPend, error: errRtm } = await supabase.from('ordenes_fabricacion_rtm').select('orden_fabricacion, modificado_por').eq('pendiente', false)
            if (errRtm) throw new Error(/ordenes_fabricacion_rtm|relation|schema cache/i.test(errRtm.message) ? 'Faltan las tablas de Superficies: ejecute superficies_rtm.sql en Supabase.' : errRtm.message)
            // Cerradas a mano no se reactivan; las del cierre automático sí, si SAP las vuelve a traer liberadas
            const CIERRE_AUTO_RTM = 'Sistema SAP (Cierre automático)'
            const cerradasMano = new Set((rtmNoPend || []).filter(r => r.modificado_por !== CIERRE_AUTO_RTM).map(r => String(r.orden_fabricacion)))
            const reactivar = new Set((rtmNoPend || []).filter(r => r.modificado_por === CIERRE_AUTO_RTM).map(r => String(r.orden_fabricacion)))
            let fechasRtm: Awaited<ReturnType<typeof fechasSemaforoPorOf>> | null = null
            if (rtmRows.length) { try { fechasRtm = await fechasSemaforoPorOf() } catch { fechasRtm = null } }
            const vacio = (v: any) => (v === '' || v === undefined ? null : v)
            const lote = rtmRows.filter(r => !cerradasMano.has(String(r.orden_fabricacion))).map(r => ({
                orden_fabricacion: String(r.orden_fabricacion),
                numero_pedido: String(r.numero_pedido || ''),
                producto_sku: r.producto_sku,
                producto_descripcion: r.producto_descripcion,
                familia: familiasSku.get(String(r.producto_sku || '').trim()) || null,
                cantidad: Number(r.cantidad) || 1,
                cantidad_completada_sap: Number(r.cantCompletada) || 0,
                cliente: r.cliente,
                comentario: r.comentario,
                fecha_entrega_estimada: vacio(r.fecha_entrega_estimada),
                fecha_ideal_produccion: vacio(r.fecha_ideal_produccion),
                pendiente: true,
                modificado_por: 'Sistema SAP',
                updated_at: new Date().toISOString(),
                ...(reactivar.has(String(r.orden_fabricacion)) ? { fecha_entrega_real: null } : {}),
                ...(fechasRtm ? { ...(fechasRtm.get(String(r.orden_fabricacion).trim()) ?? {}), fechas_semaforo_actualizadas: new Date().toISOString() } : {})
            }))
            for (let i = 0; i < lote.length; i += 100) {
                const { error } = await supabase.from('ordenes_fabricacion_rtm').upsert(lote.slice(i, i + 100), { onConflict: 'orden_fabricacion' })
                if (error) throw new Error(`No se pudieron guardar las órdenes de Superficies: ${error.message}`)
                totalRtm += Math.min(100, lote.length - i)
            }
            // Cierre: las pendientes que ya no vienen liberadas se cierran solo si SAP confirma que no están Liberadas
            if (fetchedFromSap && rawRows.length > 0) {
                const abiertasSap = new Set(rawRows.map((item: any) => String(item.DocNum || item.orden_fabricacion || '').trim()).filter(Boolean))
                const { data: pend } = await supabase.from('ordenes_fabricacion_rtm').select('orden_fabricacion').eq('pendiente', true)
                const ausentes = (pend || []).map(o => String(o.orden_fabricacion)).filter(of => /^[0-9]+$/.test(of) && !abiertasSap.has(of))
                for (let i = 0; i < ausentes.length; i += 20) {
                    const lote20 = ausentes.slice(i, i + 20)
                    try {
                        const filtro = lote20.map(of => `DocumentNumber eq ${of}`).join(' or ')
                        const res = await fetchSAP(`${SAP_BASE_URL}/ProductionOrders?$select=DocumentNumber,ProductionOrderStatus&$filter=${encodeURIComponent(filtro)}`,
                            { method: 'GET', headers: { Prefer: 'odata.maxpagesize=50' } })
                        if (!res.ok) continue
                        const estado = new Map<string, string>(((await res.json()).value || []).map((o: any) => [String(o.DocumentNumber), String(o.ProductionOrderStatus)]))
                        const cerrar = lote20.filter(of => { const e = estado.get(of); return !!e && e !== 'boposReleased' })
                        if (cerrar.length) {
                            const { error } = await supabase.from('ordenes_fabricacion_rtm')
                                .update({ pendiente: false, fecha_entrega_real: new Date().toISOString(), modificado_por: CIERRE_AUTO_RTM })
                                .in('orden_fabricacion', cerrar)
                            if (!error) totalRtmCerradas += cerrar.length
                        }
                    } catch (e) {
                        console.warn('[ordenes-liberadas] Error confirmando el cierre de OF de Superficies:', e)
                    }
                }
            }
        } catch (e: any) {
            avisoRtm = e?.message || String(e)
            console.warn('[ordenes-liberadas] Superficies:', avisoRtm)
        }

        // Las piezas de las OF que SAP cerró salen del proceso (a CEDI, con el motivo en su trazabilidad)
        let piezasFvCerradasSap: number | string = 0
        try { piezasFvCerradasSap = (await barrerOfCerradasSap()).length } catch (e: any) { piezasFvCerradasSap = e?.message || String(e) }

        return NextResponse.json({
            success: true,
            error: false,
            piezasFvCerradasSap,
            totalSuperficies: totalRtm,
            totalSuperficiesCerradas: totalRtmCerradas,
            avisoSuperficies: avisoRtm,
            message: `200 - Se consultaron ${mappedRows.length} órdenes de fabricación liberadas directamente desde SAP Service Layer.`,
            total: mappedRows.length,
            totalMarmol: msUpsertBatch.length,
            totalFibra: totalFibraUpserted,
            totalFibraCerradas,
            avisoFechasSemaforo,
            data: mappedRows,
            response: mappedRows
        }, { status: 200 });

    } catch (error: any) {
        console.error('Error en /api/sap/ordenes-liberadas:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Error al consultar ordenes liberadas' },
            { status: 500 }
        );
    }
}
