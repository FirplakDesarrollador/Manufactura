import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { fetchSAP } from '@/lib/sap';
import { sapBaseUrl } from '@/lib/sapTraslados';
import { ArbolMs, GrupoSap, ItemMs, PREFIJOS_MS, armarPesosMs } from '@/lib/marmol/pesosSapMs';

// Parámetros MS: referencias activas y kilos de SAP. Corre cada lunes 7:30 a. m. de Colombia (vercel.json: 12:30 UTC)
// y con el botón "Actualizar de SAP" de Parámetros. Solo LEE SAP (GET); guarda en ms_productos_sap (parametros_ms_sap.sql).
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Si una página falla se detiene todo: guardar una lista incompleta dejaría pesos viejos sin avisar
async function leerTodo<T>(ruta: string): Promise<T[]> {
    const base = sapBaseUrl();
    const todo: T[] = [];
    let url: string | null = `${base}/${ruta}`;
    for (let i = 0; url; i++) {
        if (i >= 100) throw new Error('SAP entregó demasiadas páginas');
        const r = await fetchSAP(url, { method: 'GET', headers: { Prefer: 'odata.maxpagesize=200' } });
        const d = await r.json().catch(() => null);
        if (!r.ok || !Array.isArray(d?.value)) throw new Error(d?.error?.message?.value || `SAP no entregó los datos (${r.status})`);
        todo.push(...(d.value as T[]));
        const sig: string | undefined = d['odata.nextLink'] || d['@odata.nextLink'];
        url = sig ? (sig.startsWith('http') ? sig : `${base}/${sig.replace(/^\/?(b1s\/v1\/)?/, '')}`) : null;
    }
    return todo;
}

export async function GET() {
    try {
        const grupos = await leerTodo<GrupoSap>('ItemGroups?$select=Number,GroupName&$orderby=Number');
        const items: ItemMs[] = [], arboles: ArbolMs[] = [];
        // Uno a la vez: SAP se bloquea con consultas en paralelo. Con $orderby no repite ni omite al paginar
        for (const p of PREFIJOS_MS) {
            const filtro = (campo: string) => encodeURIComponent(`startswith(${campo},'${p}')`);
            items.push(...await leerTodo<ItemMs>(`Items?$select=ItemCode,ItemName,ItemsGroupCode,Valid,Frozen,ValidFrom,ValidTo&$filter=${filtro('ItemCode')}&$orderby=ItemCode`));
            arboles.push(...await leerTodo<ArbolMs>(`ProductTrees?$select=TreeCode,Quantity,ProductTreeLines&$filter=${filtro('TreeCode')}&$orderby=TreeCode`));
        }
        const hoy = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
        const lista = armarPesosMs(grupos, items, arboles, hoy);
        if (!lista.length) throw new Error('SAP no entregó referencias de Mármol con peso');
        const { data, error } = await supabase.rpc('ms_productos_sap_guardar', { p_items: lista });
        if (error) throw new Error(/ms_productos_sap/.test(error.message) ? 'Falta ejecutar parametros_ms_sap.sql en Supabase.' : error.message);
        return NextResponse.json({ ok: true, ...(data as object) });
    } catch (e) {
        console.error('[parametros-ms]', e);
        return NextResponse.json({ ok: false, error: (e as Error)?.message || String(e) }, { status: 500 });
    }
}
