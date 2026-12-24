import { NextResponse } from 'next/server';
import { fetchSAP } from '@/lib/sap';
import { sapBaseUrl } from '@/lib/sapTraslados';

// Traslados diarios de una planta (30/11/2026): todos los traslados de SAP (StockTransfers) que entran a la bodega de la
// planta o salen de ella entre dos fechas, con sus artículos. En Muebles / CEFI la materia prima se traslada mezclada
// (el comentario casi nunca trae la OF), por eso se consultan por bodega y fecha en vez de por OF.
// GET ?planta=mbl|cefi&desde=AAAA-MM-DD&hasta=AAAA-MM-DD (máximo 31 días). Solo lectura.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const BODEGAS: Record<string, string> = { ms: 'MP-10', fv: 'MP-03', rtm: 'MP-05', mbl: 'MP-04', cefi: 'MP-12' };
const ESTADOS: Record<string, string> = { bost_Open: 'Abierto', bost_Close: 'Cerrado' };
const esFecha = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function GET(request: Request) {
    try {
        const p = new URL(request.url).searchParams;
        const planta = String(p.get('planta') || '').toLowerCase();
        const bodega = BODEGAS[planta];
        if (!bodega) return NextResponse.json({ error: 'Planta sin bodega configurada para traslados diarios' }, { status: 400 });
        const desde = p.get('desde'), hasta = p.get('hasta');
        if (!esFecha(desde) || !esFecha(hasta) || desde! > hasta!) return NextResponse.json({ error: 'Rango de fechas inválido' }, { status: 400 });
        if ((new Date(hasta!).getTime() - new Date(desde!).getTime()) / 86400000 > 31) return NextResponse.json({ error: 'Máximo 31 días por consulta' }, { status: 400 });

        const baseUrl = sapBaseUrl();
        const filtro = `DocDate ge '${desde}' and DocDate le '${hasta}' and (ToWarehouse eq '${bodega}' or FromWarehouse eq '${bodega}')`;
        let url: string | null = `${baseUrl}/StockTransfers?$filter=${encodeURIComponent(filtro)}&$select=DocEntry,DocNum,DocDate,FromWarehouse,ToWarehouse,Comments,DocumentStatus,StockTransferLines&$orderby=DocEntry desc`;
        const docs: any[] = [];
        for (let pag = 0; url && pag < 40; pag++) {
            // Si el cliente canceló (cambió de planta/fecha), no seguir ocupando la sesión de SAP con una consulta que ya no se usará
            if (request.signal.aborted) return NextResponse.json({ error: 'Consulta cancelada' }, { status: 499 });
            const r = await fetchSAP(url, { method: 'GET', headers: { Prefer: 'odata.maxpagesize=500' } as any });
            if (!r.ok) return NextResponse.json({ error: `SAP respondió ${r.status} al consultar los traslados` }, { status: 502 });
            const d = await r.json();
            for (const x of d.value || []) {
                const comentario = String(x.Comments || '').replace(/\s+/g, ' ').trim();
                const base = comentario.match(/Solicitud de traslado\s+(\d+)/i);
                const lineas = (x.StockTransferLines || []).map((l: any) => ({
                    item: String(l.ItemCode || ''), descripcion: String(l.ItemDescription || ''), cantidad: Number(l.Quantity) || 0,
                    unidad: String(l.MeasureUnit || ''), desde: String(l.FromWarehouseCode || x.FromWarehouse || ''), hacia: String(l.WarehouseCode || x.ToWarehouse || ''),
                }));
                // Entrada: alguna línea llega a la bodega de la planta; si no, es salida (devolución u otro destino)
                const entrada = lineas.some((l: any) => l.hacia.toUpperCase() === bodega) || String(x.ToWarehouse || '').toUpperCase() === bodega;
                docs.push({
                    docNum: x.DocNum, fecha: String(x.DocDate || '').slice(0, 10), desde: x.FromWarehouse || '', hacia: x.ToWarehouse || '',
                    estado: ESTADOS[x.DocumentStatus] || x.DocumentStatus || '', comentario, solicitudBase: base ? Number(base[1]) : null,
                    sentido: entrada ? 'entrada' : 'salida', lineas,
                });
            }
            const next = d['odata.nextLink'] || d['@odata.nextLink'];
            url = next ? (String(next).startsWith('http') ? String(next) : `${baseUrl}/${String(next).replace(/^\//, '')}`) : null;
        }
        return NextResponse.json({ bodega, desde, hasta, documentos: docs });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error consultando los traslados diarios' }, { status: 500 });
    }
}
