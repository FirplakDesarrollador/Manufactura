import type { SupabaseClient } from '@supabase/supabase-js';
import type { CamposAusentismoTH } from './ausentismosTH';
import { supabaseTH } from '@/lib/mtto-autonomo/supabaseTH';

// Informe final de turno CEFI: reemplaza la hoja BD_CEFI del Excel "Nivel de productividad".
// Procesos: Corte, Enchape y Empaque. La productividad se mide por el EMPAQUE (Empaque Total Piezas día = Real Acabado).
// La meta, el tiempo laborado y las personas vienen del último día registrado en Productividad (editable).
// Los paros se anticipan con el tiempo de ciclo propio de la planta: TCp = tiempo laborado ÷ meta.

export const META_CEFI_INICIAL = 467;
export const TIEMPO_LABORADO_CEFI = 400;
export const MO_TEORICA_CEFI = 24;
export const TOLERANCIA_REFLEJADOS_CEFI_MIN = 5;
export const SIN_PROGRAMACION = 'Sin programación';

// CEFI trabaja 3 turnos
export type TurnoCefi = 'T1' | 'T2' | 'T3';
export const TURNOS_CEFI: { id: TurnoCefi; horario: string }[] = [
    { id: 'T1', horario: '6:00 a. m. – 1:20 p. m.' },
    { id: 'T2', horario: '1:20 p. m. – 8:40 p. m.' },
    { id: 'T3', horario: '8:40 p. m. – 5:52 a. m.' },
];
export const horarioTurno = (t: TurnoCefi) => TURNOS_CEFI.find(x => x.id === t)?.horario ?? '';
/** Turno sugerido según la hora actual de Bogotá. */
export function turnoSugerido(): TurnoCefi {
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', hour12: false }).format(new Date()));
    const min = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', minute: '2-digit' }).format(new Date()));
    const hm = h * 60 + min;
    if (hm >= 6 * 60 && hm < 13 * 60 + 20) return 'T1';
    if (hm >= 13 * 60 + 20 && hm < 20 * 60 + 40) return 'T2';
    return 'T3';
}

export interface FilaAusentismoCefi extends CamposAusentismoTH { nombre: string; motivo: string }
export interface FilaParoCefi { minutos: string; causa: string }
export interface ManualCefi {
    ausentismos: FilaAusentismoCefi[];
    moTeorica: string;
    tiempo: string;          // minutos laborados
    meta: string;            // OBJ PIEZAS
    corte: string;           // Corte Total Piezas día
    enchape: string;         // Enchape Total Piezas día
    empaque: string;         // Empaque Total Piezas día (mide la productividad)
    parosReales: FilaParoCefi[];
    reflejados: FilaParoCefi[];
}
export type CampoCefi = 'moTeorica' | 'tiempo' | 'meta' | 'corte' | 'enchape' | 'empaque';
export const manualVacioCefi = (): ManualCefi => ({
    ausentismos: [], moTeorica: '', tiempo: '', meta: '', corte: '', enchape: '', empaque: '', parosReales: [], reflejados: []
});

export const MOTIVOS_AUSENTISMO_CEFI = [
    'No se presentó a laborar durante todo el turno', 'Incapacitado', 'Cita médica', 'Se dirige a la EPS', 'Permiso',
    'Calamidad doméstica', 'Vacaciones', 'Licencia', 'No se ha reportado - no responde'
];
// Paros reflejados propios de CEFI (los que más se repiten en BD_PAROS para CEFI)
export const CAUSAS_REFLEJADO_CEFI = [
    SIN_PROGRAMACION, 'Bajo flujo por inspección de puertas Shaker', 'Sin estibas', 'Bajo flujo empaque paneles y filler',
    'Doble proceso ranura muebles', 'Concentración de cocinas', 'Bajo flujo taladro Holzher', 'Sin cajas alto flujo complementos',
    'Operario en formación', 'Personal en vacaciones'
];
// Paros reales propios de CEFI (sugerencias para el supervisor)
export const CAUSAS_REAL_CEFI = [
    'Novedad cilindro', 'No operativa por faltante de repuesto', 'Limpieza enchapadora Holzher', 'Limpieza enchapadora Stefani',
    'Programación manual seccionadora', 'Novedad eje de subida', 'Bloqueo de herramientas', 'Canto despegado', 'Armado cocina taladro'
];

export const aNum = (s: string | undefined) => {
    const t = (s ?? '').trim().replace(',', '.');
    return t === '' || Number.isNaN(Number(t)) ? null : Number(t);
};

/** Total del día (BD_CEFI "Empaque Total Piezas dia") = el empaque. null: falta escribirlo. */
export function acabadoCefi(m: ManualCefi): number | null {
    return aNum(m.empaque);
}

/** Tiempo de ciclo propio de la planta (min/pieza): tiempo laborado ÷ meta (TCp de BD_CEFI). */
export function tcpCefi(m: ManualCefi): number | null {
    const meta = aNum(m.meta), tiempo = aNum(m.tiempo);
    if (!meta || meta <= 0 || tiempo == null) return null;
    return tiempo / meta;
}

/** Minutos a reflejar ("TIEMPO A REPORTAR" de BD_CEFI): (meta − empaque) × TCp. */
export function tiempoAReflejarCefi(m: ManualCefi): number | null {
    const meta = aNum(m.meta), hecho = acabadoCefi(m), tcp = tcpCefi(m);
    if (!meta || meta < 0 || hecho == null || tcp == null) return null;
    return Math.max(0, Math.round((meta - hecho) * tcp));
}

/** Personal activo de CEFI para elegir los ausentes. */
export async function cargarPersonasCefi(): Promise<string[]> {
    const { data, error } = await supabaseTH.from('empleados').select('nombreCompleto').eq('activo', true).eq('planta', 'Cefi').order('nombreCompleto', { ascending: true });
    if (error) throw error;
    return [...new Set((data || []).map(e => (e.nombreCompleto || '').trim()).filter(Boolean))];
}

const valor = (s: string) => { const v = aNum(s); return v == null ? '-' : String(v); };

export function construirTextoCefi(fecha: string, turno: TurnoCefi, m: ManualCefi): string {
    const aus = m.ausentismos.filter(x => x.nombre.trim());
    const total = acabadoCefi(m), meta = aNum(m.meta);
    const fechaTxt = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const paros = (l: FilaParoCefi[], vacio: string) => {
        const r = l.filter(p => p.causa.trim()).map(p => `-${p.minutos.trim() ? `${p.minutos.trim()} min ` : ''}${p.causa.trim()}`);
        return r.length ? r : [vacio];
    };
    return [
        `*INFORME FINAL CEFI · ${turno}*`, `_${fechaTxt}_`, `_Turno ${turno}: ${horarioTurno(turno)}_`, '',
        `*AUSENTISMO:*${aus.length ? '' : ' Sin ausentismo'}`,
        ...aus.map(x => `-${x.nombre.trim()}${x.motivo.trim() ? ` ${x.motivo.trim().toLowerCase()}` : ''}`), '',
        '*PRODUCCIÓN*', `Corte: ${valor(m.corte)}`, `Enchape: ${valor(m.enchape)}`, `Empaque: ${valor(m.empaque)}`, '',
        `*Total empacado: ${total ?? '-'} de ${meta ?? '-'}*`,
        `*Productividad: ${total == null || !meta ? '-' : `${Math.round((total / meta) * 1000) / 10}%`.replace('.', ',')}*`, '',
        '*PAROS REALES:*', ...paros(m.parosReales, 'Sin paros reales'), '',
        '*PAROS REFLEJADOS:*', ...paros(m.reflejados, 'Sin paros reflejados')
    ].join('\n');
}

// Guardado (tabla informe_turno_cefi, ver informe_turno_cefi.sql). Nunca se borra: un informe por día y turno que se actualiza.
export interface InformeCefiGuardado {
    id: number; fecha: string; turno: TurnoCefi; usuario_email: string | null;
    datos: { manual?: Partial<ManualCefi> } | null; texto: string | null; updated_at: string;
}

const mensajeTabla = (e: { message?: string }) =>
    /informe_turno_cefi/.test(e?.message || '') && /(does not exist|schema cache|not find|turno)/i.test(e?.message || '')
        ? 'Falta ejecutar informe_turno_cefi.sql en Supabase para poder guardar.'
        : e?.message || 'No se pudo guardar el informe';

export async function cargarInformesCefi(client: SupabaseClient): Promise<InformeCefiGuardado[]> {
    const { data, error } = await client.from('informe_turno_cefi').select('id, fecha, turno, usuario_email, datos, texto, updated_at')
        .eq('activo', true).order('fecha', { ascending: false }).order('turno', { ascending: true }).limit(90);
    if (error) throw new Error(mensajeTabla(error));
    return (data as InformeCefiGuardado[]) || [];
}

/** Los manuales de todos los turnos activos de un día (para consolidar la Productividad del día). */
export async function manualesCefiDeFecha(client: SupabaseClient, fecha: string): Promise<{ turno: TurnoCefi; manual: ManualCefi }[]> {
    const { data, error } = await client.from('informe_turno_cefi').select('turno, datos').eq('activo', true).eq('fecha', fecha);
    if (error) throw new Error(mensajeTabla(error));
    return (data as { turno: TurnoCefi; datos: { manual?: Partial<ManualCefi> } | null }[] || [])
        .map(r => ({ turno: r.turno, manual: { ...manualVacioCefi(), ...r.datos?.manual } }));
}

export async function guardarInformeCefi(client: SupabaseClient, info: { id?: number; fecha: string; turno: TurnoCefi; manual: ManualCefi; texto: string }): Promise<number> {
    const { data: u } = await client.auth.getUser();
    const fila = {
        fecha: info.fecha, turno: info.turno, usuario_uuid: u?.user?.id ?? null, usuario_email: u?.user?.email ?? null,
        datos: { manual: info.manual }, texto: info.texto, updated_at: new Date().toISOString()
    };
    const { data, error } = info.id
        ? await client.from('informe_turno_cefi').update(fila).eq('id', info.id).select('id').single()
        : await client.from('informe_turno_cefi').insert(fila).select('id').single();
    if (error) throw new Error(mensajeTabla(error));
    return (data as { id: number }).id;
}
