import { NextResponse } from 'next/server';
import { fetchSAP } from '@/lib/sap';
import { sapBaseUrl } from '@/lib/sapTraslados';

// Inventario completo de UNA bodega de SAP (solo lectura, 30/11/2026): /api/sap/inventario-bodega?bodega=MP-05
// → { bodega, articulos: [{ sku, descripcion, unidad, enStock, comprometido, pedido, disponible, costo }] }
// Se lee del maestro de artículos (Items + su stock por bodega) con $crossjoin: el usuario de la app no tiene permiso
// para las consultas SQL guardadas (error 403 "Item Master Data"), pero sí para leer artículos.
// Solo artículos con stock (> 0) en esa bodega.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(request: Request) {
    const bodega = (new URL(request.url).searchParams.get('bodega') || '').trim().toUpperCase();
    if (!/^[\w\-. ]{1,20}$/.test(bodega)) return NextResponse.json({ error: 'Bodega inválida' }, { status: 400 });
    try {
        const b = bodega.replace(/'/g, "''");
        const filtro = `Items/ItemCode eq Items/ItemWarehouseInfoCollection/ItemCode and Items/ItemWarehouseInfoCollection/WarehouseCode eq '${b}' and Items/ItemWarehouseInfoCollection/InStock gt 0`;
        const expand = 'Items($select=ItemCode,ItemName,InventoryUOM),Items/ItemWarehouseInfoCollection($select=WarehouseCode,InStock,Committed,Ordered,StandardAveragePrice)';
        let url: string | null = `${sapBaseUrl()}/$crossjoin(Items,Items/ItemWarehouseInfoCollection)?$expand=${encodeURIComponent(expand)}&$filter=${encodeURIComponent(filtro)}`;
        const articulos: { sku: string; descripcion: string; unidad: string; enStock: number; comprometido: number; pedido: number; disponible: number; costo: number }[] = [];
        for (let pagina = 0; url && pagina < 50; pagina++) {
            const r = await fetchSAP(url, { method: 'GET', headers: { Prefer: 'odata.maxpagesize=500' } as any, cache: 'no-store' });
            if (!r.ok) {
                const t = await r.text();
                throw new Error(`SAP no entregó el inventario de ${bodega} (${r.status}): ${t.slice(0, 200)}`);
            }
            const j = await r.json();
            for (const fila of j.value || []) {
                const it = fila.Items || {};
                const w = fila['Items/ItemWarehouseInfoCollection'] || {};
                const enStock = Number(w.InStock) || 0;
                const comprometido = Number(w.Committed) || 0;
                const pedido = Number(w.Ordered) || 0;
                articulos.push({
                    sku: String(it.ItemCode || '').trim(), descripcion: String(it.ItemName || '').trim(), unidad: String(it.InventoryUOM || '').trim(),
                    enStock, comprometido, pedido, disponible: enStock - comprometido + pedido, costo: Number(w.StandardAveragePrice) || 0,
                });
            }
            const sig = j['odata.nextLink'] || j['@odata.nextLink'];
            url = sig ? (String(sig).startsWith('http') ? String(sig) : `${sapBaseUrl()}/${String(sig).replace(/^\//, '')}`) : null;
        }
        articulos.sort((a, c) => a.sku.localeCompare(c.sku));
        return NextResponse.json({ bodega, articulos, consultado: new Date().toISOString() });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error consultando SAP' }, { status: 500 });
    }
}
