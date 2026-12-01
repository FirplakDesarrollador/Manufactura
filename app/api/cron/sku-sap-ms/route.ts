import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { SAP_BASE_URL, fetchSAP } from '@/lib/sap';
import { GRUPOS_SAP_MARMOL, excluirDescripcionSap, normalizarSku } from '@/lib/calidad/skuSapMs';

// Lista de SKU de SAP para Saldos y Destrucciones MS. Corre cada lunes 7:00 a. m. de Colombia (vercel.json: 12:00 UTC)
// y también desde el botón "Actualizar lista de SAP" de Saldos y Destrucciones. Solo LEE SAP.
//  - SKU activos (Valid tYES, Frozen tNO) de los grupos de Mármol, ordenados por ItemCode (sin orden SAP repite u omite
//    artículos al paginar)
//  - Sin kits, MANUFACTURA, CHILEMAT, FERMETAL, PROMAT, PROMART, SODIMAC ni CAJA; sin descripciones repetidas
//  - Costo del artículo en la bodega PT-02 (incluye mano de obra), para las referencias sin costo tradicional
// Se guarda con la función ms_sku_sap_guardar (saldos_sku_sap.sql): los SKU que ya no vienen quedan activo = false.
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

interface ItemSap {
    ItemCode: string;
    ItemName: string | null;
    ItemsGroupCode: number;
    ValidFrom?: string | null;
    ValidTo?: string | null;
    ItemWarehouseInfoCollection?: { WarehouseCode: string; StandardAveragePrice: number }[];
}

async function leerTodo<T>(ruta: string): Promise<T[]> {
    const todo: T[] = [];
    let url: string | null = `${SAP_BASE_URL}${ruta}`;
    for (let vueltas = 0; url && vueltas < 200; vueltas++) {
        const r = await fetchSAP(url, { headers: { Prefer: 'odata.maxpagesize=100' } });
        const j = await r.json();
        if (j.error) throw new Error(j.error?.message?.value || JSON.stringify(j.error));
        todo.push(...((j.value || []) as T[]));
        const sig: string | undefined = j['odata.nextLink'] || j['@odata.nextLink'];
        url = sig ? (sig.startsWith('http') ? sig : `${SAP_BASE_URL}/${sig.replace(/^\/?(b1s\/v1\/)?/, '')}`) : null;
    }
    return todo;
}

export async function GET() {
    try {
        const grupos = await leerTodo<{ Number: number; GroupName: string }>('/ItemGroups?$select=Number,GroupName');
        const numeros = grupos.filter(g => GRUPOS_SAP_MARMOL.includes(g.GroupName)).map(g => g.Number);
        if (!numeros.length) return NextResponse.json({ ok: false, error: 'No se encontraron los grupos de Mármol en SAP' }, { status: 500 });

        const items: ItemSap[] = [];
        for (const n of numeros) {
            const filtro = encodeURIComponent(`ItemsGroupCode eq ${n} and Valid eq 'tYES' and Frozen eq 'tNO'`);
            items.push(...await leerTodo<ItemSap>(`/Items?$select=ItemCode,ItemName,ItemsGroupCode,ValidFrom,ValidTo,ItemWarehouseInfoCollection&$filter=${filtro}&$orderby=ItemCode`));
        }
        // Activo hoy: dentro de su rango "Activo desde/hasta" de SAP (las fechas de "Inactivo" solo aplican a los inactivos)
        const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
        const dia = (f?: string | null) => (f ? f.slice(0, 10) : null);
        const activoHoy = (it: ItemSap) => {
            const vd = dia(it.ValidFrom), vh = dia(it.ValidTo);
            return !((vd && hoy < vd) || (vh && hoy > vh));
        };

        // Sin descripciones repetidas: se queda el primer SKU (por código) de cada descripción
        const vistos = new Map<string, { sku: string; descripcion: string; grupo: number; costo_pt02: number | null }>();
        for (const it of items.sort((a, b) => a.ItemCode.localeCompare(b.ItemCode))) {
            const descripcion = (it.ItemName || '').trim();
            const clave = normalizarSku(descripcion);
            if (!clave || !activoHoy(it) || excluirDescripcionSap(descripcion) || vistos.has(clave)) continue;
            const pt02 = (it.ItemWarehouseInfoCollection || []).find(w => w.WarehouseCode === 'PT-02');
            vistos.set(clave, {
                sku: it.ItemCode,
                descripcion,
                grupo: it.ItemsGroupCode,
                costo_pt02: pt02 && pt02.StandardAveragePrice > 0 ? Math.round(pt02.StandardAveragePrice) : null
            });
        }
        const lista = [...vistos.values()];

        const { data, error } = await supabase.rpc('ms_sku_sap_guardar', { p_items: lista });
        if (error) {
            const falta = /ms_sku_sap_guardar/.test(error.message) ? ' Falta ejecutar saldos_sku_sap.sql en Supabase.' : '';
            return NextResponse.json({ ok: false, error: error.message + falta }, { status: 500 });
        }
        return NextResponse.json({ ok: true, leidos: items.length, guardados: lista.length, conCostoPT02: lista.filter(x => x.costo_pt02).length, resultado: data });
    } catch (e: any) {
        return NextResponse.json({ ok: false, error: e?.message || String(e) }, { status: 500 });
    }
}
