// Reorganizar la asignación de las órdenes preventivas de un rango de días (28/11/2026), p. ej. al confirmar la
// rotación de la próxima semana o al cambiar turnos a mitad de semana.
// - Solo cambia el TÉCNICO; la fecha (ideal del PMP) no se mueve.
// - Solo toca órdenes PREV Pendientes (sin empezar) que NO estén fijadas a mano (asignacion_manual).
// - Nunca toca hoy ni días pasados.
// - Mismas reglas de asignación que el generador (asignacionTecnicos.ts) con la distribución de cada día y el margen
//   de sobrecarga de Configuración → Parámetros del Sistema.
// - RELLENAR HUECOS (28/11/2026): después de reasignar, las preventivas ATRASADAS (Pendientes, no fijadas) se programan
//   en los días del rango donde un técnico compatible todavía tenga capacidad (con el margen), para que nadie quede
//   con días vacíos. No se toman: planes de menos de 7 días (diarias: sus copias viejas ya no sirven) ni planes que ya
//   tienen una orden abierta en el rango (sería hacer dos veces el mismo mantenimiento); de cada plan solo la más
//   reciente. Mover la fecha no cambia el calendario del PMP (se conserva la fecha ideal).

import type { SupabaseClient } from '@supabase/supabase-js';
import { elegirTecnico, sumarCarga, ordenPrioridad, type CargaPorTecnico, type TecnicoAsignable } from '@/lib/mantenimiento/asignacionTecnicos';
import { cargarDatosSemanas, distribucionDia, domingoIso, sumarDiasIso } from '@/lib/mantenimiento/distribucionSemana';
import { fechaColombia, plantasDeTexto, tecnicosDelDia, leerMargenSobrecarga } from '@/lib/mantenimiento/generarPreventivos';
import type { NomenclaturaPlanta } from '@/lib/nomenclaturaPlantas';

export type CambioReorganizacion = {
  ordenId: number; codigo: string; titulo: string; fecha: string;
  antesId: number | null; antesNombre: string; despuesId: number | null; despuesNombre: string;
  /** solo en los rellenos: fecha en que estaba atrasada (y su fecha ideal, para no mover el calendario) */
  fechaAntes?: string; fechaIdeal?: string | null;
};
export type PreviaReorganizacion = {
  desde: string; hasta: string;
  /** órdenes que se revisaron (Pendientes, no fijadas) */
  revisadas: number;
  iguales: number;
  cambios: CambioReorganizacion[];
  /** de esos cambios, cuántas quedan sin técnico (Pendientes por Asignar) */
  aPendientes: number;
  /** órdenes fijadas a mano que no se tocan */
  fijadas: number;
  /** días sin turnos propios de su semana (se usaron los de la semana actual) */
  diasProvisionales: string[];
  /** preventivas atrasadas que se programan en los huecos del rango (nueva fecha y técnico) */
  rellenos: CambioReorganizacion[];
  /** margen de sobrecarga usado (%) */
  margen: number;
};

const normFecha = (v: unknown) => String(v || '').slice(0, 10);

export async function calcularReorganizacion(supabase: SupabaseClient, desde: string, hasta: string, rellenarHuecos = true): Promise<PreviaReorganizacion> {
  const hoy = fechaColombia();
  const inicio = desde <= hoy ? sumarDiasIso(hoy, 1) : desde;   // nunca hoy ni días pasados
  const margen = await leerMargenSobrecarga(supabase);
  const vacio: PreviaReorganizacion = { desde: inicio, hasta, revisadas: 0, iguales: 0, cambios: [], aPendientes: 0, fijadas: 0, diasProvisionales: [], rellenos: [], margen };
  if (inicio > hasta) return vacio;

  // Órdenes del rango
  type Orden = { id: number; codigo: string | null; titulo: string | null; id_tecnico: number | null; tecnico_nombre: string | null; estado: string | null;
    fecha_programada: string | null; duracion_estimada_min: number | null; turno: string | null; planta: string | null; origen: string | null;
    id_plan_preventivo: number | null; asignacion_manual?: boolean | null; fecha_ideal?: string | null };
  const cols = 'id, codigo, titulo, id_tecnico, tecnico_nombre, estado, fecha_programada, duracion_estimada_min, turno, planta, origen, id_plan_preventivo';
  let r: { data: unknown; error: { message: string } | null } = await supabase.from('mantenimiento_ordenes').select(cols + ', asignacion_manual').gte('fecha_programada', inicio).lte('fecha_programada', hasta).limit(5000);
  if (r.error && /asignacion_manual/i.test(r.error.message)) r = await supabase.from('mantenimiento_ordenes').select(cols).gte('fecha_programada', inicio).lte('fecha_programada', hasta).limit(5000);
  if (r.error) throw new Error(r.error.message);
  const ordenes = (r.data || []) as unknown as Orden[];

  const abierta = (o: Orden) => !['Completado', 'Resuelta', 'Cerrada', 'No ejecutada', 'Cancelada'].includes(String(o.estado || ''));
  const reorganizable = (o: Orden) => o.origen === 'PLAN_PREVENTIVO' && (o.estado || 'Pendiente') === 'Pendiente' && o.asignacion_manual !== true;
  const aMover = ordenes.filter(reorganizable);
  const fijadas = ordenes.filter(o => o.origen === 'PLAN_PREVENTIVO' && abierta(o) && o.asignacion_manual === true).length;

  // Atrasadas que podrían rellenar huecos: preventivas Pendientes de antes del rango, no fijadas
  let atrasadas: Orden[] = [];
  if (rellenarHuecos) {
    let ra: { data: unknown; error: { message: string } | null } = await supabase.from('mantenimiento_ordenes').select(cols + ', asignacion_manual, fecha_ideal')
      .eq('origen', 'PLAN_PREVENTIVO').eq('estado', 'Pendiente').lt('fecha_programada', inicio).limit(5000);
    if (ra.error) ra = await supabase.from('mantenimiento_ordenes').select(cols + ', asignacion_manual')
      .eq('origen', 'PLAN_PREVENTIVO').eq('estado', 'Pendiente').lt('fecha_programada', inicio).limit(5000);
    if (ra.error) ra = await supabase.from('mantenimiento_ordenes').select(cols)
      .eq('origen', 'PLAN_PREVENTIVO').eq('estado', 'Pendiente').lt('fecha_programada', inicio).limit(5000);
    const planesConOrdenEnRango = new Set(ordenes.filter(o => abierta(o) && o.id_plan_preventivo).map(o => o.id_plan_preventivo));
    // De cada plan, solo la atrasada más reciente (las anteriores son ciclos viejos)
    const masReciente = new Map<number, Orden>();
    ((ra.data || []) as Orden[]).forEach(o => {
      if (!o.id_plan_preventivo || o.asignacion_manual === true || planesConOrdenEnRango.has(o.id_plan_preventivo)) return;
      const prev = masReciente.get(o.id_plan_preventivo);
      if (!prev || normFecha(o.fecha_programada) > normFecha(prev.fecha_programada)) masReciente.set(o.id_plan_preventivo, o);
    });
    atrasadas = [...masReciente.values()];
  }

  // Técnicos y planes
  const { data: catPlantas } = await supabase.from('nomenclatura_plantas').select('*');
  const catalogo = (catPlantas || []) as NomenclaturaPlanta[];
  const { data: tecData } = await supabase.from('mantenimiento_tecnicos').select('*');
  const tecnicos: TecnicoAsignable[] = (tecData || []).map((t: any) => ({
    id: t.id, nombre: t.nombre || '', ejecutor: t.ejecutor,
    plantas: plantasDeTexto(t.especialidad || t.planta, catalogo),
    turno: t.activo === false ? 'INACTIVO' : (t.modalidad_operativa || t.turno || 'PR'),
    capacidadHoras: parseFloat(t.capacidad_horas) || null, activo: t.activo !== false,
    pctProduccion: t.pct_produccion != null ? Number(t.pct_produccion) : null,
  }));
  const idsPlan = [...new Set([...aMover, ...atrasadas].map(o => o.id_plan_preventivo).filter(Boolean))] as number[];
  const planes = new Map<number, any>();
  for (let i = 0; i < idsPlan.length; i += 200) {
    const { data } = await supabase.from('mantenimiento_planes_preventivos').select('id, ejecutor, frecuencia_dias, tipo_intervencion, turno_requerido').in('id', idsPlan.slice(i, i + 200));
    (data || []).forEach((p: any) => planes.set(p.id, p));
  }

  // Distribución de cada día
  const dias: string[] = [];
  for (let d = inicio; d <= hasta; d = sumarDiasIso(d, 1)) dias.push(d);
  const semanas = [...new Set(dias.flatMap(d => [domingoIso(d), sumarDiasIso(domingoIso(d), 7)]))];
  const datos = await cargarDatosSemanas(supabase, semanas, domingoIso(hoy));
  const diasProvisionales: string[] = [];
  const tecPorDia: Record<string, TecnicoAsignable[]> = {};
  dias.forEach(d => { const dist = distribucionDia(datos, d, tecnicos); if (dist.provisional) diasProvisionales.push(d); tecPorDia[d] = tecnicosDelDia(tecnicos, dist); });

  // Carga fija de cada día: todo lo abierto que no se va a reorganizar
  const carga: Record<string, CargaPorTecnico> = Object.fromEntries(dias.map(d => [d, {}]));
  const idsAMover = new Set(aMover.map(o => o.id));
  ordenes.forEach(o => {
    const d = normFecha(o.fecha_programada);
    if (!carga[d] || !o.id_tecnico || !abierta(o) || idsAMover.has(o.id)) return;
    sumarCarga(carga[d], o.id_tecnico, (Number(o.duracion_estimada_min) || 60) / 60, o.turno);
  });

  // Reasignar en el mismo orden de prioridad del generador (menor frecuencia primero)
  const enOrden = [...aMover].sort((a, b) => normFecha(a.fecha_programada).localeCompare(normFecha(b.fecha_programada))
    || ordenPrioridad(planes.get(a.id_plan_preventivo || 0)?.frecuencia_dias, planes.get(b.id_plan_preventivo || 0)?.frecuencia_dias) || a.id - b.id);
  const cambios: CambioReorganizacion[] = [];
  let iguales = 0;
  for (const o of enOrden) {
    const d = normFecha(o.fecha_programada);
    const p = planes.get(o.id_plan_preventivo || 0) || {};
    const horas = (Number(o.duracion_estimada_min) || 60) / 60;
    const turnoPlan = p.tipo_intervencion || p.turno_requerido || o.turno;
    const lista = tecPorDia[d] || tecnicos;
    const asig = elegirTecnico({ ejecutor: p.ejecutor, plantas: plantasDeTexto(o.planta || 'MS', catalogo), turno: turnoPlan, horas, preferido: o.id_tecnico }, lista, carga[d], margen);
    const tec = asig.id ? lista.find(t => t.id === asig.id) : null;
    if (tec) sumarCarga(carga[d], tec.id, horas, turnoPlan);
    const despuesId = tec ? tec.id : null;
    if ((o.id_tecnico || null) === despuesId) { iguales++; continue; }
    cambios.push({
      ordenId: o.id, codigo: o.codigo || `#${o.id}`, titulo: o.titulo || '', fecha: d,
      antesId: o.id_tecnico || null, antesNombre: o.id_tecnico ? (o.tecnico_nombre || `#${o.id_tecnico}`) : 'Sin asignar',
      despuesId, despuesNombre: tec ? tec.nombre : 'Sin asignar',
    });
  }
  // Rellenar huecos con atrasadas: la primera fecha del rango donde un técnico compatible tenga capacidad
  const rellenos: CambioReorganizacion[] = [];
  const candidatas = atrasadas
    .filter(o => Number(planes.get(o.id_plan_preventivo || 0)?.frecuencia_dias || 0) >= 7)
    .sort((a, b) => ordenPrioridad(planes.get(a.id_plan_preventivo || 0)?.frecuencia_dias, planes.get(b.id_plan_preventivo || 0)?.frecuencia_dias)
      || normFecha(a.fecha_programada).localeCompare(normFecha(b.fecha_programada)) || a.id - b.id);
  for (const o of candidatas) {
    const p = planes.get(o.id_plan_preventivo || 0) || {};
    const horas = (Number(o.duracion_estimada_min) || 60) / 60;
    const turnoPlan = p.tipo_intervencion || p.turno_requerido || o.turno;
    for (const d of dias) {
      const lista = tecPorDia[d] || tecnicos;
      const asig = elegirTecnico({ ejecutor: p.ejecutor, plantas: plantasDeTexto(o.planta || 'MS', catalogo), turno: turnoPlan, horas, preferido: o.id_tecnico }, lista, carga[d], margen);
      if (!asig.id || asig.motivo !== 'disponible') continue;
      const tec = lista.find(t => t.id === asig.id)!;
      sumarCarga(carga[d], tec.id, horas, turnoPlan);
      rellenos.push({
        ordenId: o.id, codigo: o.codigo || `#${o.id}`, titulo: o.titulo || '', fecha: d,
        antesId: o.id_tecnico || null, antesNombre: o.id_tecnico ? (o.tecnico_nombre || `#${o.id_tecnico}`) : 'Sin asignar',
        despuesId: tec.id, despuesNombre: tec.nombre,
        fechaAntes: normFecha(o.fecha_programada), fechaIdeal: o.fecha_ideal ? normFecha(o.fecha_ideal) : normFecha(o.fecha_programada),
      });
      break;
    }
  }

  return {
    desde: inicio, hasta, revisadas: aMover.length, iguales, cambios,
    aPendientes: cambios.filter(c => c.despuesId == null).length, fijadas, diasProvisionales, rellenos, margen,
  };
}

/** Aplica los cambios calculados: reasignaciones (solo técnico) y rellenos (técnico + fecha, conservando la fecha ideal) */
export async function aplicarReorganizacion(supabase: SupabaseClient, cambios: CambioReorganizacion[]): Promise<{ ok: number; fallas: string[] }> {
  let ok = 0; const fallas: string[] = [];
  for (let i = 0; i < cambios.length; i += 20) {
    const res = await Promise.all(cambios.slice(i, i + 20).map(async c => {
      const base: Record<string, unknown> = { id_tecnico: c.despuesId, tecnico_nombre: c.despuesId ? c.despuesNombre : 'Sin asignar' };
      if (c.fechaAntes) {
        let { error } = await supabase.from('mantenimiento_ordenes').update({ ...base, fecha_programada: c.fecha, fecha_ideal: c.fechaIdeal || c.fechaAntes }).eq('id', c.ordenId);
        if (error && /fecha_ideal/i.test(error.message)) ({ error } = await supabase.from('mantenimiento_ordenes').update({ ...base, fecha_programada: c.fecha }).eq('id', c.ordenId));
        return { c, error };
      }
      const { error } = await supabase.from('mantenimiento_ordenes').update(base).eq('id', c.ordenId);
      return { c, error };
    }));
    res.forEach(({ c, error }) => { if (error) fallas.push(`${c.codigo}: ${error.message}`); else ok++; });
  }
  return { ok, fallas };
}
