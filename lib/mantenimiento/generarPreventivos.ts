// Generación automática de órdenes de mantenimiento preventivo (PREV-n) desde los planes (PMP).
// Corre todos los días a las 5:00 a. m. (hora Colombia) desde /api/cron/generar-preventivos (vercel.json),
// NO al abrir el Gestor.
//
// VENTANA (28/11/2026): se generan todas las órdenes cuya fecha ideal cae entre HOY y los próximos N días
// (mantenimiento_parametros.ventana_dias; 7 por defecto). La primera corrida llena la ventana; las siguientes solo
// agregan el día nuevo (no se duplica: se sigue desde la última fecha programada de cada plan).
// Fecha de cierre prevista = fecha ideal del PMP. Lo vencido antes de hoy no se repone (arranca hoy).
//
// Cuándo vence un plan (CALENDARIO FIJO, opción B 28/11/2026):
//   - Si ya tuvo órdenes generadas: última fecha programada + frecuencia. Las órdenes FORZADAS / adelantadas
//     ("Forzar Mantenimiento", adelantada = true) no mueven el calendario: no cuentan como última fecha.
//   - Si nunca tuvo: hoy + (frecuencia − contador ref_frecuencia); el contador avanza con los días calendario.
// Las órdenes abiertas se acumulan: aunque la anterior siga pendiente, la nueva se genera en su fecha.
//
// Técnico: reglas únicas de lib/mantenimiento/asignacionTecnicos.ts, con la distribución de CADA DÍA (turnos de esa
// semana + horario de plantas, lib/mantenimiento/distribucionSemana.ts): quien descansa ese día no recibe órdenes.
// Los días de una semana aún sin turnos usan los de la semana actual (provisional); al confirmar esa semana en
// Configuración → Turnos se reorganizan (lib/mantenimiento/reorganizarSemana.ts).

import type { SupabaseClient } from '@supabase/supabase-js';
import { obtenerCodigoPlanta, type NomenclaturaPlanta } from '@/lib/nomenclaturaPlantas';
import { elegirTecnico, sumarCarga, ordenPrioridad, MARGEN_SOBRECARGA_PCT, type TecnicoAsignable, type CargaPorTecnico } from '@/lib/mantenimiento/asignacionTecnicos';
import { cargarDatosSemanas, distribucionDia, domingoIso, sumarDiasIso } from '@/lib/mantenimiento/distribucionSemana';

/** Días hacia adelante que se programan (mantenimiento_parametros.ventana_dias; 7 si no existe) */
export const VENTANA_DIAS_DEFECTO = 7;
export async function leerVentanaDias(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.from('mantenimiento_parametros').select('valor').eq('clave', 'ventana_dias').maybeSingle();
  const v = Number((data as any)?.valor);
  return !error && v >= 1 && v <= 30 ? Math.round(v) : VENTANA_DIAS_DEFECTO;
}

/** Margen de sobrecarga (%) de Configuración → Parámetros del Sistema (mantenimiento_configuracion); 10 si no hay */
export async function leerMargenSobrecarga(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.from('mantenimiento_configuracion').select('margen_sobrecarga_pct').eq('id', 1).maybeSingle();
  const v = Number((data as any)?.margen_sobrecarga_pct);
  return !error && v >= 0 && v <= 100 ? v : MARGEN_SOBRECARGA_PCT;
}

/** Técnicos de un día: la modalidad y el % en producción salen de los turnos de ese día (descanso → INACTIVO) */
export function tecnicosDelDia(tecnicos: TecnicoAsignable[], dist: ReturnType<typeof distribucionDia>): TecnicoAsignable[] {
  if (!dist.listo) {
    // Día sin horario de plantas (domingo): quien no tiene turno anotado ese día no recibe órdenes (12/12/2026)
    if (!dist.conTurno) return tecnicos;
    const trabajan = new Set(dist.conTurno);
    return tecnicos.map(t => trabajan.has(t.id) ? t : { ...t, turno: 'INACTIVO', activo: false });
  }
  return tecnicos.map(t => {
    const r = dist.res[t.id];
    if (!r) return t;
    // Manda el turno de ESE día (en la tabla del técnico queda "inactivo" si hoy descansa, pero mañana puede trabajar)
    return { ...t, turno: r.modalidad, activo: r.modalidad !== 'INACTIVO', pctProduccion: r.modalidad === 'INACTIVO' ? t.pctProduccion : r.pct };
  });
}

const DIA_MS = 86400000;

/** Fecha YYYY-MM-DD en Colombia */
export function fechaColombia(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function sumarDias(fecha: string, dias: number): string {
  return new Date(new Date(fecha + 'T00:00:00Z').getTime() + dias * DIA_MS).toISOString().slice(0, 10);
}
function diasEntre(desde: string, hasta: string): number {
  return Math.round((new Date(hasta + 'T00:00:00Z').getTime() - new Date(desde + 'T00:00:00Z').getTime()) / DIA_MS);
}

// Supabase limita cada consulta a 1000 filas: paginar para traer todo
async function traerTodo<T>(consulta: () => any, tam = 1000): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += tam) {
    const { data, error } = await consulta().range(desde, desde + tam - 1);
    if (error) throw error;
    filas.push(...(data || []));
    if (!data || data.length < tam) break;
  }
  return filas;
}

/** "MS, CEFI" → ['MS','CEFI'] (códigos oficiales) */
export function plantasDeTexto(v: unknown, catalogo?: NomenclaturaPlanta[]): string[] {
  const partes = String(v ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return [...new Set(partes.map(p => (obtenerCodigoPlanta(p, catalogo && catalogo.length ? catalogo : undefined) || p).toUpperCase()))];
}

export type ResultadoGeneracion = {
  success: boolean;
  fechaGeneracion: string;
  fechaProgramada: string;
  ordenesGeneradas: number;
  asignadasSinHorario: number;
  sinAsignar: number;
  planesActualizadosContador: number;
  /** Órdenes sin técnico (Pendientes por Asignar) repartidas en esta corrida */
  reasignadasDelPool?: number;
  rangoCodigos: string;
  error?: string;
};

/** soloRepartir: no genera órdenes nuevas ni toca contadores; solo reparte las de Pendientes por Asignar (botón "Repartir pendientes") */
export async function generarPreventivos(supabase: SupabaseClient, ahora: Date = new Date(), opciones: { soloRepartir?: boolean } = {}): Promise<ResultadoGeneracion> {
  const hoy = fechaColombia(ahora);
  const ventana = await leerVentanaDias(supabase);
  const margen = await leerMargenSobrecarga(supabase);
  const fin = sumarDias(hoy, ventana);

  // 1. Última fecha programada por plan (solo órdenes generadas por el plan; las forzadas no cuentan: calendario fijo)
  // La fecha que cuenta es la FECHA IDEAL (fecha_ideal): si la orden se movió de día a mano o al rellenar huecos, el
  // calendario del plan no cambia. Órdenes viejas sin fecha_ideal: su fecha programada.
  type Generada = { id_plan_preventivo: number | null; fecha_programada: string | null; fecha_ideal?: string | null; created_at: string; adelantada?: boolean | null };
  let generadas: Generada[];
  try {
    generadas = await traerTodo<Generada>(
      () => supabase.from('mantenimiento_ordenes').select('id_plan_preventivo, fecha_programada, fecha_ideal, created_at, adelantada')
        .eq('origen', 'PLAN_PREVENTIVO').order('id', { ascending: true })
    );
  } catch {
    try {
      generadas = await traerTodo<Generada>(
        () => supabase.from('mantenimiento_ordenes').select('id_plan_preventivo, fecha_programada, created_at, adelantada')
          .eq('origen', 'PLAN_PREVENTIVO').order('id', { ascending: true })
      );
    } catch {
    generadas = await traerTodo<Generada>(
      () => supabase.from('mantenimiento_ordenes').select('id_plan_preventivo, fecha_programada, created_at')
        .eq('origen', 'PLAN_PREVENTIVO').order('id', { ascending: true })
    );
    }
  }
  const ultimaProgramada = new Map<number, string>();
  generadas.forEach(o => {
    if (!o.id_plan_preventivo || o.adelantada === true) return;
    const base = o.fecha_ideal || o.fecha_programada;
    const d = base ? String(base).slice(0, 10) : fechaColombia(new Date(o.created_at));
    const prev = ultimaProgramada.get(o.id_plan_preventivo);
    if (!prev || d > prev) ultimaProgramada.set(o.id_plan_preventivo, d);
  });

  // 2. Planes activos
  const { data: planes, error: errPlanes } = await supabase.from('mantenimiento_planes_preventivos')
    .select('*').eq('activo', true).order('id', { ascending: true });
  if (errPlanes || !planes) throw new Error(errPlanes?.message || 'No se pudieron leer los planes preventivos');

  // Catálogo de plantas de Configuración (la lista fija del código no tiene todas: p. ej. "Obras Civiles" → OC)
  const { data: catPlantas } = await supabase.from('nomenclatura_plantas').select('*');
  const catalogo = (catPlantas || []) as NomenclaturaPlanta[];

  // 3. Técnicos (reglas de asignación)
  const { data: tecData } = await supabase.from('mantenimiento_tecnicos').select('*');
  const tecnicos: TecnicoAsignable[] = (tecData || []).map((t: any) => ({
    id: t.id, nombre: t.nombre || '', ejecutor: t.ejecutor,
    plantas: plantasDeTexto(t.especialidad || t.planta, catalogo),
    turno: t.activo === false ? 'INACTIVO' : (t.modalidad_operativa || t.turno || 'PR'),
    capacidadHoras: parseFloat(t.capacidad_horas) || null, activo: t.activo !== false,
    pctProduccion: t.pct_produccion != null ? Number(t.pct_produccion) : null,
  }));

  // 4. Carga de cada técnico por día de la ventana (órdenes abiertas de ese día)
  const diasVentana = Array.from({ length: ventana + 1 }, (_, i) => sumarDias(hoy, i));
  const delDia = await traerTodo<{ id_tecnico: number | null; duracion_estimada_min: number | null; estado: string | null; fecha_programada: string | null; turno: string | null }>(
    () => supabase.from('mantenimiento_ordenes').select('id_tecnico, duracion_estimada_min, estado, fecha_programada, turno')
      .gte('fecha_programada', hoy).lte('fecha_programada', fin + 'T23:59:59').order('id', { ascending: true })
  );
  const cargaPorDia: Record<string, CargaPorTecnico> = Object.fromEntries(diasVentana.map(d => [d, {}]));
  delDia.forEach(o => {
    const dia = String(o.fecha_programada || '').slice(0, 10);
    if (!o.id_tecnico || o.estado === 'Completado' || o.estado === 'No ejecutada' || o.estado === 'Cancelada' || !cargaPorDia[dia]) return;
    sumarCarga(cargaPorDia[dia], o.id_tecnico, (Number(o.duracion_estimada_min) || 60) / 60, o.turno);
  });

  // 4b. Técnicos de cada día según los turnos de su semana (descanso → no recibe órdenes ese día)
  const semanaActual = domingoIso(hoy);
  const semanasVentana = [...new Set(diasVentana.flatMap(d => [domingoIso(d), sumarDiasIso(domingoIso(d), 7)]))];
  const datosSemanas = await cargarDatosSemanas(supabase, semanasVentana, semanaActual);
  const tecnicosPorDia: Record<string, TecnicoAsignable[]> = Object.fromEntries(
    diasVentana.map(d => [d, tecnicosDelDia(tecnicos, distribucionDia(datosSemanas, d, tecnicos))])
  );

  // 5. Planta de la orden = la de la MÁQUINA en el catálogo (no la escrita en el plan)
  let maquinas: { id: number; codigo_equipo: string | null; nombre_equipo: string | null; planta: string | null }[] = [];
  try {
    maquinas = await traerTodo(() => supabase.from('mantenimiento_maquinas_equipos').select('id, codigo_equipo, nombre_equipo, planta').order('id', { ascending: true }));
  } catch (e) {
    console.error('No se pudo leer mantenimiento_maquinas_equipos; se usa la planta del plan:', e);
  }
  const n = (s: any) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const porId = new Map(maquinas.map(m => [m.id, m]));
  const porNombre = new Map(maquinas.filter(m => m.nombre_equipo).map(m => [n(m.nombre_equipo), m]));
  const porCodigo = new Map(maquinas.filter(m => m.codigo_equipo && String(m.codigo_equipo).trim().length >= 3).map(m => [String(m.codigo_equipo).trim().toUpperCase(), m]));
  const plantaDeMaquina = (p: any): string | null => {
    const nombre = String(p.maquina || '');
    if (nombre.includes('|')) return null;   // plan de varios equipos: se deja la del plan
    const m = (p.id_maquina && porId.get(Number(p.id_maquina)))
      || (p.codigo_maquina && porCodigo.get(String(p.codigo_maquina).trim().toUpperCase()))
      || porNombre.get(n(nombre));
    const pl = m?.planta ? String(m.planta).trim() : '';
    return pl && pl.length <= 8 ? pl : null;
  };

  // 6. Consecutivo PREV-
  const codigos = await traerTodo<{ codigo: string | null }>(
    () => supabase.from('mantenimiento_ordenes').select('codigo').filter('codigo', 'ilike', 'PREV-%').order('id', { ascending: true })
  );
  let maxNum = 0;
  codigos.forEach(r => {
    const m = (r.codigo || '').trim().match(/^PREV-(\d+)$/i);
    if (m) { const v = parseInt(m[1], 10); if (v < 100000 && v > maxNum) maxNum = v; }
  });
  let siguiente = maxNum + 1;

  // 7. Planes que vencen dentro de la ventana (hoy … hoy + ventana)
  const nuevas: any[] = [];
  const contadores: { id: number; ref_frecuencia: number }[] = [];
  let asignadasSinHorario = 0;
  let sinAsignar = 0;

  // Prioridad: primero los planes de menor frecuencia (diarios, cada 2, cada 3 días…), así toman la capacidad de los
  // técnicos antes que los semanales y mensuales
  const enPrioridad = [...planes].sort((a, b) => ordenPrioridad(a.frecuencia_dias, b.frecuencia_dias) || a.id - b.id);

  // 6b. ESCALONADO (intercalar) por planta + frecuencia (18/12/2026): varios planes del mismo grupo (p. ej. los 17 de
  // MBL cada 7 días) venían todos con el contador en 0 y vencían el MISMO día, apilando 30–40 h sobre pocos técnicos.
  // Aquí se reparte la PRIMERA ocurrencia de cada plan a lo largo de su ciclo, eligiendo el día MENOS cargado en horas
  // del grupo y saltando domingos. Como cada plan luego se repite desde su propia fecha (vence = última + frecuencia),
  // el calendario queda escalonado de forma permanente: no hay que volver a tocarlo. La diaria (freq 1) no se escalona
  // (ocurre todos los días igual) y un grupo de un solo plan tampoco (no hay nada que repartir).
  const esDomingo = (f: string) => new Date(f + 'T12:00:00Z').getUTCDay() === 0;
  const faseInicio = new Map<number, string>();
  if (!opciones.soloRepartir) {
    type Prep = { id: number; freq: number; inicio: string; horas: number };
    const grupos = new Map<string, Prep[]>();
    for (const p of enPrioridad) {
      const freq = Math.max(1, Number(p.frecuencia_dias) || 1);
      if (freq < 2) continue; // la diaria no se escalona
      const ultima = ultimaProgramada.get(p.id) || null;
      let vence: string;
      if (ultima) vence = sumarDias(ultima, freq);
      else {
        const base = p.updated_at || p.created_at ? fechaColombia(new Date(p.updated_at || p.created_at)) : hoy;
        const refSin = Math.min(freq, Math.min(freq, Math.max(0, Number(p.ref_frecuencia || 0))) + Math.max(0, diasEntre(base, hoy)));
        vence = sumarDias(hoy, freq - refSin);
      }
      const inicio = vence < hoy ? hoy : vence;
      if (inicio > fin) continue; // no entra en la ventana: no hace falta escalonarlo ahora
      const pPlanta = (plantaDeMaquina(p) || p.planta || 'MS').trim();
      const horas = (Number(p.duracion_minutos) || 60) / 60;
      const key = `${pPlanta}|${freq}`;
      let arr = grupos.get(key); if (!arr) { arr = []; grupos.set(key, arr); }
      arr.push({ id: p.id, freq, inicio, horas });
    }
    for (const [, lista] of grupos) {
      if (lista.length < 2) continue; // un solo plan: nada que repartir
      const carga = new Map<string, number>(); // horas ya colocadas por fecha dentro del grupo
      // Los de más horas primero (mejor acomodo); cada uno elige su día menos cargado dentro de su propio ciclo
      for (const q of [...lista].sort((a, b) => b.horas - a.horas || a.id - b.id)) {
        const tope = sumarDias(q.inicio, q.freq - 1);
        const maxDia = tope < fin ? tope : fin; // no pasar de la ventana (no saltarse el ciclo)
        let mejor = q.inicio, mejorCarga = Infinity;
        for (let f = q.inicio; f <= maxDia; f = sumarDias(f, 1)) {
          if (esDomingo(f)) continue;
          const c = carga.get(f) || 0;
          if (c < mejorCarga) { mejorCarga = c; mejor = f; }
        }
        carga.set(mejor, (carga.get(mejor) || 0) + q.horas);
        faseInicio.set(q.id, mejor);
      }
    }
  }

  for (const p of (opciones.soloRepartir ? [] : enPrioridad)) {
    const freq = Math.max(1, Number(p.frecuencia_dias) || 1);
    const refActual = Math.min(freq, Math.max(0, Number(p.ref_frecuencia || 0)));
    const ultima = ultimaProgramada.get(p.id) || null;

    let vence: string;
    let refSinGenerar = refActual;
    if (ultima) {
      vence = sumarDias(ultima, freq);
    } else {
      // Nunca generado: el contador avanza con los días desde la última vez que se tocó el plan
      const base = p.updated_at || p.created_at ? fechaColombia(new Date(p.updated_at || p.created_at)) : hoy;
      refSinGenerar = Math.min(freq, refActual + Math.max(0, diasEntre(base, hoy)));
      vence = sumarDias(hoy, freq - refSinGenerar);
    }

    let ultimaFinal = ultima;
    // Lo vencido no se repone hacia atrás: arranca hoy. Se crean todas las del plan que caen en la ventana.
    // Si el escalonado (6b) le asignó un día dentro de su ciclo, la primera ocurrencia arranca ahí (se reparte la carga).
    let fecha = faseInicio.get(p.id) ?? (vence < hoy ? hoy : vence);
    while (fecha <= fin) {
      // Planes diarios: de lunes a sábado (el domingo no se genera; el lunes sigue normal) (12/12/2026)
      if (freq === 1 && esDomingo(fecha)) { fecha = sumarDias(fecha, 1); continue; }
      // Las demás frecuencias tampoco se trabajan en domingo: esa ocurrencia se corre al lunes (18/12/2026). La cadencia
      // sigue desde la fecha natural (no hay deriva): la siguiente es fecha + frecuencia, no lunes + frecuencia.
      const real = esDomingo(fecha) ? sumarDias(fecha, 1) : fecha;
      const carga = cargaPorDia[real] || (cargaPorDia[real] = {});
      const tecnicosHoy = tecnicosPorDia[real] || tecnicos;
      const pPlanta = (plantaDeMaquina(p) || p.planta || 'MS').trim();
      const horas = (Number(p.duracion_minutos) || 60) / 60;
      const asig = elegirTecnico(
        { ejecutor: p.ejecutor, plantas: plantasDeTexto(pPlanta, catalogo), turno: p.tipo_intervencion || p.turno_requerido, horas },
        tecnicosHoy, carga, margen
      );
      const tec = asig.id ? tecnicosHoy.find(t => t.id === asig.id) : null;
      if (tec) sumarCarga(carga, tec.id, horas, p.tipo_intervencion || p.turno_requerido);
      if (asig.motivo === 'sin_horario') asignadasSinHorario++;
      if (asig.motivo === 'sin_tecnico') sinAsignar++;

      nuevas.push({
        id_plan_preventivo: p.id,
        tipo_orden: 'PREVENTIVO',
        origen: 'PLAN_PREVENTIVO',
        codigo: `PREV-${siguiente++}`,
        titulo: p.titulo,
        maquina: p.maquina || 'Equipo General',
        planta: pPlanta,
        id_tecnico: tec ? tec.id : null,
        tecnico_nombre: tec ? tec.nombre : 'Sin asignar',
        turno: p.tipo_intervencion || p.turno_requerido || 'NP',
        fecha_programada: real,
        fecha_ideal: real,
        fecha_apertura: `${real}T08:00:00-05:00`,
        duracion_estimada_min: p.duracion_minutos || 60,
        estado: 'Pendiente',
        prioridad: 'Media',
        comentarios_ejecucion: '',
        nota_sistema: `Orden generada automáticamente por plan preventivo ciclo (${freq} días).`,
        fotos_antes: [],
        fotos_despues: []
      });
      ultimaFinal = real;
      fecha = sumarDias(fecha, freq);
    }

    // Contador visible (días del ciclo actual): desde la última fecha programada
    const ref = ultimaFinal ? Math.min(freq, Math.max(0, diasEntre(ultimaFinal, hoy))) : refSinGenerar;
    if (ref !== Number(p.ref_frecuencia || 0)) contadores.push({ id: p.id, ref_frecuencia: ref });
  }

  // 8. Guardar órdenes en lotes
  let insertadas = 0;
  const fallidos = new Set<number>();
  for (let i = 0; i < nuevas.length; i += 50) {
    const lote = nuevas.slice(i, i + 50);
    let { error } = await supabase.from('mantenimiento_ordenes').insert(lote);
    // Sin la columna nota_sistema (falta mant_nota_sistema.sql): la nota va en las observaciones, como antes
    // Sin la columna fecha_ideal (falta mant_fecha_ideal.sql): se guarda sin ella
    if (error && /fecha_ideal/i.test(error.message || '')) {
      ({ error } = await supabase.from('mantenimiento_ordenes').insert(lote.map(({ fecha_ideal, ...o }: any) => o)));
    }
    if (error && /nota_sistema/i.test(error.message || '')) {
      const respaldo = lote.map(({ nota_sistema, fecha_ideal, ...o }: any) => ({ ...o, comentarios_ejecucion: nota_sistema }));
      ({ error } = await supabase.from('mantenimiento_ordenes').insert(respaldo));
    }
    if (error) {
      console.error('Error insertando lote de órdenes preventivas:', error);
      lote.forEach(o => fallidos.add(o.id_plan_preventivo));
    } else {
      insertadas += lote.length;
    }
  }

  // 9. Contadores (los planes cuya orden falló no se tocan: se reintenta en la próxima corrida)
  const aGuardar = contadores.filter(c => !fallidos.has(c.id));
  for (let i = 0; i < aGuardar.length; i += 25) {
    await Promise.allSettled(aGuardar.slice(i, i + 25).map(c =>
      supabase.from('mantenimiento_planes_preventivos').update({ ref_frecuencia: c.ref_frecuencia, updated_at: new Date().toISOString() }).eq('id', c.id)
    ));
  }

  // 10. Reparto diario de "Pendientes por Asignar" (10/12/2026): las órdenes preventivas abiertas SIN técnico (de días
  // anteriores o de la ventana) se vuelven a ofrecer a los técnicos que ese día tienen turno y capacidad libre, con
  // las mismas reglas (ejecutor → planta → turno NP/PR → carga). Las atrasadas que se asignan pasan a HOY (la fecha
  // ideal no cambia: el calendario del plan sigue igual). Si nadie tiene tiempo, siguen en el pool hasta mañana.
  // No toca órdenes que ya tienen técnico ni los "sin horario" (jefe / coordinadora).
  let reasignadas = 0;
  try {
    const sinTecnico = await traerTodo<{ id: number; id_plan_preventivo: number | null; planta: string | null; turno: string | null; duracion_estimada_min: number | null; fecha_programada: string | null }>(
      () => supabase.from('mantenimiento_ordenes')
        .select('id, id_plan_preventivo, planta, turno, duracion_estimada_min, fecha_programada')
        .is('id_tecnico', null).not('id_plan_preventivo', 'is', null)
        .not('estado', 'in', '("Completado","Resuelta","No ejecutada","Cancelada")')
        .lte('fecha_programada', fin + 'T23:59:59').order('id', { ascending: true })
    );
    const planPorId = new Map<number, any>(planes.map((p: any) => [p.id, p]));
    const pendientes = sinTecnico
      .filter(o => o.id_plan_preventivo != null && planPorId.has(o.id_plan_preventivo))
      .sort((a, b) =>
        ordenPrioridad(planPorId.get(a.id_plan_preventivo!).frecuencia_dias, planPorId.get(b.id_plan_preventivo!).frecuencia_dias)
        || String(a.fecha_programada || '').localeCompare(String(b.fecha_programada || '')) || a.id - b.id);
    for (const o of pendientes) {
      const p = planPorId.get(o.id_plan_preventivo!);
      const original = String(o.fecha_programada || '').slice(0, 10);
      const horas = (Number(o.duracion_estimada_min) || Number(p.duracion_minutos) || 60) / 60;
      const turno = p.tipo_intervencion || p.turno_requerido || o.turno;
      const sol = { ejecutor: p.ejecutor, plantas: plantasDeTexto(o.planta || plantaDeMaquina(p) || p.planta || 'MS', catalogo), turno, horas };
      // Atrasadas (o sin fecha): primer día con espacio desde HOY hasta el fin de la ventana (11/12/2026: antes solo
      // se probaba hoy y, con hoy lleno, nunca se ofrecían a los técnicos con huecos en los días siguientes).
      // Las de la ventana se quedan en su fecha.
      const candidatos = !original || original < hoy ? diasVentana : [original];
      let dia = '', tec: TecnicoAsignable | undefined, carga: CargaPorTecnico = {};
      for (const d of candidatos) {
        const cargaD = cargaPorDia[d] || (cargaPorDia[d] = {});
        const tecnicosDia = tecnicosPorDia[d] || tecnicos;
        const asig = elegirTecnico(sol, tecnicosDia, cargaD, margen);
        if (!asig.id || asig.motivo !== 'disponible') continue;
        tec = tecnicosDia.find(t => t.id === asig.id);
        if (tec) { dia = d; carga = cargaD; break; }
      }
      if (!tec) continue;
      const cambios: Record<string, unknown> = { id_tecnico: tec.id, tecnico_nombre: tec.nombre };
      if (dia !== original) { cambios.fecha_programada = dia; cambios.fecha_apertura = `${dia}T08:00:00-05:00`; }
      // .is('id_tecnico', null): si alguien la asignó a mano mientras tanto, no se pisa
      const { data: ok, error } = await supabase.from('mantenimiento_ordenes').update(cambios).eq('id', o.id).is('id_tecnico', null).select('id');
      if (!error && ok?.length) { sumarCarga(carga, tec.id, horas, turno); reasignadas++; }
    }
  } catch (e) {
    console.error('Reparto de Pendientes por Asignar:', e);
  }

  return {
    success: fallidos.size === 0,
    reasignadasDelPool: reasignadas,
    fechaGeneracion: hoy,
    fechaProgramada: `${sumarDias(hoy, 0)} a ${fin} (${ventana} días)`,
    ordenesGeneradas: insertadas,
    asignadasSinHorario,
    sinAsignar,
    planesActualizadosContador: aGuardar.length,
    rangoCodigos: insertadas > 0 ? `PREV-${maxNum + 1} a PREV-${siguiente - 1}` : 'Sin nuevas órdenes',
    ...(fallidos.size ? { error: `${fallidos.size} plan(es) no se pudieron generar; se reintentan en la próxima corrida.` } : {}),
  };
}
