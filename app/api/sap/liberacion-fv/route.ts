import { NextResponse } from 'next/server';
import { SAP_BASE_URL, fetchSAP } from '@/lib/sap';
import { esKitReparacion } from '@/lib/fibra/kitReparacion';

// Órdenes de producción de Fibra de Vidrio liberadas en SAP un día (ReleaseDate = fecha de liberación real de SAP).
// Es la misma lista de la programación del día; la usa Control de Piso FV → Imprimir órdenes. Solo LEE SAP.
//  - Estado liberada (boposReleased)
//  - Artículos de los grupos de Fibra (mapa PLANTA_BASE de ventas por planta) y los kits de reparación de FV
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Grupos de artículos de la planta de Fibra (prefijo del nombre del grupo en SAP)
const GRUPOS_FIBRA = ['EST01', 'MPD03', 'OUT01', 'BAN07', 'BAN08', 'HEM01', 'HEM02', 'HEM03', 'HEM04', 'HEM05', 'HEM06', 'HPT01', 'HPT02', 'HPT03',
    'HPT05', 'HPT06', 'HPT07', 'HPT08', 'HPT09', 'TIN01', 'TIN02', 'TIN03', 'PAP03'];

interface OrdenSap {
    DocumentNumber: number;
    ItemNo: string;
    ProductDescription: string | null;
    PlannedQuantity: number | null;
    U_NumLote?: string | null;
    ProductionOrderStatus?: string;
}

export async function GET(req: Request) {
    const fecha = new URL(req.url).searchParams.get('fecha') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 });
    try {
        const ordenes: OrdenSap[] = [];
        // Solo por fecha (SAP responde mucho más rápido); el estado se filtra aquí
        const filtro = encodeURIComponent(`ReleaseDate eq '${fecha}'`);
        let url: string | null = `${SAP_BASE_URL}/ProductionOrders?$select=DocumentNumber,ItemNo,ProductDescription,PlannedQuantity,U_NumLote,ProductionOrderStatus&$filter=${filtro}&$orderby=DocumentNumber`;
        for (let v = 0; url && v < 50; v++) {
            const r = await fetchSAP(url, { cache: 'no-store', headers: { Prefer: 'odata.maxpagesize=200' } });
            const j = await r.json();
            if (j.error) throw new Error(j.error?.message?.value || JSON.stringify(j.error));
            ordenes.push(...((j.value || []) as OrdenSap[]).filter(o => o.ProductionOrderStatus === 'boposReleased'));
            const sig: string | undefined = j['odata.nextLink'] || j['@odata.nextLink'];
            url = sig ? (sig.startsWith('http') ? sig : `${SAP_BASE_URL}/${sig.replace(/^\/?(b1s\/v1\/)?/, '')}`) : null;
        }

        // Grupo de cada artículo para quedarse solo con Fibra
        const grupos = await (await fetchSAP(`${SAP_BASE_URL}/ItemGroups?$select=Number,GroupName`, { cache: 'no-store', headers: { Prefer: 'odata.maxpagesize=1000' } })).json();
        const nombreGrupo = new Map<number, string>((grupos.value || []).map((g: { Number: number; GroupName: string }) => [g.Number, g.GroupName]));
        // Grupo de todos los artículos en una sola consulta (de a 40 códigos)
        const articulos = [...new Set(ordenes.map(o => o.ItemNo))];
        const grupoDe = new Map<string, string>();
        for (let i = 0; i < articulos.length; i += 40) {
            const f = encodeURIComponent(articulos.slice(i, i + 40).map(a => `ItemCode eq '${a.replace(/'/g, "''")}'`).join(' or '));
            const r = await fetchSAP(`${SAP_BASE_URL}/Items?$select=ItemCode,ItemsGroupCode&$filter=${f}`, { cache: 'no-store', headers: { Prefer: 'odata.maxpagesize=100' } });
            const j = await r.json().catch(() => ({}));
            (j.value || []).forEach((it: { ItemCode: string; ItemsGroupCode: number }) => grupoDe.set(it.ItemCode, nombreGrupo.get(it.ItemsGroupCode) || ''));
        }
        const esFibra = (o: OrdenSap) =>
            GRUPOS_FIBRA.some(g => (grupoDe.get(o.ItemNo) || '').startsWith(`${g}-`)) ||
            (esKitReparacion(o.ProductDescription) && /\bFV\b/i.test(o.ProductDescription || ''));

        const lista = ordenes.filter(esFibra).map(o => ({
            orden_fabricacion: String(o.DocumentNumber),
            numero_pedido: o.U_NumLote ? String(o.U_NumLote).split('-')[0] : null,
            producto_descripcion: o.ProductDescription,
            cantidad: o.PlannedQuantity,
            sku: o.ItemNo
        }));
        return NextResponse.json({ fecha, ordenes: lista });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error consultando SAP' }, { status: 500 });
    }
}
