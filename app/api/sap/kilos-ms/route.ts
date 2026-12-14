import { NextResponse } from 'next/server';
import { fetchSAP } from '@/lib/sap';
import { sapBaseUrl } from '@/lib/sapTraslados';

export const dynamic = 'force-dynamic';

// Kilos de una pieza de Mármol Sintético según SAP (14/12/2026): cantidad de MEZCLA POLIMERO COLADO (PINP01-…)
// en la lista de materiales del producto. Son los kilos que se guardan en cada pieza al pintarla (Kg Hoy, entregas).
// Solo lectura. Se guarda en memoria unas horas para no consultar SAP en cada pieza.
const HORAS_CACHE = 6;
const cache = new Map<string, { kilos: number | null; vence: number }>();

const esMezcla = (l: { ItemCode?: string; ItemName?: string }) =>
    /^PINP01/i.test(String(l.ItemCode || '')) || /MEZCLA\s+POLIMERO/i.test(String(l.ItemName || ''));

async function kilosDe(sku: string): Promise<number | null> {
    const c = cache.get(sku);
    if (c && Date.now() < c.vence) return c.kilos;
    const r = await fetchSAP(`${sapBaseUrl()}/ProductTrees('${encodeURIComponent(sku.replace(/'/g, "''"))}')?$select=TreeCode,Quantity,ProductTreeLines`, { method: 'GET' });
    let kilos: number | null = null;
    if (r.ok) {
        const d = await r.json();
        // Si SAP responde sin las líneas (sesión vencida, error), no se guarda nada: se usa el dato de la app
        if (!Array.isArray(d.ProductTreeLines)) throw new Error(`SAP no entregó la lista de materiales de ${sku}`);
        const base = Number(d.Quantity) > 0 ? Number(d.Quantity) : 1;
        const suma = (d.ProductTreeLines || []).filter(esMezcla).reduce((a: number, l: { Quantity?: number }) => a + (Number(l.Quantity) || 0), 0) / base;
        kilos = suma > 0 ? Math.round(suma * 100) / 100 : null;
    } else if (r.status !== 404) {
        throw new Error(`SAP no entregó la lista de materiales de ${sku} (${r.status})`);
    }
    cache.set(sku, { kilos, vence: Date.now() + HORAS_CACHE * 3_600_000 });
    return kilos;
}

// GET /api/sap/kilos-ms?skus=A,B  →  { kilos: { A: 23, B: null } }   (null = SAP no tiene mezcla para ese producto)
export async function GET(request: Request) {
    const skus = [...new Set((new URL(request.url).searchParams.get('skus') || '').split(',').map(s => s.trim()).filter(Boolean))].slice(0, 100);
    if (!skus.length) return NextResponse.json({ error: 'Falta el parámetro skus' }, { status: 400 });
    try {
        const kilos: Record<string, number | null> = {};
        for (const sku of skus) kilos[sku] = await kilosDe(sku);
        return NextResponse.json({ kilos });
    } catch (e) {
        return NextResponse.json({ error: (e as Error).message || 'Error consultando SAP' }, { status: 502 });
    }
}
