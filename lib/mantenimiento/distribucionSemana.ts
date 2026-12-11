// Distribución de los técnicos por DÍA (28/11/2026): con los turnos de la semana (mant_turnos_semana) y el horario de
// las plantas (mant_horario_plantas) se calcula, para cualquier fecha, la modalidad de cada técnico (PR, NP, NPPR o
// INACTIVO si descansa / vacaciones) y el % de su turno en producción. La usan la pantalla de Turnos, el generador de
// preventivos (ventana de varios días) y la reorganización de la semana.
//
// Reglas (iguales a las de la pantalla de Turnos):
// - El horario de una planta para un día: lo guardado en esa semana; si no hay, el de la semana actual (copia); si
//   tampoco, el horario por defecto de la planta.
// - Los turnos de una semana sin turnos puestos se toman de la semana actual (asignación PROVISIONAL hasta que se
//   arme y confirme esa semana).
// - Los técnicos quitados de la tabla de turnos (oculto) conservan su modalidad fija.

import type { SupabaseClient } from '@supabase/supabase-js';
import { modalidadDeHoy, type HorarioDia, type Modalidad } from '@/lib/mantenimiento/turnosModalidad';

/** Plantas de producción que salen siempre en el horario de plantas */
export const PLANTAS_PROD = ['MS', 'FV', 'MBL', 'CEFI', 'RTM'];

const NO: HorarioDia = 'NO';
const h = (i: string, f: string): HorarioDia => ({ i, f });
const L_V_S = (lv: HorarioDia, sab: HorarioDia): HorarioDia[] => [NO, lv, lv, lv, lv, lv, sab];
/** Horario por defecto de cada planta (domingo a sábado) cuando la semana no tiene uno guardado */
export const DEFECTO_PLANTA: Record<string, HorarioDia[]> = {
  MS: L_V_S(h('06:00', '17:30'), h('06:00', '13:20')),
  FV: L_V_S(h('06:00', '17:30'), h('06:00', '13:20')),
  RTM: L_V_S(h('06:00', '17:30'), h('06:00', '13:20')),
  MBL: L_V_S(h('06:00', '20:40'), h('06:00', '20:40')),
  CEFI: L_V_S(h('06:00', '20:40'), h('06:00', '20:40')),
};

/** Horario de cada turno de mantenimiento (respaldo: el catálogo editable está en mant_turnos_catalogo) */
export const HORARIO_TURNO: Record<string, string> = {
  T1: '05:30 – 12:50', T2: '07:30 – 14:50', T3: '14:50 – 22:10', T4: '22:10 – 05:30', T5: '13:20 – 20:40',
  T6: '06:30 – 15:50', T7: '12:50 – 20:10', T8: '06:00 – 13:20', T9: '20:40 – 04:00',
};

const DIA_MS = 86400000;
/** 'YYYY-MM-DD' + n días */
export const sumarDiasIso = (fecha: string, n: number) => new Date(new Date(fecha + 'T12:00:00Z').getTime() + n * DIA_MS).toISOString().slice(0, 10);
/** Domingo (YYYY-MM-DD) de la semana de una fecha: la semana de turnos va de domingo a sábado */
export const domingoIso = (fecha: string) => sumarDiasIso(fecha, -new Date(fecha + 'T12:00:00Z').getUTCDay());
/** Día de la semana (0 = domingo) */
export const diaSemana = (fecha: string) => new Date(fecha + 'T12:00:00Z').getUTCDay();

export type FilaTurnos = { tecnico_id: number; dias: (string | null)[] };
export type DatosSemanas = {
  turnos: Record<string, FilaTurnos[]>;
  horario: Record<string, Record<string, HorarioDia[]>>;
  ocultos: Set<number>;
  /** horario de cada turno ('05:30 – 12:50') leído de mant_turnos_catalogo; sin tabla → HORARIO_TURNO */
  horarioTurno: Record<string, string>;
  /** domingo de la semana en curso (de donde se copia lo que falte) */
  semanaActual: string;
};

/** Lee turnos, horario de plantas y técnicos quitados para las semanas indicadas (domingos). Sin tablas → vacío. */
export async function cargarDatosSemanas(supabase: SupabaseClient, semanas: string[], semanaActual: string): Promise<DatosSemanas> {
  const todas = [...new Set([...semanas, semanaActual])];
  const datos: DatosSemanas = { turnos: {}, horario: {}, ocultos: new Set(), horarioTurno: { ...HORARIO_TURNO }, semanaActual };
  const t = await supabase.from('mant_turnos_semana').select('semana, tecnico_id, dias').in('semana', todas);
  if (!t.error) (t.data || []).forEach((r: any) => { (datos.turnos[r.semana] = datos.turnos[r.semana] || []).push({ tecnico_id: r.tecnico_id, dias: r.dias || [] }); });
  const hp = await supabase.from('mant_horario_plantas').select('semana, planta, dias').in('semana', todas);
  if (!hp.error) (hp.data || []).forEach((r: any) => { (datos.horario[r.semana] = datos.horario[r.semana] || {})[r.planta] = r.dias || []; });
  const o = await supabase.from('mant_turnos_orden').select('tecnico_id, oculto');
  if (!o.error) (o.data || []).forEach((r: any) => { if (r.oculto) datos.ocultos.add(r.tecnico_id); });
  const cat = await supabase.from('mant_turnos_catalogo').select('codigo, inicio, fin');
  if (!cat.error && cat.data?.length) datos.horarioTurno = Object.fromEntries(cat.data.map((r: any) => [r.codigo, `${r.inicio} – ${r.fin}`]));
  return datos;
}

const tieneTurnos = (filas?: FilaTurnos[]) => !!filas && filas.some(f => (f.dias || []).some(Boolean));

/** Horario de una planta en los 7 días de una semana (guardado → copia de la semana actual → por defecto) */
function diasPlanta(datos: DatosSemanas, semana: string, planta: string): HorarioDia[] {
  return Array.from({ length: 7 }, (_, i) =>
    datos.horario[semana]?.[planta]?.[i] ?? datos.horario[datos.semanaActual]?.[planta]?.[i] ?? DEFECTO_PLANTA[planta]?.[i] ?? null) as HorarioDia[];
}

export type DistribucionDia = {
  /** false: ninguna planta trabaja ese día (no se cambia la modalidad fija) */
  listo: boolean;
  /** true: la semana no tiene turnos propios y se usaron los de la semana actual */
  provisional: boolean;
  res: Record<number, { modalidad: Modalidad; pct: number | null }>;
  /** Día sin horario de ninguna planta (domingo): solo trabajan los técnicos con turno anotado ese día (12/12/2026) */
  conTurno?: number[];
};

/**
 * Modalidad y % en producción de cada técnico en una fecha.
 * @param tecnicos id y plantas que atiende (códigos); sin plantas con horario → se miran todas
 */
export function distribucionDia(datos: DatosSemanas, fecha: string, tecnicos: { id: number; plantas: string[] }[]): DistribucionDia {
  const semana = domingoIso(fecha);
  const idx = diaSemana(fecha);
  const semanaSig = sumarDiasIso(semana, 7);
  const plantas = [...new Set([...PLANTAS_PROD, ...Object.keys(datos.horario[semana] || {}), ...Object.keys(datos.horario[datos.semanaActual] || {})])];
  const hp = plantas.map(p => diasPlanta(datos, semana, p));
  const res: DistribucionDia['res'] = {};
  const propias = tieneTurnos(datos.turnos[semana]);
  const filas = propias ? datos.turnos[semana] : (datos.turnos[datos.semanaActual] || []);
  if (!hp.some(d => d[idx] != null)) {
    // Ninguna planta trabaja (domingo): no se calcula modalidad, pero solo cuentan quienes tienen turno ese día
    const conTurno = filas.filter(f => !datos.ocultos.has(f.tecnico_id) && !!f.dias?.[idx]).map(f => f.tecnico_id);
    return { listo: false, provisional: !propias, res, conTurno };
  }
  const sig = plantas.map(p => diasPlanta(datos, semanaSig, p));
  filas.forEach(f => {
    if (datos.ocultos.has(f.tecnico_id)) return;
    const cod = f.dias?.[idx];
    const suyas = (tecnicos.find(t => t.id === f.tecnico_id)?.plantas || []).map(s => s.toUpperCase());
    const k = plantas.map((p, j) => (suyas.includes(p.toUpperCase()) ? j : -1)).filter(j => j >= 0);
    const usar = k.length ? k : plantas.map((_, j) => j);
    const r = modalidadDeHoy(cod, cod ? (datos.horarioTurno?.[cod] ?? HORARIO_TURNO[cod]) : undefined, usar.map(j => hp[j]), idx, usar.map(j => sig[j]));
    if (r) res[f.tecnico_id] = r;
  });
  return { listo: true, provisional: !propias, res };
}
