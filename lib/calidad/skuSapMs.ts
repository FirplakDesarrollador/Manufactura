import type { SupabaseClient } from '@supabase/supabase-js';
import { costoUnitarioReferencia, fetchCostosSku, type CostoSku } from './saldosDestrucciones';

// Saldos y Destrucciones MS con SKU de SAP.
//  - La lista de SKU (ms_sku_sap) se trae de SAP cada lunes 7:00 a. m. (app/api/cron/sku-sap-ms): SKU activos de los
//    grupos de Mármol, sin kits ni variantes de clientes puntuales y sin descripciones repetidas.
//  - Cada SKU se relaciona con su referencia tradicional (productos_defectos_ms) para no cambiar los indicadores ni
//    el costo: el costo es el de la referencia tradicional; si no tiene, el del artículo en SAP bodega PT-02.
//  - Solo saldos y destrucciones usan esta lista: el registro de defectos normales sigue con la lista tradicional.

export interface SkuSap { sku: string; descripcion: string; grupo?: number | null; costo_pt02?: number | null }
export interface ReferenciaMs { id: number; Referencia: string }

// Grupos de artículos de SAP de la planta de Mármol (mapa PLANTA_BASE de ventas por planta, sin "No Operacional")
export const GRUPOS_SAP_MARMOL = [
    'BAN01-Lavam FIRPLAK', 'BAN02-Lavamanos ECO', 'BAN18-Kit Lvm Desinf', 'BAN28-LavamanoVessel', 'BAN29-SuperfBañoMS',
    'BAN34-Lvm Submontar', 'COC04-Lavaplatos', 'COC05-mesones ECO', 'COC07-Meson Granito', 'ROP01-LVR AQUA-const',
    'ROP02-Lavarropas ECO', 'ROP06-LVR PRO', 'ROP14-Lvr Versa'
];

// Medidas juntas ("60 x 60" → "60X60") y sin letra pegada ("48X51W" → "48X51")
export const normalizarSku = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
    .replace(/(\d)\s*[Xx]\s*(\d)/g, '$1X$2').replace(/(\d+X\d+)[A-Z]+\b/g, '$1')
    .replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Fuera: kits, "MANUFACTURA CARBONATO…", variantes CHILEMAT/FERMETAL, descripciones de clientes puntuales (PROMAT,
// PROMART, SODIMAC) y las que llevan la caja en la descripción
export const excluirDescripcionSap = (descripcion: string) => {
    const n = normalizarSku(descripcion);
    return /^KIT\b/.test(n) || /\b(MANUFACTURA|CHILEMAT|FERMETAL|PROMAT|PROMART|SODIMAC|CAJA)\b/.test(n);
};

// Abreviaturas y sinónimos que usa la planta en las referencias (en cualquier posición)
const EQUIVALENCIAS: Record<string, string> = {
    LVM: 'LAVAMANOS', LVR: 'LAVARROPAS', LVP: 'LAVAPLATOS', LVT: 'LAVATRAPEROS',
    PLACA: 'PLAQUITA', PERFORADA: 'PERFORACION', PERFORADO: 'PERFORACION', MEKA: 'MECA'
};
const FAMILIAS = new Set(['LAVAMANOS', 'LAVARROPAS', 'LAVAPLATOS', 'LAVATRAPEROS', 'MESON', 'BARRA', 'PLAQUITA', 'POCETA']);
const RELLENO = new Set(['DE', 'DEL', 'LA', 'EL', 'CON', 'PARA', 'Y', 'EN', 'CM']);
const esMedida = (x: string) => /^\d+X\d+$/.test(x) || /^\d+$/.test(x);
const palabras = (s: string) => new Set(normalizarSku(s).split(' '));
// Abreviaturas de varias palabras: GP = granito perla
const EXPANDIR: Record<string, string[]> = { GP: ['GRANITO', 'PERLA'] };
const tokensRef = (ref: string) => normalizarSku(ref).split(' ').filter(Boolean)
    .flatMap(x => EXPANDIR[x] || [EQUIVALENCIAS[x] || x]).filter(x => !RELLENO.has(x));
// Código base del SKU (VROP01-0016-000-0100 → VROP01-0016): todos sus colores son el mismo producto
const codigoBase = (sku: string) => sku.split('-').slice(0, 2).join('-');

// Un número solo ("60") vale como parte de una medida ("60X60"); una medida completa debe ser exacta
function contiene(p: Set<string>, x: string) {
    if (p.has(x)) return true;
    if (/^\d+$/.test(x)) for (const w of p) if (new RegExp(`^(${x}X\\d+|\\d+X${x})$`).test(w)) return true;
    return false;
}

// SKU de una referencia tradicional, por pasos (el primero que encuentre algo): 1) todas las palabras; 2) sin
// flauta/perforación; 3) además sin brillante/mate; 4) solo modelo (si ese modelo tiene una sola medida en SAP).
// Nunca "familia + medida" (cruzaría otro modelo de la misma medida). Luego se suman todos los colores del código base.
export function skusDeReferencia(ref: string, items: SkuSap[]): { lista: SkuSap[]; paso: number } {
    const t = tokensRef(ref);
    if (!t.length) return { lista: [], paso: 0 };
    const sin = (quitar: RegExp, base: string[]) => base.filter(x => !quitar.test(x));
    // SC / CC / SPC / SPG…: con o sin perforación de cubierta o grifería (en SAP va escrito completo)
    const p2 = sin(/^(FLAUTA|PERFORACION|PERF|CUBIERTA|SC|CC|SPC|SPG|CPC|CPG|SP|CP)$/, t);
    const p3 = sin(/^(BRILLANTE|MATE)$/, p2);
    const modelo = p3.filter(x => !esMedida(x));
    const pasos = [t, p2, p3, modelo.some(x => !FAMILIAS.has(x)) ? modelo : []];
    // Si la referencia dice la familia, la descripción de SAP debe empezar por ella ("LVM Genova" no se lleva las plaquitas)
    const familia = t.find(x => FAMILIAS.has(x));
    const candidatos = familia ? items.filter(it => normalizarSku(it.descripcion).startsWith(familia)) : items;
    for (let i = 0; i < pasos.length; i++) {
        const req = pasos[i];
        if (!req.length || (i > 0 && req.join(' ') === pasos[i - 1].join(' '))) continue;
        const directos = candidatos.filter(it => { const p = palabras(it.descripcion); return req.every(x => contiene(p, x)); });
        if (i === 3 && directos.length) {
            const medidas = new Set(directos.map(d => [...palabras(d.descripcion)].find(w => /^\d+X\d+$/.test(w)) || ''));
            if (medidas.size > 1) continue;
        }
        if (directos.length) {
            const bases = new Set(directos.map(d => codigoBase(d.sku)));
            return { lista: items.filter(it => bases.has(codigoBase(it.sku))), paso: i + 1 };
        }
    }
    return { lista: [], paso: 0 };
}

// Referencia tradicional de cada SKU. Si un SKU cae en varias referencias se queda con la del paso más exacto
// y, a igual paso, con la referencia más larga (más específica).
export function referenciaPorSku(items: SkuSap[], refs: ReferenciaMs[]): Map<string, ReferenciaMs> {
    const mejor = new Map<string, { ref: ReferenciaMs; paso: number; largo: number }>();
    for (const r of refs) {
        const { lista, paso } = skusDeReferencia(r.Referencia, items);
        const largo = tokensRef(r.Referencia).length;
        for (const it of lista) {
            const previo = mejor.get(it.sku);
            if (!previo || paso < previo.paso || (paso === previo.paso && largo > previo.largo)) mejor.set(it.sku, { ref: r, paso, largo });
        }
    }
    return new Map([...mejor.entries()].map(([sku, v]) => [sku, v.ref]));
}

// Costo unitario de un saldo/destrucción: el de la referencia tradicional; si no tiene, el del artículo en SAP PT-02
// (incluye mano de obra); si el SKU no tiene costo en PT-02, la mediana de los SKU de su referencia (prefiriendo blancos).
export function costoSaldo(
    sku: SkuSap, referencia: string | null, costos: CostoSku[], skusDeLaRef: SkuSap[], cache = new Map<string, number | null>()
): { costo: number | null; origen: 'tradicional' | 'SAP PT-02' | null } {
    const trad = referencia ? costoUnitarioReferencia(referencia, costos, cache) : null;
    if (trad != null && trad > 0) return { costo: Math.round(trad), origen: 'tradicional' };
    if ((sku.costo_pt02 ?? 0) > 0) return { costo: Math.round(sku.costo_pt02 as number), origen: 'SAP PT-02' };
    const con = skusDeLaRef.filter(s => (s.costo_pt02 ?? 0) > 0);
    const blancos = con.filter(s => /\bBLANCO\b/.test(normalizarSku(s.descripcion)) && !/GRANITO BLANCO/.test(normalizarSku(s.descripcion)));
    const v = (blancos.length ? blancos : con).map(s => s.costo_pt02 as number).sort((a, b) => a - b);
    return v.length ? { costo: Math.round(v[Math.floor(v.length / 2)]), origen: 'SAP PT-02' } : { costo: null, origen: null };
}

export interface CatalogoSkuMs {
    skus: SkuSap[];
    refPorSku: Map<string, ReferenciaMs>;
    skusPorRef: Map<number, SkuSap[]>;
    costos: CostoSku[];
    error?: string;
}

// Lista de SKU activos + referencia tradicional de cada uno + costos (para registrar saldos y destrucciones)
export async function cargarCatalogoSkuMs(sb: SupabaseClient, refs: ReferenciaMs[]): Promise<CatalogoSkuMs> {
    const [skusRes, costos] = await Promise.all([
        sb.from('ms_sku_sap').select('sku, descripcion, grupo, costo_pt02').eq('activo', true).order('descripcion').limit(5000),
        fetchCostosSku(sb).catch(() => [] as CostoSku[])
    ]);
    if (skusRes.error) {
        const falta = /ms_sku_sap/.test(skusRes.error.message) && /(does not exist|schema cache|not find)/i.test(skusRes.error.message);
        return { skus: [], refPorSku: new Map(), skusPorRef: new Map(), costos, error: falta ? 'Falta ejecutar saldos_sku_sap.sql en Supabase.' : skusRes.error.message };
    }
    const skus = (skusRes.data || []) as SkuSap[];
    const refPorSku = referenciaPorSku(skus, refs);
    const skusPorRef = new Map<number, SkuSap[]>();
    refPorSku.forEach((r, sku) => {
        const it = skus.find(s => s.sku === sku);
        if (it) skusPorRef.set(r.id, [...(skusPorRef.get(r.id) || []), it]);
    });
    return { skus, refPorSku, skusPorRef, costos };
}

// Cortes de entregas: hasta estos registros de ms_reporte_defectos (incluidos) ya se entregó todo
export const CORTE_ENTREGA_SALDOS_ID = 136707;        // LVM Génova 79x48 · Saldo - PANDEADA · 12/11/2026
export const CORTE_ENTREGA_DESTRUCCIONES_ID = 142114; // LVR Versa 50x50 · Destrucción - PEGADA AL CONTRAMOLDE · 27/11/2026
