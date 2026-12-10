// Resumen diario de la ejecución de mantenimiento (02/12/2026).
// Barrido de las 6:00 a. m. (hora Colombia): toma el día anterior y deja una "foto" de cómo quedó: qué estaba
// programado, quién cerró y quién no, qué no se cumplió y las novedades. La foto se guarda en mant_resumen_diario
// (una fila por día) para que no cambie si después se reprograman o se cierran órdenes.
//
// Día operativo: de las 6:00 a. m. del día a las 6:00 a. m. del día siguiente (así cuentan los turnos de noche).
// Las fechas de cierre de mantenimiento_ordenes se guardan en hora local sin zona (ver memoria del proyecto), por eso
// se comparan como texto local.

import type { SupabaseClient } from '@supabase/supabase-js';
import { domingoIso, diaSemana, sumarDiasIso } from '@/lib/mantenimiento/distribucionSemana';

export type TipoOrdenResumen = 'Preventivo' | 'Correctivo' | 'TPM';
export type OrdenResumen = {
  codigo: string; tipo: TipoOrdenResumen; titulo: string; maquina: string; planta: string; tecnico: string;
  estado: string; prioridad?: string | null; programada: string | null; cierre?: string | null; motivo?: string | null;
  /** Comentario que dejó el técnico en la orden (ej. por qué no se pudo hacer) */
  comentario?: string | null;
  horasProg: number; horasEjec: number;
};
export type TecnicoResumen = {
  id: number | null; nombre: string; turno: string | null; descansa: boolean;
  programadas: number; cumplidas: number; noCumplidas: number; recuperadas: number; cierres: number;
  horasProg: number; horasEjec: number; pct: number | null; atrasadasAcum: number;
};
export type NovedadResumen = { nivel: 'alta' | 'media' | 'info'; texto: string; tecnico?: string; codigo?: string; comentario?: string };
export type ResumenDiario = {
  fecha: string; generado_at: string; ventana: { desde: string; hasta: string };
  totales: {
    programadas: number; cumplidas: number; noCumplidas: number; incompletas: number; recuperadas: number; cierres: number;
    horasProg: number; horasEjec: number; pct: number | null;
    atrasadasAcum: number; sinTecnico: number; correctivosNuevos: number;
  };
  tecnicos: TecnicoResumen[];
  noCumplidas: OrdenResumen[];
  cierres: OrdenResumen[];
  novedades: NovedadResumen[];
};

const CERRADAS = ['Completado', 'Resuelta', 'Cerrada', 'cerrada', 'Cancelada', 'No ejecutada'];
const norm = (s: unknown) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const sinAsignar = (n: unknown) => !n || ['sin asignar', 'por asignar', 'pendiente'].includes(norm(n));
const horas = (min: unknown) => Math.round(((Number(min) || 0) / 60) * 10) / 10;
const local = (v: unknown) => String(v || '').replace(' ', 'T').slice(0, 16); // 'YYYY-MM-DDTHH:mm' (hora local guardada)
const tipoDe = (codigo: string, tipoOrden?: string): TipoOrdenResumen =>
  /^PREV/i.test(codigo) || /PREVENT/i.test(tipoOrden || '') ? 'Preventivo' : /^(TPM|TFA)/i.test(codigo) ? 'TPM' : 'Correctivo';

/** Fecha de hoy en Colombia (YYYY-MM-DD) */
export const hoyColombia = (d: Date = new Date()) => new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 10);

async function todo<T>(q: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await q(i, i + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Calcula el resumen del día `fecha` (YYYY-MM-DD) con el estado actual de las órdenes. */
export async function calcularResumenDiario(supabase: SupabaseClient, fecha: string): Promise<ResumenDiario> {
  const sig = sumarDiasIso(fecha, 1);
  const desde = `${fecha}T06:00`, hasta = `${sig}T06:00`;
  const cols = 'id, codigo, tipo_orden, titulo, maquina, planta, id_tecnico, tecnico_nombre, estado, prioridad, fecha_programada, fecha_cierre, duracion_estimada_min, tiempo_ejecucion_min, duracion_real_min, motivo_incompleto, comentarios_ejecucion, created_at';

  const [tecnicos, programadas, cerradasDia, abiertas, nuevos, turnos] = await Promise.all([
    supabase.from('mantenimiento_tecnicos').select('id, nombre, activo').then(r => { if (r.error) throw new Error(r.error.message); return r.data || []; }),
    todo<any>((a, b) => supabase.from('mantenimiento_ordenes').select(cols).eq('fecha_programada', fecha).range(a, b)),
    todo<any>((a, b) => supabase.from('mantenimiento_ordenes').select(cols).gte('fecha_cierre', `${fecha}T06:00:00`).lt('fecha_cierre', `${sig}T06:00:00`).range(a, b)),
    todo<any>((a, b) => supabase.from('mantenimiento_ordenes').select('id, codigo, id_tecnico, tecnico_nombre, estado, fecha_programada, prioridad').lte('fecha_programada', fecha).not('estado', 'in', `(${CERRADAS.map(e => `"${e}"`).join(',')})`).range(a, b)),
    supabase.from('mantenimiento_ordenes').select('codigo').ilike('codigo', 'CORR-%').gte('created_at', `${fecha}T05:00:00Z`).lt('created_at', `${sig}T05:00:00Z`).then(r => r.data || []),
    supabase.from('mant_turnos_semana').select('tecnico_id, dias').eq('semana', domingoIso(fecha)).then(r => r.data || []),
  ]);

  const idx = diaSemana(fecha);
  const turnoDe = new Map<number, string | null>((turnos as any[]).map(t => [t.tecnico_id, (t.dias || [])[idx] || null]));
  const techs = (tecnicos as any[]).filter(t => t.activo !== false && t.id !== 9999);
  const porNombre = new Map(techs.map(t => [norm(t.nombre), t]));
  const tecnicoDe = (o: any): { id: number | null; nombre: string } => {
    const t = (o.id_tecnico && techs.find(x => x.id === o.id_tecnico)) || porNombre.get(norm(o.tecnico_nombre))
      || techs.find(x => norm(o.tecnico_nombre) && (norm(x.nombre).includes(norm(o.tecnico_nombre)) || norm(o.tecnico_nombre).includes(norm(x.nombre))));
    if (t) return { id: t.id, nombre: t.nombre };
    return { id: null, nombre: sinAsignar(o.tecnico_nombre) ? 'Sin técnico' : String(o.tecnico_nombre) };
  };
  const aOrden = (o: any): OrdenResumen => ({
    codigo: o.codigo || `#${o.id}`, tipo: tipoDe(o.codigo || '', o.tipo_orden), titulo: o.titulo || '', maquina: o.maquina || '', planta: o.planta || '',
    tecnico: tecnicoDe(o).nombre, estado: o.estado || '', prioridad: o.prioridad || null, programada: o.fecha_programada || null,
    cierre: o.fecha_cierre ? local(o.fecha_cierre) : null, motivo: o.motivo_incompleto || null, comentario: (o.comentarios_ejecucion || '').trim() || null,
    horasProg: horas(o.duracion_estimada_min), horasEjec: horas(o.tiempo_ejecucion_min ?? o.duracion_real_min),
  });
  // No ejecutada (cerrada sin hacer) cuenta como incumplida
  const cerradaATiempo = (o: any) => CERRADAS.includes(o.estado) && o.estado !== 'Cancelada' && o.estado !== 'No ejecutada' && (!o.fecha_cierre || local(o.fecha_cierre) < hasta);

  // Por técnico
  const filas = new Map<string, TecnicoResumen>();
  const fila = (t: { id: number | null; nombre: string }) => {
    const k = t.id != null ? `id${t.id}` : `n${norm(t.nombre)}`;
    if (!filas.has(k)) {
      const turno = t.id != null ? (turnoDe.get(t.id) ?? null) : null;
      filas.set(k, { id: t.id, nombre: t.nombre, turno, descansa: !!turno && /^(D|V|VAC|I|INC|L)$/i.test(turno), programadas: 0, cumplidas: 0, noCumplidas: 0, recuperadas: 0, cierres: 0, horasProg: 0, horasEjec: 0, pct: null, atrasadasAcum: 0 });
    }
    return filas.get(k)!;
  };
  techs.forEach(t => fila({ id: t.id, nombre: t.nombre }));

  const noCumplidas: OrdenResumen[] = [];
  let incompletas = 0;
  const progValidas = programadas.filter(o => o.estado !== 'Cancelada');
  progValidas.forEach(o => {
    const f = fila(tecnicoDe(o));
    f.programadas += 1; f.horasProg += horas(o.duracion_estimada_min);
    if (cerradaATiempo(o)) f.cumplidas += 1;
    else {
      f.noCumplidas += 1;
      if (o.estado === 'Incompleto') incompletas += 1;
      noCumplidas.push(aOrden(o));
    }
  });
  const cierres: OrdenResumen[] = [];
  let recuperadas = 0;
  cerradasDia.filter(o => CERRADAS.includes(o.estado) && o.estado !== 'Cancelada' && o.estado !== 'No ejecutada').forEach(o => {
    const f = fila(tecnicoDe(o));
    f.cierres += 1; f.horasEjec += horas(o.tiempo_ejecucion_min ?? o.duracion_real_min);
    if (o.fecha_programada && o.fecha_programada < fecha) { f.recuperadas += 1; recuperadas += 1; }
    cierres.push(aOrden(o));
  });
  // Atrasadas acumuladas al barrido (abiertas con fecha programada hasta el día del resumen)
  let sinTecnico = 0;
  abiertas.forEach(o => {
    const t = tecnicoDe(o);
    if (t.id == null && t.nombre === 'Sin técnico') { sinTecnico += 1; return; }
    fila(t).atrasadasAcum += 1;
  });

  const listaTec = [...filas.values()].map(f => ({ ...f, horasProg: Math.round(f.horasProg * 10) / 10, horasEjec: Math.round(f.horasEjec * 10) / 10, pct: f.programadas ? Math.round((f.cumplidas / f.programadas) * 1000) / 10 : null }))
    .sort((a, b) => (a.nombre === 'Sin técnico' ? 1 : 0) - (b.nombre === 'Sin técnico' ? 1 : 0) || a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));

  // Novedades
  const novedades: NovedadResumen[] = [];
  listaTec.forEach(f => {
    if (f.nombre === 'Sin técnico') {
      if (f.programadas) novedades.push({ nivel: 'media', texto: `${f.programadas} orden(es) programada(s) para el día sin técnico asignado.` });
      return;
    }
    if (f.descansa && f.programadas) novedades.push({ nivel: 'media', tecnico: f.nombre, texto: `${f.nombre} tenía ${f.programadas} orden(es) programada(s) pero su turno era descanso (${f.turno}).` });
    else if (f.programadas && f.cierres === 0) novedades.push({ nivel: 'alta', tecnico: f.nombre, texto: `${f.nombre} tenía ${f.programadas} orden(es) programada(s) y no cerró ninguna.` });
    else if (f.noCumplidas) novedades.push({ nivel: 'media', tecnico: f.nombre, texto: `${f.nombre} dejó ${f.noCumplidas} de ${f.programadas} orden(es) sin cerrar.` });
    if (!f.descansa && f.turno && !f.programadas && !f.cierres) novedades.push({ nivel: 'info', tecnico: f.nombre, texto: `${f.nombre} estaba de turno (${f.turno}) sin órdenes programadas ni cierres.` });
    if (f.atrasadasAcum >= 10) novedades.push({ nivel: 'media', tecnico: f.nombre, texto: `${f.nombre} acumula ${f.atrasadasAcum} órdenes atrasadas.` });
  });
  noCumplidas.filter(o => o.tipo !== 'Preventivo' && /alta|^a$/i.test(o.prioridad || '')).forEach(o =>
    novedades.push({ nivel: 'alta', tecnico: o.tecnico, texto: `${o.codigo} (prioridad alta) no se cerró: ${o.titulo}${o.maquina ? ` · ${o.maquina}` : ''}.` }));
  noCumplidas.filter(o => o.estado === 'Incompleto').forEach(o =>
    novedades.push({ nivel: 'info', tecnico: o.tecnico, texto: `${o.codigo} quedó incompleta${o.motivo ? `: ${o.motivo}` : ''}.` }));
  // Comentarios del técnico en lo que no se cerró (por qué no se hizo)
  noCumplidas.filter(o => o.comentario).forEach(o =>
    novedades.push({ nivel: 'info', tecnico: o.tecnico, codigo: o.codigo, comentario: o.comentario!, texto: `${o.tecnico} comentó en ${o.codigo} (${o.titulo}): ${o.comentario}` }));
  if (sinTecnico) novedades.push({ nivel: 'media', texto: `${sinTecnico} orden(es) vencida(s) o del día siguen sin técnico (Pendientes por Asignar).` });
  const orden = { alta: 0, media: 1, info: 2 };
  novedades.sort((a, b) => orden[a.nivel] - orden[b.nivel]);

  const prog = progValidas.length, cumpl = listaTec.reduce((s, f) => s + f.cumplidas, 0);
  return {
    fecha, generado_at: new Date().toISOString(), ventana: { desde, hasta },
    totales: {
      programadas: prog, cumplidas: cumpl, noCumplidas: noCumplidas.length, incompletas, recuperadas, cierres: cierres.length,
      horasProg: Math.round(listaTec.reduce((s, f) => s + f.horasProg, 0) * 10) / 10,
      horasEjec: Math.round(listaTec.reduce((s, f) => s + f.horasEjec, 0) * 10) / 10,
      pct: prog ? Math.round((cumpl / prog) * 1000) / 10 : null,
      atrasadasAcum: abiertas.length, sinTecnico, correctivosNuevos: (nuevos as any[]).length,
    },
    tecnicos: listaTec.filter(f => f.nombre !== 'Sin técnico' || f.programadas || f.cierres),
    noCumplidas: noCumplidas.sort((a, b) => a.tecnico.localeCompare(b.tecnico, 'es') || a.codigo.localeCompare(b.codigo)),
    cierres: cierres.sort((a, b) => String(a.cierre).localeCompare(String(b.cierre))),
    novedades,
  };
}

/** Calcula y guarda la foto del día (reemplaza la de esa fecha si ya existía). */
export async function guardarResumenDiario(supabase: SupabaseClient, fecha: string): Promise<ResumenDiario> {
  const r = await calcularResumenDiario(supabase, fecha);
  const { error } = await supabase.from('mant_resumen_diario').upsert({ fecha, generado_at: r.generado_at, datos: r }, { onConflict: 'fecha' });
  if (error) throw new Error(/mant_resumen_diario|relation|schema cache/i.test(error.message) ? 'Falta crear la tabla: ejecute mant_resumen_diario.sql en Supabase.' : error.message);
  return r;
}
