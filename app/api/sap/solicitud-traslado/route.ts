import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { fetchSAP } from '@/lib/sap';
import { sapBaseUrl } from '@/lib/sapTraslados';

// Solicitud de traslado en SAP (pestaña SAP → Solicitud de Traslados y Pedidos, 09/12/2026).
//   GET ?accion=bodegas                     → almacenes activos de SAP
//   GET ?accion=articulos&q=texto           → artículos de inventario cuyo código o nombre contiene el texto (máx. 20)
//   GET ?accion=stock&item=X                → stock del artículo por almacén
//   GET ?accion=recientes                   → últimas solicitudes creadas desde la app
//   GET ?accion=detalle&docEntry=X          → detalle completo de una solicitud (encabezado + líneas)
//   GET ?accion=maestros                    → series del documento, listas de precios y empleados de ventas
//   GET ?accion=socios&q=texto              → socios de negocios por código o nombre (máx. 20)
//   GET ?accion=socio&codigo=X              → personas de contacto y direcciones de entrega del socio
//   POST { desde, hacia, fechaContabilizacion, fechaVencimiento, fechaDocumento, comentario, serie, listaPrecios,
//          socio, contacto, destino, direccion, empleadoVentas, asiento, lineas: [{ item, cantidad, desde, hacia }] }
// Solo usuarios con sesión en la app. SAP se usa con el usuario de integración, por eso el comentario guarda quién la
// creó desde la app ("Creada desde App Manufactura por …"), y con ese texto se listan las recientes.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Cada consulta a SAP con límite: si SAP no responde, la pantalla muestra el error en vez de quedarse cargando
const LIMITE = () => AbortSignal.timeout(40_000);
const mensaje = (e: unknown, porDefecto: string) =>
    e instanceof Error && e.name === 'TimeoutError' ? 'SAP no respondió a tiempo, intente de nuevo' : (e instanceof Error && e.message) || porDefecto;

const MARCA = 'App Manufactura';
const COD = /^[\w\-. /]{1,50}$/;
const esc = (s: string) => s.replace(/'/g, "''");

async function usuario(request: Request) {
    const h = request.headers.get('authorization') || '';
    const token = h.toLowerCase().startsWith('bearer ') ? h.slice(7) : '';
    if (!token) return null;
    const { data, error } = await supabase.auth.getUser(token);
    return error ? null : data?.user || null;
}

async function getJson(ruta: string) {
    const r = await fetchSAP(`${sapBaseUrl()}${ruta}`, { method: 'GET', headers: { Prefer: 'odata.maxpagesize=500' } as any, cache: 'no-store', signal: LIMITE() });
    if (!r.ok) throw new Error(`SAP respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
}

// Mensaje de error de SAP en texto legible
async function errorSap(r: Response) {
    const t = await r.text();
    try {
        const j = JSON.parse(t);
        const m = j?.error?.message;
        return typeof m === 'string' ? m : m?.value || t;
    } catch { return t; }
}

export async function GET(request: Request) {
    if (!(await usuario(request))) return NextResponse.json({ error: 'Se requiere la sesión del usuario' }, { status: 401 });
    const p = new URL(request.url).searchParams;
    const accion = p.get('accion');
    try {
        if (accion === 'bodegas') {
            const bodegas: { codigo: string; nombre: string }[] = [];
            let ruta: string | null = `/Warehouses?$select=WarehouseCode,WarehouseName,Inactive&$orderby=WarehouseCode`;
            for (let i = 0; ruta && i < 20; i++) {
                const j = await getJson(ruta);
                for (const w of j.value || []) if (w.Inactive !== 'tYES') bodegas.push({ codigo: String(w.WarehouseCode).trim(), nombre: String(w.WarehouseName || '').trim() });
                const sig = j['odata.nextLink'] || j['@odata.nextLink'];
                ruta = sig ? `/${String(sig).replace(/^.*\/b1s\/v\d\//, '').replace(/^\//, '')}` : null;
            }
            return NextResponse.json({ bodegas });
        }
        if (accion === 'articulos') {
            const q = (p.get('q') || '').trim().slice(0, 50);
            if (q.length < 2) return NextResponse.json({ articulos: [] });
            // Cada palabra debe estar en la descripción, en cualquier orden ("resina fv 48" encuentra "RESINA FV 4891")
            const palabras = q.split(/\s+/).filter(Boolean).slice(0, 5);
            const enNombre = palabras.map(w => `contains(ItemName,'${esc(w)}')`).join(' and ');
            const f = `InventoryItem eq 'tYES' and (contains(ItemCode,'${esc(q)}') or (${enNombre}))`;
            const j = await getJson(`/Items?$select=ItemCode,ItemName,InventoryUOM&$filter=${encodeURIComponent(f)}&$top=20`);
            return NextResponse.json({
                articulos: (j.value || []).map((x: any) => ({ codigo: String(x.ItemCode).trim(), descripcion: String(x.ItemName || '').trim(), unidad: String(x.InventoryUOM || '').trim() })),
            });
        }
        if (accion === 'stock') {
            const item = (p.get('item') || '').trim();
            if (!COD.test(item)) return NextResponse.json({ error: 'Artículo inválido' }, { status: 400 });
            const j = await getJson(`/Items('${encodeURIComponent(esc(item))}')?$select=ItemCode,ItemWarehouseInfoCollection`);
            const stock: Record<string, { enStock: number; comprometido: number; pedido: number }> = {};
            for (const w of j.ItemWarehouseInfoCollection || []) {
                stock[String(w.WarehouseCode).trim()] = { enStock: Number(w.InStock) || 0, comprometido: Number(w.Committed) || 0, pedido: Number(w.Ordered) || 0 };
            }
            return NextResponse.json({ item, stock });
        }
        if (accion === 'recientes') {
            const f = `contains(Comments,'${MARCA}')`;
            const j = await getJson(`/InventoryTransferRequests?$select=DocEntry,DocNum,DocDate,FromWarehouse,ToWarehouse,Comments,DocumentStatus&$filter=${encodeURIComponent(f)}&$orderby=DocEntry desc&$top=15`);
            return NextResponse.json({
                solicitudes: (j.value || []).map((x: any) => ({
                    docEntry: x.DocEntry, docNum: x.DocNum, fecha: String(x.DocDate || '').slice(0, 10), desde: x.FromWarehouse || '', hacia: x.ToWarehouse || '',
                    comentario: String(x.Comments || ''), estado: x.DocumentStatus === 'bost_Open' ? 'Abierta' : 'Cerrada',
                })),
            });
        }
        if (accion === 'detalle') {
            // Detalle completo de una solicitud creada desde la app (encabezado + líneas), por DocEntry
            const docEntry = Number(p.get('docEntry'))
            if (!Number.isInteger(docEntry) || docEntry < 0) return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 })
            const r = await fetchSAP(`${sapBaseUrl()}/InventoryTransferRequests(${docEntry})?$select=DocEntry,DocNum,DocDate,DueDate,TaxDate,FromWarehouse,ToWarehouse,Comments,DocumentStatus,CardCode,CardName,SalesPersonCode,JournalMemo,StockTransferLines`, { method: 'GET', cache: 'no-store', signal: LIMITE() })
            if (r.status === 404) return NextResponse.json({ error: `La solicitud ${docEntry} no existe en SAP` }, { status: 404 })
            if (!r.ok) throw new Error(await errorSap(r))
            const x = await r.json()
            return NextResponse.json({
                docEntry: x.DocEntry, docNum: x.DocNum,
                fecha: String(x.DocDate || '').slice(0, 10), vence: String(x.DueDate || '').slice(0, 10), fechaDoc: String(x.TaxDate || '').slice(0, 10),
                desde: x.FromWarehouse || '', hacia: x.ToWarehouse || '',
                comentario: String(x.Comments || ''), estado: x.DocumentStatus === 'bost_Open' ? 'Abierta' : 'Cerrada',
                socio: x.CardCode || '', nombreSocio: x.CardName || '', asiento: String(x.JournalMemo || ''),
                lineas: (x.StockTransferLines || []).map((l: any) => ({
                    codigo: String(l.ItemCode || '').trim(), descripcion: String(l.ItemDescription || '').trim(),
                    cantidad: Number(l.Quantity) || 0, pendiente: l.RemainingOpenQuantity != null ? Number(l.RemainingOpenQuantity) : null,
                    unidad: String(l.MeasureUnit || l.UoMCode || '').trim(), desde: l.FromWarehouseCode || '', hacia: l.WarehouseCode || '',
                    estado: l.LineStatus === 'bost_Open' ? 'Abierta' : 'Cerrada',
                })),
            })
        }
        if (accion === 'maestros') {
            // Cada maestro por separado: si uno falla, los demás igual llegan (la pantalla muestra el error del que falte)
            const errores: string[] = []
            const intentar = async <T,>(nombre: string, f: () => Promise<T>, vacio: T) => { try { return await f() } catch (e: any) { errores.push(`${nombre}: ${mensaje(e, 'error')}`); return vacio } }
            const series = await intentar('series', async () => {
                const r = await fetchSAP(`${sapBaseUrl()}/SeriesService_GetDocumentSeries`, { method: 'POST', cache: 'no-store', signal: LIMITE(), body: JSON.stringify({ DocumentTypeParams: { Document: '1250000001' } }) })
                if (!r.ok) throw new Error(await errorSap(r))
                const def = await fetchSAP(`${sapBaseUrl()}/SeriesService_GetDefaultSeries`, { method: 'POST', cache: 'no-store', signal: LIMITE(), body: JSON.stringify({ DocumentTypeParams: { Document: '1250000001' } }) })
                const porDefecto = def.ok ? (await def.json()).Series : null
                return ((await r.json()).value || [])
                    .filter((x: any) => x.Locked !== 'tYES')
                    .map((x: any) => ({ serie: x.Series, nombre: String(x.Name || ''), siguiente: x.NextNumber, porDefecto: x.Series === porDefecto }))
            }, [] as any[])
            const listasPrecios = await intentar('listas de precios', async () => {
                const j = await getJson(`/PriceLists?$select=PriceListNo,PriceListName&$orderby=PriceListNo`)
                return [{ codigo: -1, nombre: 'Último precio de compra' }, { codigo: -2, nombre: 'Último precio determinado' },
                    ...(j.value || []).map((x: any) => ({ codigo: x.PriceListNo, nombre: String(x.PriceListName || '') }))]
            }, [{ codigo: -1, nombre: 'Último precio de compra' }])
            const empleados = await intentar('empleados de ventas', async () => {
                const j = await getJson(`/SalesPersons?$select=SalesEmployeeCode,SalesEmployeeName,Active&$orderby=SalesEmployeeName`)
                return (j.value || []).filter((x: any) => x.Active !== 'tNO' && !/(inactivo)/i.test(String(x.SalesEmployeeName || ''))).map((x: any) => ({ codigo: x.SalesEmployeeCode, nombre: String(x.SalesEmployeeName || '') }))
            }, [] as any[])
            return NextResponse.json({ series, listasPrecios, empleados, errores })
        }
        if (accion === 'socios') {
            const q = (p.get('q') || '').trim().slice(0, 50)
            const f = q ? `contains(CardCode,'${esc(q)}') or contains(CardName,'${esc(q)}')` : ''
            const j = await getJson(`/BusinessPartners?$select=CardCode,CardName,CardType${f ? `&$filter=${encodeURIComponent(f)}` : ''}&$orderby=CardCode&$top=30`)
            const TIPOS: Record<string, string> = { cCustomer: 'Cliente', cSupplier: 'Proveedor', cLid: 'Lead' }
            return NextResponse.json({ socios: (j.value || []).map((x: any) => ({ codigo: x.CardCode, nombre: String(x.CardName || ''), tipo: TIPOS[x.CardType] || '' })) })
        }
        if (accion === 'socio') {
            const codigo = (p.get('codigo') || '').trim()
            if (!COD.test(codigo)) return NextResponse.json({ error: 'Socio inválido' }, { status: 400 })
            const r = await fetchSAP(`${sapBaseUrl()}/BusinessPartners('${encodeURIComponent(esc(codigo))}')?$select=CardCode,CardName,ContactPerson,ShipToDefault,PriceListNum,ContactEmployees,BPAddresses`, { method: 'GET', cache: 'no-store', signal: LIMITE() })
            if (r.status === 404) return NextResponse.json({ error: `El socio ${codigo} no existe en SAP` }, { status: 404 })
            if (!r.ok) throw new Error(await errorSap(r))
            const x = await r.json()
            const direccion = (a: any) => [a.Street, a.Block, a.City, a.County, a.State, a.Country].filter(Boolean).join(', ')
            return NextResponse.json({
                codigo: x.CardCode, nombre: x.CardName || '', listaPrecios: x.PriceListNum ?? null,
                contactos: (x.ContactEmployees || []).filter((c: any) => c.Active !== 'tNO').map((c: any) => ({ codigo: c.InternalCode, nombre: c.Name || '' })),
                contactoPorDefecto: x.ContactPerson || '',
                direcciones: (x.BPAddresses || []).filter((a: any) => a.AddressType === 'bo_ShipTo').map((a: any) => ({ codigo: a.AddressName, texto: direccion(a) })),
                direccionPorDefecto: x.ShipToDefault || '',
            })
        }
        return NextResponse.json({ error: 'Acción no reconocida' }, { status: 400 });
    } catch (e: any) {
        return NextResponse.json({ error: mensaje(e, 'Error consultando SAP') }, { status: 500 });
    }
}

export async function POST(request: Request) {
    const user = await usuario(request);
    if (!user) return NextResponse.json({ error: 'Se requiere la sesión del usuario' }, { status: 401 });
    let b: any;
    try { b = await request.json(); } catch { return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 }); }

    const desde = String(b?.desde || '').trim();
    const hacia = String(b?.hacia || '').trim();
    const fecha = String(b?.fechaContabilizacion || b?.fecha || '').trim();
    const vence = String(b?.fechaVencimiento || fecha).trim();
    const fechaDoc = String(b?.fechaDocumento || fecha).trim();
    const comentario = String(b?.comentario || '').replace(/\s+/g, ' ').trim();
    const lineas = Array.isArray(b?.lineas) ? b.lineas : [];
    const FECHA = /^\d{4}-\d{2}-\d{2}$/;
    if (!COD.test(desde) || !COD.test(hacia)) return NextResponse.json({ error: 'Elija el almacén de origen y el de destino' }, { status: 400 });
    if (![fecha, vence, fechaDoc].every(f => FECHA.test(f))) return NextResponse.json({ error: 'Fechas inválidas' }, { status: 400 });
    if (vence < fecha) return NextResponse.json({ error: 'La fecha de vencimiento no puede ser anterior a la de contabilización' }, { status: 400 });
    if (!lineas.length || lineas.length > 100) return NextResponse.json({ error: 'Agregue entre 1 y 100 artículos' }, { status: 400 });

    // Campos opcionales del encabezado (los mismos de la ventana de SAP)
    const extra: Record<string, any> = {};
    const entero = (v: any) => (v === '' || v == null || !Number.isInteger(Number(v)) ? null : Number(v));
    const socio = String(b?.socio || '').trim();
    if (socio) {
        if (!COD.test(socio)) return NextResponse.json({ error: 'Socio de negocios inválido' }, { status: 400 });
        extra.CardCode = socio;
        if (entero(b?.contacto) != null) extra.ContactPerson = entero(b.contacto);
        const dir = String(b?.direccion || '').trim();
        if (dir) extra.ShipToCode = dir.slice(0, 50);
    }
    const destino = String(b?.destino || '').trim();
    if (destino) extra.Address = destino.slice(0, 254);
    if (entero(b?.serie) != null) extra.Series = entero(b.serie);
    if (entero(b?.listaPrecios) != null) extra.PriceList = entero(b.listaPrecios);
    if (entero(b?.empleadoVentas) != null && entero(b.empleadoVentas)! >= 0) extra.SalesPersonCode = entero(b.empleadoVentas);
    const asiento = String(b?.asiento || '').trim();
    if (asiento) extra.JournalMemo = asiento.slice(0, 50);

    const lineasSap = [];
    for (const [i, l] of lineas.entries()) {
        const item = String(l?.item || '').trim();
        const cantidad = Number(l?.cantidad);
        const ld = String(l?.desde || desde).trim();
        const lh = String(l?.hacia || hacia).trim();
        if (!COD.test(item)) return NextResponse.json({ error: `Línea ${i + 1}: artículo inválido` }, { status: 400 });
        if (!(cantidad > 0)) return NextResponse.json({ error: `Línea ${i + 1} (${item}): la cantidad debe ser mayor que 0` }, { status: 400 });
        if (!COD.test(ld) || !COD.test(lh)) return NextResponse.json({ error: `Línea ${i + 1} (${item}): almacén inválido` }, { status: 400 });
        if (ld === lh) return NextResponse.json({ error: `Línea ${i + 1} (${item}): el almacén de origen y el de destino son el mismo` }, { status: 400 });
        lineasSap.push({ ItemCode: item, Quantity: cantidad, FromWarehouseCode: ld, WarehouseCode: lh });
    }

    // Comentarios de SAP: máximo 254 caracteres. Primero el texto del usuario (ahí va la OF, al inicio, como hoy en planta).
    const quien = (user.user_metadata?.full_name as string) || user.email || 'usuario';
    const firma = ` | Creada desde ${MARCA} por ${quien}`;
    const comments = (comentario.slice(0, 254 - firma.length) + firma).trim();

    try {
        const r = await fetchSAP(`${sapBaseUrl()}/InventoryTransferRequests`, {
            method: 'POST',
            cache: 'no-store',
            body: JSON.stringify({ DocDate: fecha, DueDate: vence, TaxDate: fechaDoc, FromWarehouse: desde, ToWarehouse: hacia, Comments: comments, ...extra, StockTransferLines: lineasSap }),
        });
        if (!r.ok) return NextResponse.json({ error: `SAP no creó la solicitud: ${await errorSap(r)}` }, { status: 502 });
        const doc = await r.json();
        return NextResponse.json({ docNum: doc.DocNum, docEntry: doc.DocEntry });
    } catch (e: any) {
        return NextResponse.json({ error: mensaje(e, 'Error creando la solicitud en SAP') }, { status: 500 });
    }
}
