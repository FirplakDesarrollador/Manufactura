import { supabase } from '@/lib/supabase';

export type ProcesoConsumoKey =
    | 'pintura_ms'
    | 'vaciado_ms'
    | 'pintura_fv'
    | 'vaciado_fv'
    | 'masilla_fv';

export interface ProcesoConsumoConfig {
    key: ProcesoConsumoKey;
    nombre: string;
    nombreCorto: string;
    planta: 'MS' | 'FV';
    plantaNombre: string;
    soportaCicloDosPiezas: boolean;
    usaGalgas: boolean;
    labelMaterial: string;
    tiposMaterial: string[];
    unidad: string;
}

export const PROCESOS_CONSUMO: ProcesoConsumoConfig[] = [
    {
        key: 'pintura_ms',
        nombre: 'Pintura MS',
        nombreCorto: 'Pintura MS',
        planta: 'MS',
        plantaNombre: 'Mármol Sintético',
        soportaCicloDosPiezas: true,
        usaGalgas: true,
        labelMaterial: 'Color / Tipo Gelcoat',
        tiposMaterial: ['BLANCO', 'MARFIL', 'NEGRO', 'GRIS', 'NATURAL'],
        unidad: 'kg'
    },
    {
        key: 'vaciado_ms',
        nombre: 'Vaciado MS',
        nombreCorto: 'Vaciado MS',
        planta: 'MS',
        plantaNombre: 'Mármol Sintético',
        soportaCicloDosPiezas: false,
        usaGalgas: false,
        labelMaterial: 'Tipo de Resina',
        tiposMaterial: ['ULTRACASTER', 'ADM'],
        unidad: 'kg'
    },
    {
        key: 'pintura_fv',
        nombre: 'Pintura FV',
        nombreCorto: 'Pintura FV',
        planta: 'FV',
        plantaNombre: 'Fibra de Vidrio',
        soportaCicloDosPiezas: false,
        usaGalgas: true,
        labelMaterial: 'Tipo / Color Gelcoat',
        tiposMaterial: ['BLANCO', 'MARFIL'],
        unidad: 'kg'
    },
    {
        key: 'vaciado_fv',
        nombre: 'Vaciado FV',
        nombreCorto: 'Vaciado FV',
        planta: 'FV',
        plantaNombre: 'Fibra de Vidrio',
        soportaCicloDosPiezas: false,
        usaGalgas: true,
        labelMaterial: 'Tipo de Resina',
        tiposMaterial: ['VIRGEN', 'CARGADA'],
        unidad: 'kg'
    },
    {
        key: 'masilla_fv',
        nombre: 'Masilla FV',
        nombreCorto: 'Masilla FV',
        planta: 'FV',
        plantaNombre: 'Fibra de Vidrio',
        soportaCicloDosPiezas: false,
        usaGalgas: false,
        labelMaterial: '',
        tiposMaterial: [],
        unidad: 'kg'
    }
];

export interface RegistroConsumo {
    id: number;
    created_at: string;
    fecha: string; // YYYY-MM-DD
    planta: 'MS' | 'FV';
    proceso: ProcesoConsumoKey;
    tipo_resina: string | null;
    es_ciclo_dos_piezas: boolean;
    referencia: string;
    peso_sap: number;
    referencia_2: string | null;
    peso_sap_2: number | null;
    peso_sap_total: number;
    peso_real: number;
    peso_real_2: number | null;
    diferencia: number;
    porcentaje_variacion: number | null;
    galga_pared: number | null;
    galga_piso: number | null;
    operario: string | null;
    observaciones: string | null;
    registrado_por: string | null;
}

export interface ReferenciaSapSugerencia {
    referencia: string;
    sku?: string | null;
    moldeSku?: string | null;
    pesoSapResina?: number | null;
    pesoSapGelcoat?: number | null;
    pesoSapMasilla?: number | null;
    tipoResina?: string | null;
    planta: 'MS' | 'FV';
    origen: 'sap' | 'historial';
    enPiso?: boolean;
    ofsActivas?: string[];
}

export function hoyBogotaYMD(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}

/**
 * Carga los productos con SKU oficial desde:
 *  - FV: productos_fv_pesos (pesos SAP precalculados de Fibra de Vidrio)
 *  - MS: Control de Piso Mármol (ordenes_fabricacion activas + query_productos_ms con cantGelcoat y masa/kilos)
 */
export async function cargarSugerenciasReferencias(): Promise<{
    fv: ReferenciaSapSugerencia[];
    ms: ReferenciaSapSugerencia[];
}> {
    const fvList: ReferenciaSapSugerencia[] = [];
    const msList: ReferenciaSapSugerencia[] = [];

    const [fvRes, msProdRes, msOrdenesRes] = await Promise.allSettled([
        supabase
            .from('productos_fv_pesos')
            .select(
                'producto_sku, producto_descripcion, resina_banera_kg, resina_banera_tipo, gelcoat_banera_kg, resina_faldon_kg, resina_faldon_tipo, gelcoat_faldon_kg'
            )
            .is('error', null)
            .order('producto_descripcion', { ascending: true })
            .limit(1500),
        supabase
            .from('query_productos_ms')
            .select('producto_sku, producto_descripcion, molde_sku, cantGelcoat, kilos, masa')
            .order('producto_descripcion', { ascending: true })
            .limit(1500),
        supabase
            .from('ordenes_fabricacion')
            .select('orden_fabricacion, producto_sku, producto_descripcion, molde_sku, kilos_gelcoat')
            .eq('pendiente', true)
            .order('orden_fabricacion', { ascending: false })
            .limit(500)
    ]);

    if (fvRes.status === 'fulfilled' && !fvRes.value.error && fvRes.value.data) {
        for (const row of fvRes.value.data as any[]) {
            const sku = String(row.producto_sku || '').trim();
            const desc = String(row.producto_descripcion || '').trim();
            if (!sku || !desc) continue;
            fvList.push({
                referencia: desc,
                sku,
                pesoSapResina:
                    row.resina_banera_kg != null
                        ? Number(row.resina_banera_kg)
                        : row.resina_faldon_kg != null
                        ? Number(row.resina_faldon_kg)
                        : null,
                pesoSapGelcoat:
                    row.gelcoat_banera_kg != null
                        ? Number(row.gelcoat_banera_kg)
                        : row.gelcoat_faldon_kg != null
                        ? Number(row.gelcoat_faldon_kg)
                        : null,
                tipoResina: row.resina_banera_tipo
                    ? String(row.resina_banera_tipo).toUpperCase()
                    : row.resina_faldon_tipo
                    ? String(row.resina_faldon_tipo).toUpperCase()
                    : null,
                planta: 'FV',
                origen: 'sap'
            });
        }
    }

    // Construir mapa de órdenes activas en Control de Piso Mármol (/marmol) por producto_sku
    const ordenesPorSku = new Map<
        string,
        { ofs: string[]; desc: string; moldeSku: string | null; kilosGelcoat: number | null }
    >();
    if (msOrdenesRes.status === 'fulfilled' && !msOrdenesRes.value.error && msOrdenesRes.value.data) {
        for (const ord of msOrdenesRes.value.data as any[]) {
            const sku = String(ord.producto_sku || '').trim();
            if (!sku) continue;
            const ofNum = String(ord.orden_fabricacion || '').trim();
            const desc = String(ord.producto_descripcion || '').trim();
            const molde = ord.molde_sku ? String(ord.molde_sku).trim() : null;
            const kgGel =
                ord.kilos_gelcoat != null && Number(ord.kilos_gelcoat) > 0 ? Number(ord.kilos_gelcoat) : null;

            const prev = ordenesPorSku.get(sku);
            if (prev) {
                if (ofNum && !prev.ofs.includes(ofNum)) prev.ofs.push(ofNum);
                if (!prev.desc && desc) prev.desc = desc;
                if (!prev.moldeSku && molde) prev.moldeSku = molde;
                if (prev.kilosGelcoat == null && kgGel != null) prev.kilosGelcoat = kgGel;
            } else {
                ordenesPorSku.set(sku, {
                    ofs: ofNum ? [ofNum] : [],
                    desc,
                    moldeSku: molde,
                    kilosGelcoat: kgGel
                });
            }
        }
    }

    const skusMsAgregados = new Set<string>();
    if (msProdRes.status === 'fulfilled' && !msProdRes.value.error && msProdRes.value.data) {
        for (const row of msProdRes.value.data as any[]) {
            const sku = String(row.producto_sku || '').trim();
            const desc = String(row.producto_descripcion || '').trim();
            if (!sku || !desc) continue;
            skusMsAgregados.add(sku);

            const ordInfo = ordenesPorSku.get(sku);
            const cantGel =
                row.cantGelcoat != null && Number(row.cantGelcoat) > 0
                    ? Number(row.cantGelcoat)
                    : ordInfo?.kilosGelcoat ?? null;
            const pesoMasa =
                row.kilos != null && Number(row.kilos) > 0
                    ? Number(row.kilos)
                    : row.masa != null && Number(row.masa) > 0
                    ? Number(row.masa)
                    : null;

            msList.push({
                referencia: desc,
                sku,
                moldeSku: row.molde_sku ? String(row.molde_sku).trim() : ordInfo?.moldeSku ?? null,
                pesoSapGelcoat: cantGel,
                pesoSapResina: pesoMasa,
                planta: 'MS',
                origen: 'sap',
                enPiso: Boolean(ordInfo),
                ofsActivas: ordInfo?.ofs || []
            });
        }
    }

    // Incluir también cualquier OF pendiente en Control de Piso cuyo SKU aún no esté en query_productos_ms
    for (const [sku, ordInfo] of ordenesPorSku.entries()) {
        if (skusMsAgregados.has(sku) || !ordInfo.desc) continue;
        msList.push({
            referencia: ordInfo.desc,
            sku,
            moldeSku: ordInfo.moldeSku,
            pesoSapGelcoat: ordInfo.kilosGelcoat,
            pesoSapResina: null,
            planta: 'MS',
            origen: 'sap',
            enPiso: true,
            ofsActivas: ordInfo.ofs
        });
    }

    // Priorizar las referencias que están actualmente en Control de Piso Mármol (enPiso = true)
    msList.sort((a, b) => {
        if (Boolean(a.enPiso) !== Boolean(b.enPiso)) return a.enPiso ? -1 : 1;
        return a.referencia.localeCompare(b.referencia);
    });

    return {
        fv: fvList,
        ms: msList
    };
}

export async function cargarConsumos(): Promise<RegistroConsumo[]> {
    const { data, error } = await supabase
        .from('calidad_consumos')
        .select('*')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(500);

    if (error) {
        console.error('Error cargando calidad_consumos:', error);
        return [];
    }
    return (data || []) as RegistroConsumo[];
}
