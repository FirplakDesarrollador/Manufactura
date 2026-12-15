import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { fetchSAP } from '@/lib/sap';
import { sapBaseUrl } from '@/lib/sapTraslados';
import { agregar, unir, type Agregado, type LineaSap } from '@/lib/variacion/reglas';

// Movimientos de SAP que forman la Variación (destrucción, entregas de indirectos y ajuste de inventario), ya sumados
// por planta, concepto y artículo. SOLO LECTURA: únicamente GET sobre salidas y entradas de mercancía.
// GET /api/sap/variacion?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&tipo=salidas|entradas   (máximo 7 días por llamada)
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ENTIDAD = { salidas: 'InventoryGenExits', entradas: 'InventoryGenEntries' } as const;

export async function GET(request: Request) {
    const h = request.headers.get('authorization') || '';
    const token = h.toLowerCase().startsWith('bearer ') ? h.slice(7) : '';
    const { data: u, error: eu } = token ? await supabase.auth.getUser(token) : { data: null, error: true };
    if (eu || !u?.user) return NextResponse.json({ error: 'Inicie sesión para consultar SAP' }, { status: 401 });

    const q = new URL(request.url).searchParams;
    const desde = q.get('desde') || '', hasta = q.get('hasta') || '', tipo = q.get('tipo');
    const dias = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000;
    if (!FECHA.test(desde) || !FECHA.test(hasta) || !(dias >= 0 && dias < 7) || (tipo !== 'salidas' && tipo !== 'entradas'))
        return NextResponse.json({ error: 'Parámetros inválidos (desde, hasta: máximo 7 días; tipo: salidas o entradas)' }, { status: 400 });

    try {
        const base = sapBaseUrl();
        const filtro = `DocDate ge '${desde}' and DocDate le '${hasta}' and not startswith(JournalMemo,'Emisi') and not startswith(JournalMemo,'Recibo')`;
        let url: string | null = `${base}/${ENTIDAD[tipo]}?$select=DocEntry,DocumentLines&$orderby=DocEntry&$filter=${encodeURIComponent(filtro)}`;
        const partes: Agregado[][] = [];
        let documentos = 0;
        while (url) {
            const r: Response = await fetchSAP(url, { method: 'GET', headers: { Prefer: 'odata.maxpagesize=100' } });
            if (!r.ok) throw new Error(`SAP respondió ${r.status} al consultar ${tipo}`);
            const d = await r.json();
            if (!Array.isArray(d.value)) throw new Error('SAP no entregó los movimientos');
            for (const doc of d.value as { DocumentLines?: LineaSap[] }[]) {
                if (!Array.isArray(doc.DocumentLines)) throw new Error('SAP no entregó las líneas de un movimiento');
                partes.push(agregar(doc.DocumentLines, tipo));
                documentos++;
            }
            const sig: string | undefined = d['odata.nextLink'] || d['@odata.nextLink'];
            url = sig ? (/^https?:/.test(sig) ? sig : `${base}/${sig.replace(/^\/?(b1s\/v\d\/)?/, '')}`) : null;
        }
        return NextResponse.json({ documentos, agregados: unir(partes) });
    } catch (e: any) {
        return NextResponse.json({ error: e?.message || 'Error consultando SAP' }, { status: 502 });
    }
}
