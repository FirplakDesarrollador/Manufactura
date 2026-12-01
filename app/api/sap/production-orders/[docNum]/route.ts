import { NextResponse } from 'next/server';
import { fetchSAP, SAP_BASE_URL } from '@/lib/sap';
import { crearFaltantes } from '@/lib/sapFaltantes';
import { calcularPesosVaciado } from '@/lib/fibra/pesosVaciado';
import { supabase } from '@/lib/supabase';

const TIPOS_ORDEN: Record<string, string> = { bopotStandard: 'Estándar', bopotSpecial: 'Especial', bopotDisassembly: 'Desmontaje' };
const ESTADOS_ORDEN: Record<string, string> = { boposPlanned: 'Planificado', boposReleased: 'Liberado', boposClosed: 'Cerrado', boposCancelled: 'Cancelado' };
const ORIGENES: Record<string, string> = { bopooSalesOrder: 'Pedido de cliente', bopooManual: 'Manual', bopooMRP: 'MRP' };
const EMISIONES: Record<string, string> = { im_Manual: 'Manual', im_Backflush: 'Notificación' };
const ENRUTAMIENTOS: Record<string, string> = { raOnStartDate: 'En Fecha de inicio', raOnEndDate: 'En Fecha de finalización' };
const TIPOS_LINEA: Record<string, string> = { pit_Item: 'Artículo', pit_Resource: 'Recurso', pit_Text: 'Texto' };

function formatDate(dateStr: string | null | undefined) {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('T')[0].split('-');
    return `${day}/${month}/${year}`;
}

// Consulta de una orden de fabricación. Lo que SAP no entregue o no se reconozca va en `faltantes`
// (la pantalla lo muestra como error) en lugar de completarse con valores por defecto.
export async function GET(request: Request, props: { params: Promise<{ docNum: string }> }) {
    try {
        const params = await props.params;
        const { docNum } = params;
        if (!docNum || !/^\d+$/.test(docNum)) {
            return NextResponse.json({ error: 'Número de orden inválido' }, { status: 400 });
        }

        const baseUrl = process.env.SAP_BASE_URL || (process.env.SAP_API_URL ? process.env.SAP_API_URL.replace(/\/Login\/?$/, '') : SAP_BASE_URL);
        const url = `${baseUrl}/ProductionOrders?$filter=DocumentNumber eq ${docNum}`;

        // Sesión de SAP reutilizada (sin iniciar sesión en cada consulta)
        const response = await fetchSAP(url, { method: 'GET' });

        if (!response.ok) {
            return NextResponse.json({ error: `Error SAP: ${response.status}` }, { status: response.status });
        }

        const data = await response.json();

        if (!data.value || data.value.length === 0) {
            return NextResponse.json({ error: `Orden ${docNum} no encontrada en SAP` }, { status: 404 });
        }

        const sapOrder = data.value[0];
        const f = crearFaltantes();
        const origen = sapOrder.ProductionOrderOrigin ? f.traducir(sapOrder.ProductionOrderOrigin, ORIGENES, 'Origen') : '';
        const lineas: any[] = Array.isArray(sapOrder.ProductionOrderLines) ? sapOrder.ProductionOrderLines : [];
        if (!Array.isArray(sapOrder.ProductionOrderLines)) f.agregar('Componentes');

        // Cálculo de Gelcoat teórico desde las líneas de la orden
        const gelcoatLines = lineas.filter((line: any) => {
            const desc = (line.ItemName || '').toUpperCase();
            const no = (line.ItemNo || '').toUpperCase();
            return desc.includes('GELCOAT') || desc.includes('GEL COAT') || no.startsWith('PGEL');
        });
        const gelcoatSuma = gelcoatLines.reduce((acc: number, line: any) => {
            const q = Number(line.PlannedQuantity ?? line.BaseQuantity ?? 0);
            return acc + (Number.isFinite(q) ? q : 0);
        }, 0);

        let gelcoatTeorico: number | null = gelcoatSuma > 0 ? Number(gelcoatSuma.toFixed(3)) : null;
        let masaTeorica: number | null = null;

        // Peso de vaciado por pieza (Bañera / Faldón): regla en lib/fibra/pesosVaciado.ts
        const unidades = Number(sapOrder.PlannedQuantity) > 0 ? Number(sapOrder.PlannedQuantity) : 1;
        const porUnidad = (q: number) => Number((q / unidades).toFixed(2));
        const vaciado = calcularPesosVaciado(lineas, sapOrder.PlannedQuantity);
        // El gelcoat teórico también por unidad
        if (gelcoatTeorico != null) gelcoatTeorico = porUnidad(gelcoatTeorico);
        if (vaciado.length > 0) masaTeorica = Number(vaciado.reduce((a, p) => a + p.resinaKg, 0).toFixed(2));

        // Consultar enriquecimiento en Supabase
        try {
            const [fvRes, ofRes] = await Promise.allSettled([
                supabase.from('ordenes_fabricacion_fv')
                    .select('producto_masa')
                    .eq('orden_fabricacion', String(docNum))
                    .maybeSingle(),
                supabase.from('ordenes_fabricacion')
                    .select('kilos_gelcoat')
                    .eq('orden_fabricacion', String(docNum))
                    .maybeSingle()
            ]);

            if (masaTeorica == null && fvRes.status === 'fulfilled' && fvRes.value.data?.producto_masa) {
                const m = Number(fvRes.value.data.producto_masa);
                if (m > 0) masaTeorica = m;
            }

            if (gelcoatTeorico == null && ofRes.status === 'fulfilled' && ofRes.value.data?.kilos_gelcoat) {
                const g = Number(ofRes.value.data.kilos_gelcoat);
                if (g > 0) gelcoatTeorico = g;
            }
        } catch (sbErr) {
            console.warn('Error consultando Supabase para masa/gelcoat:', sbErr);
        }

        // Nombre del cliente (para la impresión de la orden): la orden solo trae el código.
        // El usuario de SAP de la app no tiene permiso sobre BusinessPartners ni Orders (403), así que el nombre
        // se toma de las órdenes sincronizadas en Supabase (Mármol, Fibra y Muebles guardan "cliente").
        // Si algún día se da el permiso en SAP, se usa SAP primero.
        let clienteNombre = '';
        if (sapOrder.CustomerCode) {
            try {
                const codigo = String(sapOrder.CustomerCode).replace(/'/g, "''");
                const bp = await fetchSAP(`${baseUrl}/BusinessPartners('${encodeURIComponent(codigo)}')?$select=CardName`, { method: 'GET' });
                if (bp.ok) clienteNombre = (await bp.json())?.CardName || '';
            } catch (e) {
                console.warn('No se pudo leer el nombre del cliente en SAP:', e);
            }
        }
        if (!clienteNombre) {
            const tablas = ['ordenes_fabricacion_fv', 'ordenes_fabricacion', 'ordenes_fabricacion_muebles'];
            const res = await Promise.allSettled(tablas.map(t =>
                supabase.from(t).select('cliente').eq('orden_fabricacion', String(docNum)).limit(1).maybeSingle()));
            for (const r of res) {
                const c = r.status === 'fulfilled' ? (r.value.data as { cliente?: string } | null)?.cliente : '';
                if (c && c.trim()) { clienteNombre = c.trim(); break; }
            }
        }

        // Mapear los datos de SAP al formato esperado por el frontend
        const mappedOrder = {
            // Datos para imprimir la orden (hoja que se pega en la pieza)
            clienteNombre,
            // Campo de usuario de la orden: U_NumLote (ej. 166059-001-001)
            numeroLote: sapOrder.U_NumLote ? String(sapOrder.U_NumLote) : '',
            fechaVencimiento: formatDate(sapOrder.DueDate),
            tipo: f.traducir(sapOrder.ProductionOrderType, TIPOS_ORDEN, 'Tipo'),
            estado: f.traducir(sapOrder.ProductionOrderStatus, ESTADOS_ORDEN, 'Estado'),
            noProducto: f.requerido(sapOrder.ItemNo, 'Nº producto'),
            descripcionProducto: f.requerido(sapOrder.ProductDescription, 'Descripción producto'),
            cantPlanificada: f.requerido(sapOrder.PlannedQuantity, 'Cantidad planificada'),
            nombreUN: sapOrder.InventoryUOM || '',
            almacen: f.requerido(sapOrder.Warehouse, 'Almacén'),
            socioNegocio: sapOrder.U_HBT_Tercero || '',
            metodoEnrutamiento: f.traducir(sapOrder.RoutingDateCalculation, ENRUTAMIENTOS, 'Método de fecha de enrutamiento'),
            aprovisionarArticulos: false,
            noOrden: String(sapOrder.DocumentNumber),
            fechaOrden: formatDate(f.requerido(sapOrder.PostingDate, 'Fecha orden de fabricación') || null),
            fechaInicio: formatDate(f.requerido(sapOrder.StartDate, 'Fecha de inicio') || null),
            fechaFinalizacion: formatDate(f.requerido(sapOrder.DueDate, 'Fecha de finalización') || null),
            usuario: sapOrder.UserSignature ? `Usuario ${sapOrder.UserSignature}` : String(f.requerido(null, 'Usuario')),
            origen,
            vinculadoA: origen,
            pedidoVinculado: sapOrder.ProductionOrderOriginNumber ? String(sapOrder.ProductionOrderOriginNumber) : '',
            cliente: sapOrder.CustomerCode || '',
            centroCostos: '',
            proyecto: sapOrder.Project || '',
            comentarios: sapOrder.Remarks || '',
            observacionesEmpaque: '',
            cantCompletada: sapOrder.CompletedQuantity ?? 0,
            cantRechazada: sapOrder.RejectedQuantity ?? 0,
            fechaCierreReal: formatDate(sapOrder.ClosingDate),
            asientoContable: sapOrder.JournalRemarks || '',
            masaTeorica,
            gelcoatTeorico,
            vaciado,
            componentes: lineas.map((line: any, index: number) => {
                const n = index + 1;
                return {
                    id: n,
                    tipo: f.traducir(line.ItemType, TIPOS_LINEA, 'Tipo de componente'),
                    no: f.requerido(line.ItemNo, `Nº del componente ${n}`),
                    descripcion: line.ItemName || '',
                    cantBase: f.requerido(line.BaseQuantity, `Cantidad base del componente ${n}`),
                    ratioBase: line.BaseQuantity ?? '',
                    cantRequerida: f.requerido(line.PlannedQuantity, `Cantidad requerida del componente ${n}`),
                    consumido: f.requerido(line.IssuedQuantity, `Consumido del componente ${n}`),
                    // La línea de la orden no trae el disponible: se muestra vacío, no 0
                    disponible: '—',
                    // UoMCode -1 = unidad manual en SAP
                    unidadMedida: line.UoMCode === -1 || line.UoMCode === '-1' ? 'Manual' : line.UoMCode ? String(line.UoMCode) : String(f.requerido(null, 'Unidad de medida de componentes')),
                    almacen: f.requerido(line.Warehouse, `Almacén del componente ${n}`),
                    metodoEmision: f.traducir(line.ProductionOrderIssueType, EMISIONES, 'Método de emisión')
                };
            }),
            faltantes: f.lista
        };

        return NextResponse.json(mappedOrder);

    } catch (error: any) {
        console.error("Error en endpoint de SAP:", error);
        return NextResponse.json({ error: error.message || 'Error interno' }, { status: 500 });
    }
}
