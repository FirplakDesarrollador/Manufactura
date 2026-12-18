import type { SupabaseClient } from '@supabase/supabase-js';
import type { CamposAusentismoTH } from './ausentismosTH';
import { supabaseTH } from '@/lib/mtto-autonomo/supabaseTH';

// Informe final de turno QZ (Quarzstone y RTM): reemplaza la hoja BD_RTM del Excel "Nivel de productividad".
// Todo se diligencia a mano; la meta, el tiempo laborado y las personas vienen del último día registrado en Productividad.

export const META_QZ_INICIAL = 5;
export const TIEMPO_LABORADO_QZ = 508;
export const MO_TEORICA_QZ = 1;
export const TOLERANCIA_REFLEJADOS_QZ_MIN = 5;
export const SIN_PROGRAMACION = 'Sin programación';

export interface FilaAusentismoQz extends CamposAusentismoTH { nombre: string; motivo: string }
export interface FilaParoQz { minutos: string; causa: string }
export interface ManualQz {
    ausentismos: FilaAusentismoQz[];
    moTeorica: string;
    tiempo: string;          // minutos laborados
    meta: string;            // OBJ PIEZAS
    qzPerforadas: string;
    qzAcabado: string;
    rtmInyeccion: string;
    rtmAcabado: string;
    parosReales: FilaParoQz[];
    reflejados: FilaParoQz[];
}
export type CampoQz = 'moTeorica' | 'tiempo' | 'meta' | 'qzPerforadas' | 'qzAcabado' | 'rtmInyeccion' | 'rtmAcabado';
export const manualVacioQz = (): ManualQz => ({
    ausentismos: [], moTeorica: '', tiempo: '', meta: '', qzPerforadas: '', qzAcabado: '', rtmInyeccion: '', rtmAcabado: '', parosReales: [], reflejados: []
});

export const MOTIVOS_AUSENTISMO_QZ = [
    'No se presentó a laborar durante todo el turno', 'Incapacitado', 'Cita médica', 'Se dirige a la EPS', 'Permiso',
    'Calamidad doméstica', 'Vacaciones', 'Licencia', 'No se ha reportado - no responde'
];
// Los paros reflejados que más se repiten en BD_PAROS para RTM
export const CAUSAS_REFLEJADO_QZ = [
    SIN_PROGRAMACION, 'Préstamo de personal para FV', 'Concentración de referencias de QZ', 'Sin MP para pulido', 'Operario en formación', 'Personal en vacaciones'
];

export const aNum = (s: string | undefined) => {
    const t = (s ?? '').trim().replace(',', '.');
    return t === '' || Number.isNaN(Number(t)) ? null : Number(t);
};

/** Total del día (BD_RTM "Total piezas dia RTM") = Quarzstone acabado + RTM acabado. null: falta escribirlo. */
export function acabadoQz(m: ManualQz): number | null {
    const q = aNum(m.qzAcabado), r = aNum(m.rtmAcabado);
    return q == null && r == null ? null : (q ?? 0) + (r ?? 0);
}

/** Minutos a reflejar ("Ajuste de tiempo" de BD_RTM): (meta − acabado) × tiempo laborado ÷ meta. */
export function tiempoAReflejarQz(m: ManualQz): number | null {
    const meta = aNum(m.meta), tiempo = aNum(m.tiempo), hecho = acabadoQz(m);
    if (!meta || meta < 0 || tiempo == null || hecho == null) return null;
    return Math.max(0, Math.round((meta - hecho) * (tiempo / meta)));
}

/** Personal activo de Mármol Sintético (ahí está la persona de Quarzstone, que sale de primera) para elegir los ausentes. */
export async function cargarPersonasQz(): Promise<string[]> {
    const { data, error } = await supabaseTH.from('empleados').select('nombreCompleto, cargo').eq('activo', true).eq('planta', 'Marmol sintetico').order('nombreCompleto', { ascending: true });
    if (error) throw error;
    const orden = (cargo: string | null) => (/quart?z/i.test(cargo || '') ? 0 : 1);
    return [...new Set([...(data || [])].sort((a, b) => orden(a.cargo) - orden(b.cargo)).map(e => (e.nombreCompleto || '').trim()).filter(Boolean))];
}

const valor = (s: string) => { const v = aNum(s); return v == null ? '-' : String(v); };

export function construirTextoQz(fecha: string, m: ManualQz): string {
    const aus = m.ausentismos.filter(x => x.nombre.trim());
    const total = acabadoQz(m), meta = aNum(m.meta);
    const fechaTxt = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const paros = (l: FilaParoQz[], vacio: string) => {
        const r = l.filter(p => p.causa.trim()).map(p => `-${p.minutos.trim() ? `${p.minutos.trim()} min ` : ''}${p.causa.trim()}`);
        return r.length ? r : [vacio];
    };
    return [
        '*INFORME FINAL QZ*', `_${fechaTxt}_`, '',
        `*AUSENTISMO:*${aus.length ? '' : ' Sin ausentismo'}`,
        ...aus.map(x => `-${x.nombre.trim()}${x.motivo.trim() ? ` ${x.motivo.trim().toLowerCase()}` : ''}`), '',
        '*QUARZSTONE*', `Perforadas: ${valor(m.qzPerforadas)}`, `Acabado: ${valor(m.qzAcabado)}`, '',
        '*RTM*', `Inyección: ${valor(m.rtmInyeccion)}`, `Acabado: ${valor(m.rtmAcabado)}`, '',
        `*Total piezas acabadas: ${total ?? '-'} de ${meta ?? '-'}*`,
        `*Productividad: ${total == null || !meta ? '-' : `${Math.round((total / meta) * 1000) / 10}%`.replace('.', ',')}*`, '',
        '*PAROS REALES:*', ...paros(m.parosReales, 'Sin paros reales'), '',
        '*PAROS REFLEJADOS:*', ...paros(m.reflejados, 'Sin paros reflejados')
    ].join('\n');
}

// Guardado (tabla informe_turno_qz, ver informe_turno_qz.sql). Nunca se borra: un informe por día que se actualiza.
export interface InformeQzGuardado {
    id: number; fecha: string; usuario_email: string | null;
    datos: { manual?: Partial<ManualQz> } | null; texto: string | null; updated_at: string;
}

const mensajeTabla = (e: { message?: string }) =>
    /informe_turno_qz/.test(e?.message || '') && /(does not exist|schema cache|not find)/i.test(e?.message || '')
        ? 'Falta ejecutar informe_turno_qz.sql en Supabase para poder guardar.'
        : e?.message || 'No se pudo guardar el informe';

export async function cargarInformesQz(client: SupabaseClient): Promise<InformeQzGuardado[]> {
    const { data, error } = await client.from('informe_turno_qz').select('id, fecha, usuario_email, datos, texto, updated_at')
        .eq('activo', true).order('fecha', { ascending: false }).limit(60);
    if (error) throw new Error(mensajeTabla(error));
    return (data as InformeQzGuardado[]) || [];
}

export async function guardarInformeQz(client: SupabaseClient, info: { id?: number; fecha: string; manual: ManualQz; texto: string }): Promise<number> {
    const { data: u } = await client.auth.getUser();
    const fila = {
        fecha: info.fecha, usuario_uuid: u?.user?.id ?? null, usuario_email: u?.user?.email ?? null,
        datos: { manual: info.manual }, texto: info.texto, updated_at: new Date().toISOString()
    };
    const { data, error } = info.id
        ? await client.from('informe_turno_qz').update(fila).eq('id', info.id).select('id').single()
        : await client.from('informe_turno_qz').insert(fila).select('id').single();
    if (error) throw new Error(mensajeTabla(error));
    return (data as { id: number }).id;
}
