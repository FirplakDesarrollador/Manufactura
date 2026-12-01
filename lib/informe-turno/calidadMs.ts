import type { SupabaseClient } from '@supabase/supabase-js';
import { calcularResumen, fetchCatalogoDefectosMs, fetchMsReportes, normalizarPiezas, type MsReporteRaw } from '@/lib/calidad/msCalidad';

// Informe de calidad MS hora a hora: el reporte que el supervisor de calidad armaba a mano (8 AM, 10 AM, 2 PM, fin de turno)
// con los datos de la app de Calidad MS. Es acumulado del día (desde las 00:00 de Colombia hasta la hora del corte).
//  - % calidad y piezas revisadas: mismo cálculo de Calidad MS (pieza buena = sin defectos o solo opaco)
//  - Piezas enviadas a reparación: piezas con Reparación (no pasan derecho) que tienen algún defecto que sí se repara
//    (rayas, poros, acumulación de cera, molde rayado/fisurado y pintura chorreada nunca van a reparación)
//  - Defectos más significativos (sin opacos): el top 3 de defectos por piezas (con (R) si van a reparación);
//    luego los demás defectos de piezas que van a reparación especial, marcados (R), sin repetir los del top 3.
//    Los defectos de molde, rayas, cera, pintura chorreada, desagüe delgado y despique en flauta no se muestran.
//  - Saldos y destrucciones: registros "Saldo - CAUSA" / "Destrucción - CAUSA" de Calidad MS, con la referencia

export type CorteCalidadMs = '8AM' | '10AM' | '2PM' | 'FIN';

export const CORTES_CALIDAD_MS: { id: CorteCalidadMs; label: string; hora: number | null }[] = [
    { id: '8AM', label: '8 AM', hora: 8 },
    { id: '10AM', label: '10 AM', hora: 10 },
    { id: '2PM', label: '2 PM', hora: 14 },
    { id: 'FIN', label: 'FIN DE TURNO', hora: null }
];

// Corte que corresponde a la hora actual de Colombia (el último que ya pasó; antes de las 8 AM, el de las 8 AM)
export function cortePorHora(): CorteCalidadMs {
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    if (h >= 18) return 'FIN';
    if (h >= 14) return '2PM';
    if (h >= 10) return '10AM';
    return '8AM';
}

// cantidad: piezas con el defecto; enReparacion: de esas, las que van a reparación especial; top: entre los 3 más significativos
export interface DefectoInforme { nombre: string; cantidad: number; enReparacion: number; top: boolean }
export interface EventoInforme { referencia: string; causa: string; cantidad: number }

export interface DatosCalidadMs {
    calidad: number | null;
    revisadas: number;
    reparacion: number;
    opacos: number;
    defectos: DefectoInforme[];        // todos los que se muestran (sin opacos, saldos, destrucciones ni los ocultos por regla)
    saldos: EventoInforme[];
    destrucciones: EventoInforme[];
    hasta: string;                     // hora hasta la que se tomaron los datos (ISO)
}

export interface ManualCalidadMs {
    novedades: string;
    ocultos: string[];                 // nombres de defectos que el supervisor quitó del informe
    agregados?: DefectoAgregado[];     // piezas que el supervisor suma a mano (ej. una que aún no está en Calidad MS)
}

// Defecto sumado a mano: cantidad de piezas y si van a reparación especial (R)
export interface DefectoAgregado { nombre: string; cantidad: number; reparacion: boolean }

export const manualCalidadVacio = (): ManualCalidadMs => ({ novedades: '', ocultos: [], agregados: [] });
export const claveDefecto = (d: DefectoInforme) => d.nombre;

const diaSiguiente = (fecha: string) => {
    const d = new Date(`${fecha}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
};

// "12. Despique por mala manipulación" → "despique por mala manipulación"
const limpiarNombre = (s: string) => s.replace(/^\s*\d+\s*[.)-]\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase();
const RE_SD = /^\s*(saldo|destrucci[oó]n)\s*-\s*(.+)$/i;
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const esOpaco = (s: string) => /^opaco/.test(sinTildes(limpiarNombre(s)));

// Defectos que nunca van a reparación especial (la pieza sigue derecho aunque Calidad MS la marque con Reparación):
// rayas, molde con poros, acumulación de cera, molde rayado, molde fisurado y pintura chorreada
const NUNCA_REPARACION = [/raya/, /poro/, /acumulacion de cera/, /molde fisurado/, /molde despicado/, /marcacion reparacion del molde/, /chorread/];
export const vaAReparacion = (nombre: string) => !NUNCA_REPARACION.some(re => re.test(sinTildes(limpiarNombre(nombre))));

// Defectos que no se muestran en el informe (sí siguen contando en % calidad y piezas revisadas)
const NO_MOSTRAR = [...NUNCA_REPARACION, /desague delgado/, /despique en flauta/];
const seMuestra = (nombre: string) => !NO_MOSTRAR.some(re => re.test(sinTildes(limpiarNombre(nombre))));

function textoDefecto(d: any): string {
    if (d == null) return '';
    if (typeof d === 'string') {
        try { return textoDefecto(JSON.parse(d)); } catch { return d; }
    }
    return String(d.defecto ?? d.Defecto ?? d.nombre ?? d.Nombre ?? '');
}

function listaDefectos(raw: any): any[] {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string') {
        try { const v = JSON.parse(raw); return Array.isArray(v) ? v : [raw]; } catch { return [raw]; }
    }
    return [];
}

const agruparEventos = (arr: { referencia: string; causa: string }[]): EventoInforme[] => {
    const m = new Map<string, EventoInforme>();
    arr.forEach(e => {
        const k = `${e.referencia}|${e.causa}`;
        const x = m.get(k) || { ...e, cantidad: 0 };
        x.cantidad += 1;
        m.set(k, x);
    });
    return [...m.values()];
};

export async function cargarDatosCalidadMs(client: SupabaseClient, fecha: string, corte: CorteCalidadMs): Promise<DatosCalidadMs> {
    const hora = CORTES_CALIDAD_MS.find(c => c.id === corte)?.hora ?? null;
    const desde = new Date(`${fecha}T00:00:00-05:00`).toISOString();
    const hasta = hora == null
        ? new Date(`${diaSiguiente(fecha)}T00:00:00-05:00`).toISOString()
        : new Date(`${fecha}T${String(hora).padStart(2, '0')}:00:00-05:00`).toISOString();

    const [reportes, catalogo] = await Promise.all([fetchMsReportes(client, desde, hasta), fetchCatalogoDefectosMs(client)]);
    const piezas = normalizarPiezas(reportes, catalogo);
    const resumen = calcularResumen(piezas);

    // Defectos por pieza (una pieza cuenta una vez por defecto), separados en reparación especial (R) y piezas que siguen derecho
    const conteo = new Map<string, DefectoInforme>();
    let reparacion = 0;
    for (const p of piezas) {
        const reales = [...new Set(p.defectos.map(d => d.nombre).filter(n => n && !esOpaco(n) && !RE_SD.test(n)).map(limpiarNombre))];
        if (!reales.length) continue;
        // La pieza va a reparación solo si está marcada con Reparación y tiene algún defecto que sí se repara
        const aReparacion = p.esReparacion && reales.some(vaAReparacion);
        if (aReparacion) reparacion += 1;
        reales.filter(seMuestra).forEach(nombre => {
            const x = conteo.get(nombre) || { nombre, cantidad: 0, enReparacion: 0, top: false };
            x.cantidad += 1;
            if (aReparacion && vaAReparacion(nombre)) x.enReparacion += 1;
            conteo.set(nombre, x);
        });
    }
    const defectos = [...conteo.values()];

    // Saldos y destrucciones (se leen de todos los defectos del registro, no solo de los 3 primeros)
    const saldos: { referencia: string; causa: string }[] = [];
    const destrucciones: { referencia: string; causa: string }[] = [];
    for (const r of reportes as MsReporteRaw[]) {
        for (const d of listaDefectos(r.defecto)) {
            const m = textoDefecto(d).match(RE_SD);
            if (!m) continue;
            const producto: { Referencia?: string | null } | null = Array.isArray(r.producto) ? (r.producto as any[])[0] : r.producto ?? null;
            const evento = { referencia: String(producto?.Referencia || 'Sin referencia').trim(), causa: m[2].trim().toLowerCase() };
            (m[1].toLowerCase().startsWith('saldo') ? saldos : destrucciones).push(evento);
        }
    }

    return {
        calidad: resumen.piezasRevisadas > 0 ? resumen.calidad : null,
        revisadas: resumen.piezasRevisadas,
        reparacion,
        opacos: resumen.piezasOpaco,
        defectos,
        saldos: agruparEventos(saldos),
        destrucciones: agruparEventos(destrucciones),
        hasta
    };
}

// Defectos del informe con lo sumado a mano: top 3 por piezas (vayan o no a reparación) y después los demás que van a
// reparación especial, sin repetir los del top 3. También devuelve las piezas enviadas a reparación con lo sumado.
export function armarDefectos(a: DatosCalidadMs | null, m: ManualCalidadMs): { defectos: DefectoInforme[]; reparacion: number } {
    if (!a) return { defectos: [], reparacion: 0 };
    const mapa = new Map<string, DefectoInforme>(a.defectos.map(d => [d.nombre, { ...d, top: false }]));
    let reparacion = a.reparacion;
    for (const x of m.agregados || []) {
        const nombre = limpiarNombre(x.nombre.replace(/s*(d+)s*$/, ''));
        const n = Math.max(0, Math.round(Number(x.cantidad) || 0));
        if (!nombre || !n) continue;
        const d = mapa.get(nombre) || { nombre, cantidad: 0, enReparacion: 0, top: false };
        d.cantidad += n;
        if (x.reparacion) { d.enReparacion += n; reparacion += n; }
        mapa.set(nombre, d);
    }
    const porCantidad = [...mapa.values()].filter(d => !m.ocultos.includes(d.nombre))
        .sort((x, y) => y.cantidad - x.cantidad || y.enReparacion - x.enReparacion || x.nombre.localeCompare(y.nombre));
    porCantidad.slice(0, 3).forEach(d => { d.top = true; });
    const ocultos = [...mapa.values()].filter(d => m.ocultos.includes(d.nombre)); // se listan tachados para poder volver a incluirlos
    return {
        defectos: [
            ...porCantidad.filter(d => d.top),
            ...[...porCantidad.filter(d => !d.top && d.enReparacion > 0), ...ocultos]
                .sort((x, y) => y.enReparacion - x.enReparacion || x.nombre.localeCompare(y.nombre))
        ],
        reparacion
    };
}

// ---------------------------------------------------------------------------
// Texto del informe (mismo formato que el supervisor enviaba por WhatsApp)
// ---------------------------------------------------------------------------

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const evento = (e: EventoInforme) => `- ${capital(e.referencia.toLowerCase())} (${e.causa})${e.cantidad > 1 ? ` ${e.cantidad} unds` : ''}`;

export function construirTextoCalidadMs(fecha: string, corte: CorteCalidadMs, a: DatosCalidadMs | null, m: ManualCalidadMs): string {
    const label = CORTES_CALIDAD_MS.find(c => c.id === corte)?.label || corte;
    const l: string[] = [];
    l.push(fecha.split('-').reverse().join('/'), `*Reporte calidad MS ${label}*`, '');
    l.push(`% calidad: ${a?.calidad == null ? '-' : a.calidad.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`);
    l.push(`Piezas revisadas: ${a ? a.revisadas : '-'}`);
    const armado = armarDefectos(a, m);
    l.push(`Piezas enviadas reparación hasta ${label} - ${a ? armado.reparacion : '-'}`, '');

    // Top 3 con todas sus piezas (con (R) si alguna va a reparación); los demás solo con las piezas que van a reparación
    const visibles = armado.defectos.filter(d => !m.ocultos.includes(claveDefecto(d)));
    const linea = (d: DefectoInforme) => `- ${d.nombre} ${d.top ? d.cantidad : d.enReparacion}${d.enReparacion > 0 ? ' (R)' : ''}`;
    l.push('*Top 3 defectos más significativos*');
    visibles.filter(d => d.top).forEach(d => l.push(linea(d)));
    l.push('');
    const otros = visibles.filter(d => !d.top);
    if (otros.length) {
        l.push('*Otros defectos que van a reparación*');
        otros.forEach(d => l.push(linea(d)));
        l.push('');
    }

    l.push('*Destrucciones*');
    (a?.destrucciones || []).forEach(e => l.push(evento(e)));
    l.push('');
    l.push('*Saldos*');
    (a?.saldos || []).forEach(e => l.push(evento(e)));
    l.push('');

    l.push('*Novedades y/o observaciones*');
    if (m.novedades.trim()) l.push(m.novedades.trim());

    return l.join('\n');
}

// ---------------------------------------------------------------------------
// Guardado (tabla informe_calidad_ms, ver informe_calidad_ms.sql): un informe por día y corte que se actualiza; nunca se borra
// ---------------------------------------------------------------------------

export interface InformeCalidadMsGuardado {
    id: number;
    fecha: string;
    corte: CorteCalidadMs;
    usuario_email: string | null;
    datos: { manual?: Partial<ManualCalidadMs>; auto?: DatosCalidadMs } | null;
    texto: string | null;
    updated_at: string;
}

const mensajeTabla = (e: { message?: string }) =>
    /informe_calidad_ms/.test(e?.message || '') && /(does not exist|schema cache|not find)/i.test(e?.message || '')
        ? 'Falta ejecutar informe_calidad_ms.sql en Supabase para poder guardar.'
        : e?.message || 'No se pudo guardar el informe';

export async function cargarInformesCalidadMs(client: SupabaseClient): Promise<InformeCalidadMsGuardado[]> {
    const { data, error } = await client
        .from('informe_calidad_ms')
        .select('id, fecha, corte, usuario_email, datos, texto, updated_at')
        .eq('activo', true)
        .order('fecha', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(80);
    if (error) throw new Error(mensajeTabla(error));
    return (data as InformeCalidadMsGuardado[]) || [];
}

export async function guardarInformeCalidadMs(
    client: SupabaseClient,
    info: { id?: number; fecha: string; corte: CorteCalidadMs; manual: ManualCalidadMs; auto: DatosCalidadMs | null; texto: string }
): Promise<number> {
    const { data: u } = await client.auth.getUser();
    const fila = {
        fecha: info.fecha,
        corte: info.corte,
        usuario_uuid: u?.user?.id ?? null,
        usuario_email: u?.user?.email ?? null,
        datos: { manual: info.manual, auto: info.auto },
        texto: info.texto,
        updated_at: new Date().toISOString()
    };
    if (info.id) {
        const { error } = await client.from('informe_calidad_ms').update(fila).eq('id', info.id);
        if (error) throw new Error(mensajeTabla(error));
        return info.id;
    }
    const { data, error } = await client.from('informe_calidad_ms').insert(fila).select('id').single();
    if (error) throw new Error(mensajeTabla(error));
    return (data as { id: number }).id;
}
