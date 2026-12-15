import type { SupabaseClient } from '@supabase/supabase-js';
import type { CamposAusentismoTH } from './ausentismosTH';
import type { DotacionFv } from './dotacionFv';
import { supabaseTH } from '@/lib/mtto-autonomo/supabaseTH';
import { calcularParetoFv, calcularResumenFv, type FvPieza } from '@/lib/calidad/fvCalidad';

// Informe final de turno FV (Fibra de Vidrio): reemplaza el mensaje de cierre que el supervisor enviaba por WhatsApp.
// Por ahora todo se diligencia a mano (Control de Piso FV aún no se usa al 100 % en planta). Se jalan solos:
// el personal de la planta (Talento Humano) para los ausentismos y la calidad del día (Calidad FV) para el paro por no calidad.

// Conversión: cada tipo de bañera pesa distinto. Sencilla = 1, Hidro = 2, Multi = 3
// (ej. 5 sencillas + 7 hidros + 0 multis = 19 de conversión).
export const PESO_CONVERSION = { sencillas: 1, hidros: 2, multis: 3 } as const;
export const META_CONVERSION_FV_INICIAL = 27;

// Tiempo a reflejar, como la columna "Ajuste de tiempo" de BD_FV (Excel Nivel de productividad), que debe quedar en 0:
// T. LABORADO − Σ paros reflejados − Real Acabado conversión × (T. LABORADO ÷ OBJ PIEZAS)
// → paros a reflejar = (OBJ PIEZAS − conversión de acabado) × T. LABORADO ÷ OBJ PIEZAS (ej. (27 − 14) × 508 ÷ 27 = 245 min)
export const TIEMPO_LABORADO_FV = 508;
export const TOLERANCIA_REFLEJADOS_FV_MIN = 5;
export function tiempoAReportarFv(objPiezas: number | null, conversionAcabado: number | null, tiempoLaborado = TIEMPO_LABORADO_FV): number | null {
    if (objPiezas == null || conversionAcabado == null || objPiezas <= 0) return null;
    return Math.max(0, Math.round((objPiezas - conversionAcabado) * (tiempoLaborado / objPiezas)));
}

export interface FilaAusentismo extends CamposAusentismoTH { nombre: string; motivo: string }
export interface FilaParo { minutos: string; causa: string }
export interface ProcesoFv { sencillas: string; hidros: string; multis: string }

export interface ManualFv {
    ausentismos: FilaAusentismo[];
    pintura: ProcesoFv;
    acabado: ProcesoFv;
    metaConversion: string;      // meta de conversión del día (por defecto la del Esquema de Personal)
    dotacion?: DotacionFv | null; // personas del Esquema de Personal y meta = personas × 1,4
    parosReales: FilaParo[];
    reflejados: FilaParo[];
    nivelServicio: string;       // %
    nivelServicioHerrajes: string; // %
}

const procesoVacio = (): ProcesoFv => ({ sencillas: '', hidros: '', multis: '' });
export const manualVacioFv = (): ManualFv => ({
    ausentismos: [], pintura: procesoVacio(), acabado: procesoVacio(), metaConversion: '',
    parosReales: [], reflejados: [], nivelServicio: '', nivelServicioHerrajes: ''
});

export const MOTIVOS_AUSENTISMO_FV = [
    'No se presentó a laborar durante todo el turno', 'Incapacitado', 'Cita médica', 'Se dirige a la EPS', 'Permiso',
    'Calamidad doméstica', 'Vacaciones', 'Licencia', 'No se ha reportado - no responde'
];

export const aNumero = (s: string | undefined) => {
    const v = Number((s ?? '').trim().replace(',', '.'));
    return (s ?? '').trim() === '' || Number.isNaN(v) ? null : v;
};

// Total y conversión de un proceso (pintura o acabado)
export function totalesProceso(p: ProcesoFv) {
    const s = aNumero(p.sencillas) ?? 0, h = aNumero(p.hidros) ?? 0, mu = aNumero(p.multis) ?? 0;
    const vacio = [p.sencillas, p.hidros, p.multis].every(v => v.trim() === '');
    return {
        vacio,
        total: s + h + mu,
        conversion: s * PESO_CONVERSION.sencillas + h * PESO_CONVERSION.hidros + mu * PESO_CONVERSION.multis
    };
}

// Personal activo de Fibra de Vidrio (base de Talento Humano), para la lista de ausentismos
export async function cargarPersonasFv(): Promise<string[]> {
    const { data, error } = await supabaseTH
        .from('empleados')
        .select('nombreCompleto')
        .eq('activo', true)
        .eq('planta', 'Fibra de vidrio')
        .order('nombreCompleto', { ascending: true });
    if (error) throw error;
    return [...new Set((data || []).map(e => (e.nombreCompleto || '').trim()).filter(Boolean))];
}

// ---------------------------------------------------------------------------
// Calidad FV del día (misma fuente y cálculo de la app de Calidad FV: lista SharePoint vía /api/calidad/fv)
// ---------------------------------------------------------------------------

export interface CalidadDiaFv {
    revisadas: number;
    defectuosas: number;
    calidad: number | null;                      // % IFI del día
    pctMoldes: number | null;                    // % afectación por moldes del día (mismo cálculo de Indicadores)
    mes?: { revisadas: number; calidad: number | null; pctMoldes: number | null }; // acumulado del mes hasta el día
    rrc?: { nombre: string; cantidad: number }[]; // piezas del día con cada defecto RRC
    defectos: { nombre: string; cantidad: number }[]; // ocurrencias por defecto, sin defectos de molde
}

// Defectos que se reportan en el bloque RRC del informe FV (se buscan sin tildes ni mayúsculas)
export const RRC_FV = [
    { nombre: 'Pintura chorreada', clave: 'pintura chorreada' },
    { nombre: 'Marcación de fibra', clave: 'marcacion de fibra' },
    { nombre: 'Gelcoat desmoldado', clave: 'gelcoat desmoldado' }
];
const normalizarDefecto = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

const diaSiguiente = (fecha: string) => {
    const d = new Date(`${fecha}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
};

// Se consulta del 1 del mes al día del informe (una sola consulta): el día sale de ahí y el resto es el acumulado del mes.
// Usa el mismo servicio y los mismos cálculos de Calidad → Indicadores (no se modifican).
export async function cargarCalidadDiaFv(client: SupabaseClient, fecha: string): Promise<CalidadDiaFv> {
    const { data: s } = await client.auth.getSession();
    const inicioMes = `${fecha.slice(0, 7)}-01`;
    const resp = await fetch(`/api/calidad/fv?desde=${inicioMes}&hasta=${diaSiguiente(fecha)}`, {
        headers: { Authorization: `Bearer ${s.session?.access_token ?? ''}` },
        cache: 'no-store'
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !json?.success) throw new Error(json?.error || `Calidad FV respondió ${resp.status}`);
    const piezasMes = (json.piezas || []) as FvPieza[];
    const piezas = piezasMes.filter(p => p.fecha === fecha);
    const resumen = calcularResumenFv(piezas);
    const resumenMes = calcularResumenFv(piezasMes);
    return {
        revisadas: resumen.piezasRevisadas,
        defectuosas: resumen.piezasDefectuosas,
        calidad: resumen.piezasRevisadas > 0 ? resumen.calidad : null,
        pctMoldes: resumen.cantidadDefectos > 0 ? resumen.pctMoldes : null,
        mes: {
            revisadas: resumenMes.piezasRevisadas,
            calidad: resumenMes.piezasRevisadas > 0 ? resumenMes.calidad : null,
            pctMoldes: resumenMes.cantidadDefectos > 0 ? resumenMes.pctMoldes : null
        },
        // Piezas del día con cada defecto RRC (una pieza cuenta una vez)
        rrc: RRC_FV.map(r => ({ nombre: r.nombre, cantidad: piezas.filter(p => p.defectos.some(d => normalizarDefecto(d) === r.clave)).length })),
        defectos: calcularParetoFv(piezas).filter(d => !d.esMolde && d.name).map(d => ({ nombre: d.name, cantidad: d.cantidad }))
    };
}

// Sugerencias de paros reflejados: los que más se repiten en FV (abastecimiento y estructura) y no calidad con el top 3 de defectos
export function causasReflejadoFv(calidad: CalidadDiaFv | null): string[] {
    const top = (calidad?.defectos || []).slice(0, 3);
    return [
        'Falta de componentes desde la estructura (lista de materiales)',
        'Falta de abastecimiento: llegan incompletos los componentes',
        top.length ? `No calidad por ${top.map(d => `${d.nombre.toLowerCase()} (${d.cantidad})`).join(', ')}` : 'No calidad por'
    ];
}

// ---------------------------------------------------------------------------
// Texto del informe (mismo formato que se enviaba por WhatsApp)
// ---------------------------------------------------------------------------

const valor = (s: string) => (aNumero(s) == null ? '-' : String(aNumero(s)));
const porcentaje = (s: string) => (aNumero(s) == null ? '' : `${aNumero(s)}%`);
const paro = (p: FilaParo) => `${p.minutos.trim() ? `${p.minutos.trim()} Min ` : ''}${p.causa.trim()}`;
const conCausa = (arr: FilaParo[]) => arr.filter(p => p.causa.trim());

export function metaConversion(m: ManualFv) {
    return aNumero(m.metaConversion) ?? META_CONVERSION_FV_INICIAL;
}

const pct = (v: number | null | undefined) => (v == null ? '-' : `${Math.round(v * 10) / 10}%`);

export function construirTextoFv(fecha: string, m: ManualFv, calidad: CalidadDiaFv | null = null): string {
    const aus = m.ausentismos.filter(x => x.nombre.trim());
    const meta = metaConversion(m);
    const fechaTxt = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const l: string[] = [];

    l.push('*INFORME FINAL FV*', `_${fechaTxt}_`, '');
    l.push(`AUSENTISMO:${aus.length ? '' : ' Sin ausentismo'}`);
    aus.forEach(x => {
        l.push(`*${x.nombre.trim()}`);
        if (x.motivo.trim()) l.push(x.motivo.trim());
    });
    l.push('');

    const bloque = (titulo: string, p: ProcesoFv) => {
        const t = totalesProceso(p);
        l.push(`${titulo}:${t.vacio ? '-' : t.total}`);
        l.push(`CONVERSIÓN (${t.vacio ? '-' : t.conversion}/${meta})`);
        l.push(`SENCILLAS:${valor(p.sencillas)}`, `HIDROS:${valor(p.hidros)}`, `MULTIS:${valor(p.multis)}`, '');
    };
    bloque('PINTURA', m.pintura);
    bloque('ACABADO', m.acabado);

    // Calidad (de Calidad FV → Indicadores)
    l.push('CALIDAD:');
    l.push(`IFI del día: ${pct(calidad?.calidad)}`);
    l.push(`IFI acumulado del mes: ${pct(calidad?.mes?.calidad)}`);
    l.push(`Afectación por moldes: ${pct(calidad?.pctMoldes)}`);
    l.push('RRC:');
    RRC_FV.forEach(r => l.push(`${r.nombre}: ${calidad?.rrc ? (calidad.rrc.find(x => x.nombre === r.nombre)?.cantidad ?? 0) : '-'}`));
    l.push('');

    l.push('PAROS REALES:');
    const reales = conCausa(m.parosReales);
    l.push(...(reales.length ? reales.map(paro) : ['Sin paros reales']), '');
    l.push('PAROS REFLEJADOS:');
    const refl = conCausa(m.reflejados);
    l.push(...(refl.length ? refl.map(paro) : ['Sin paros reflejados']), '');

    l.push(`Nivel de servicio: ${porcentaje(m.nivelServicio)}`);
    l.push(`Nivel de servicio herrajes: ${porcentaje(m.nivelServicioHerrajes)}`);
    return l.join('\n');
}

// ---------------------------------------------------------------------------
// Guardado (tabla informe_turno_fv, ver informe_turno_fv.sql). Nunca se borra: un informe por día que se actualiza.
// ---------------------------------------------------------------------------

export interface InformeFvGuardado {
    id: number;
    fecha: string;
    usuario_email: string | null;
    datos: { manual?: Partial<ManualFv>; calidad?: CalidadDiaFv | null } | null;
    texto: string | null;
    updated_at: string;
}

// Respaldo cuando no se puede leer el Esquema de Personal: se toma la del último informe guardado antes de la fecha
export function metaConversionPorDefecto(informes: InformeFvGuardado[], fecha: string): number {
    const previo = informes
        .filter(i => i.fecha < fecha && aNumero(i.datos?.manual?.metaConversion) != null)
        .sort((x, y) => (x.fecha < y.fecha ? 1 : -1))[0];
    return previo ? aNumero(previo.datos?.manual?.metaConversion)! : META_CONVERSION_FV_INICIAL;
}

const mensajeTabla = (e: { message?: string }) =>
    /informe_turno_fv/.test(e?.message || '') && /(does not exist|schema cache|not find)/i.test(e?.message || '')
        ? 'Falta ejecutar informe_turno_fv.sql en Supabase para poder guardar.'
        : e?.message || 'No se pudo guardar el informe';

export async function cargarInformesFv(client: SupabaseClient): Promise<InformeFvGuardado[]> {
    const { data, error } = await client
        .from('informe_turno_fv')
        .select('id, fecha, usuario_email, datos, texto, updated_at')
        .eq('activo', true)
        .order('fecha', { ascending: false })
        .limit(60);
    if (error) throw new Error(mensajeTabla(error));
    return (data as InformeFvGuardado[]) || [];
}

export async function guardarInformeFv(
    client: SupabaseClient,
    info: { id?: number; fecha: string; manual: ManualFv; calidad: CalidadDiaFv | null; texto: string }
): Promise<number> {
    const { data: u } = await client.auth.getUser();
    const fila = {
        fecha: info.fecha,
        usuario_uuid: u?.user?.id ?? null,
        usuario_email: u?.user?.email ?? null,
        datos: { manual: info.manual, calidad: info.calidad },
        texto: info.texto,
        updated_at: new Date().toISOString()
    };
    if (info.id) {
        const { error } = await client.from('informe_turno_fv').update(fila).eq('id', info.id);
        if (error) throw new Error(mensajeTabla(error));
        return info.id;
    }
    const { data, error } = await client.from('informe_turno_fv').insert(fila).select('id').single();
    if (error) throw new Error(mensajeTabla(error));
    return (data as { id: number }).id;
}
