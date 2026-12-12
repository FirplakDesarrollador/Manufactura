'use client';

// Turnos de los técnicos de mantenimiento por semana (domingo a sábado), en dos etapas: semana actual y próxima.
// Se guarda en mant_turnos_semana (una fila por semana y técnico, con el turno de cada día). Ver mant_turnos_semana.sql.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CalendarDays, Copy, Eye, EyeOff, Factory, GripVertical, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PLANTAS_SP } from '@/lib/sistema-produccion/cumplimiento';
import { MAX_NP, MIN_PR, modalidadDeHoy, type HorarioDia, type Modalidad } from '@/lib/mantenimiento/turnosModalidad';
import ReorganizarSemana from '@/components/mantenimiento/ReorganizarSemana';

// Plantas de producción que salen siempre en el horario de plantas (se pueden agregar otras)
const PLANTAS_PROD = ['MS', 'FV', 'MBL', 'CEFI', 'RTM'];
// Horarios más usados (botones rápidos al editar un día)
const HORARIOS_RAPIDOS: { i: string; f: string; nota?: string }[] = [
  { i: '06:00', f: '17:30' }, { i: '06:00', f: '17:12' }, { i: '06:00', f: '15:12' }, { i: '06:00', f: '13:20' },
  { i: '06:00', f: '20:40' }, { i: '06:00', f: '05:52', nota: 'casi 24 h' },
];
// Horario por defecto de cada planta (domingo a sábado) cuando la semana no tiene uno guardado
const NO: HorarioDia = 'NO';
const h = (i: string, f: string): HorarioDia => ({ i, f });
const L_V_S = (lv: HorarioDia, sab: HorarioDia): HorarioDia[] => [NO, lv, lv, lv, lv, lv, sab];
const DEFECTO_PLANTA: Record<string, HorarioDia[]> = {
  MS: L_V_S(h('06:00', '17:30'), h('06:00', '13:20')),
  FV: L_V_S(h('06:00', '17:30'), h('06:00', '13:20')),
  RTM: L_V_S(h('06:00', '17:30'), h('06:00', '13:20')),
  MBL: L_V_S(h('06:00', '20:40'), h('06:00', '20:40')),
  CEFI: L_V_S(h('06:00', '20:40'), h('06:00', '20:40')),
};
const NOMBRE_MOD: Record<Modalidad, string> = { PR: 'PR · Producción', NP: 'NP · No producción', PRNP: 'NPPR · Producción - No producción', INACTIVO: 'Inactivo' };
const CORTO_MOD: Record<Modalidad, string> = { PR: 'PR', NP: 'NP', PRNP: 'NPPR', INACTIVO: 'Inactivo' };
const COLOR_MOD: Record<Modalidad, string> = {
  PR: 'bg-emerald-50 text-emerald-700 border-emerald-200', NP: 'bg-sky-50 text-sky-700 border-sky-200',
  PRNP: 'bg-amber-50 text-amber-700 border-amber-200', INACTIVO: 'bg-slate-100 text-slate-500 border-slate-200',
};

// Turnos del horario de mantenimiento (colores del cuadro que se compartía en Excel). Respaldo: desde el 05/12/2026 se
// editan en la tabla mant_turnos_catalogo (botón "Editar turnos"); si la tabla no existe se usan estos.
export type TurnoMant = { codigo: string; horario: string; color: string; texto?: string };
export const TURNOS_MANT: TurnoMant[] = [
  { codigo: 'T1', horario: '05:30 – 12:50', color: '#FFC966' },
  { codigo: 'T2', horario: '07:30 – 14:50', color: '#9DDCF5' },
  { codigo: 'T3', horario: '14:50 – 22:10', color: '#FFF200' },
  { codigo: 'T4', horario: '22:10 – 05:30', color: '#B4E5A2' },
  { codigo: 'T5', horario: '13:20 – 20:40', color: '#ABABAB' },
  { codigo: 'T6', horario: '06:30 – 15:50', color: '#FF9A33' },
  { codigo: 'T7', horario: '12:50 – 20:10', color: '#F2CEEF' },
  { codigo: 'T8', horario: '06:00 – 13:20', color: '#CCFFFF' },
  { codigo: 'T9', horario: '20:40 – 04:00', color: '#4A90D9', texto: '#ffffff' },
];
const DESCANSO = { codigo: 'D', nombre: 'Descanso', color: '#E5E7EB' };
const VACACIONES = { codigo: 'V', nombre: 'Vacaciones', color: '#C4B5FD' };
// Código y texto de ayuda de una celda
const infoDe = (turnos: TurnoMant[], c: string | null | undefined) => !c ? { cod: '—', sub: '' }
  : c === 'D' ? { cod: 'D', sub: 'Descanso' } : c === 'V' ? { cod: 'V', sub: 'Vacaciones' }
  : { cod: c, sub: turnos.find(x => x.codigo === c)?.horario || 'Turno eliminado' };
const DIAS = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];

type Fila = { tecnico_id: number; tecnico_nombre: string; dias: (string | null)[] };
type Tecnico = { id: number; name: string; turno?: string; especialidad?: string; planta?: string; pctProduccion?: number | null };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Domingo de la semana de una fecha (la semana del horario va de domingo a sábado). */
const domingoDe = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - x.getDay()); return x; };
const masDias = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Distribución prevista de la próxima semana (para la cuadrilla): por día, la modalidad y el % PR de cada técnico */
export type PrevistaSemana = {
  dias: { etiqueta: string; listo: boolean; res: Record<number, { modalidad: Modalidad; pct: number | null }> }[];
  hayTurnos: boolean;
  ocultos: number[];
}

export default function TurnosSemanales({ technicians, userEmail, onTechsUpdated, onDistribucion, onPrevista, semana, onSemana, soloLectura = false }: {
  technicians: Tecnico[]; userEmail?: string; onTechsUpdated?: () => void;
  /** Solo para ver (Esquema de Personal): sin cambiar turnos, ordenar, reorganizar ni actualizar técnicos */
  soloLectura?: boolean;
  /** Semana que se ve, compartida con la cuadrilla: al cambiarla en cualquier sección cambian todas */
  semana?: 'actual' | 'proxima'; onSemana?: (s: 'actual' | 'proxima') => void;
  /** Distribución prevista de la próxima semana, para que la cuadrilla la muestre */
  onPrevista?: (p: PrevistaSemana) => void;
  /** % del turno de hoy en producción por técnico, para que la cuadrilla muestre el reparto real */
  onDistribucion?: (pct: Record<number, number | null>) => void;
}) {
  // Una sola semana para turnos, horario de plantas y cuadrilla (la controla la página si se la pasa)
  const [etapaLocal, setEtapaLocal] = useState<'actual' | 'proxima'>('actual');
  const etapa = semana ?? etapaLocal;
  const setEtapa = (s: 'actual' | 'proxima') => { setEtapaLocal(s); onSemana?.(s); };
  const etapaH = etapa;
  const setEtapaH = setEtapa;
  const [filas, setFilas] = useState<Record<string, Fila[]>>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<number | null>(null);
  // Orden de las filas (arrastrando el técnico); es el mismo para todas las semanas
  const [orden, setOrden] = useState<Record<number, number>>({});
  // Técnicos quitados de la tabla de turnos (siguen en la cuadrilla); se pueden volver a mostrar
  const [ocultos, setOcultos] = useState<Set<number>>(new Set());
  const [verOcultos, setVerOcultos] = useState(false);
  // Técnicos sin turnos en la semana actual ni en la próxima: ocultos por defecto (se recuerda en el navegador)
  const [verSinTurno, setVerSinTurnoSt] = useState(false);
  useEffect(() => { try { if (localStorage.getItem('mant_turnos_ver_sin_turno') === '1') setVerSinTurnoSt(true); } catch { /* sin almacenamiento */ } }, []);
  const setVerSinTurno = (v: boolean) => { setVerSinTurnoSt(v); try { localStorage.setItem('mant_turnos_ver_sin_turno', v ? '1' : '0'); } catch { /* sin almacenamiento */ } };
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  // Horario de las plantas por semana: { semana: { planta: [7 días] } }
  const [horario, setHorario] = useState<Record<string, Record<string, HorarioDia[]>>>({});
  // r = posición de la celda: la ventanita se dibuja encima de todo (portal) para que no la corte la tabla
  const [editH, setEditH] = useState<{ planta: string; dia: number; i: string; f: string; r?: { top: number; bottom: number; left: number; width: number } } | null>(null);
  const [plantaNueva, setPlantaNueva] = useState('');
  const [reubicando, setReubicando] = useState(false);
  const [avisoReubicacion, setAvisoReubicacion] = useState<string | null>(null);
  const ultimoIntento = useRef('');
  // Catálogo de turnos (mant_turnos_catalogo); sin tabla → los fijos
  const [turnos, setTurnos] = useState<TurnoMant[]>(TURNOS_MANT);
  const [editTurnos, setEditTurnos] = useState(false);
  const info = (c: string | null | undefined) => infoDe(turnos, c);

  const hoy = new Date();
  const semanas = useMemo(() => {
    const d0 = domingoDe(new Date());
    return { actual: d0, proxima: masDias(d0, 7) };
  }, []);
  const domingo = semanas[etapa];
  const claveSemana = iso(domingo);

  const cargar = useCallback(async () => {
    setCargando(true); setError(null);
    const { data, error: e } = await supabase.from('mant_turnos_semana').select('semana, tecnico_id, tecnico_nombre, dias')
      .in('semana', [iso(semanas.actual), iso(semanas.proxima)]);
    if (e) {
      setError(/mant_turnos_semana|relation|schema cache/i.test(e.message) ? 'Falta ejecutar mant_turnos_semana.sql en Supabase.' : e.message);
    } else {
      const m: Record<string, Fila[]> = {};
      (data || []).forEach((r: { semana: string; tecnico_id: number; tecnico_nombre: string; dias: (string | null)[] }) => {
        (m[r.semana] = m[r.semana] || []).push({ tecnico_id: r.tecnico_id, tecnico_nombre: r.tecnico_nombre, dias: r.dias || [] });
      });
      setFilas(m);
    }
    const hp = await supabase.from('mant_horario_plantas').select('semana, planta, dias').in('semana', [iso(semanas.actual), iso(semanas.proxima)]);
    if (hp.error) {
      setError(/mant_horario_plantas|relation|schema cache/i.test(hp.error.message) ? 'Falta ejecutar mant_turnos_semana.sql en Supabase (tabla del horario de plantas).' : hp.error.message);
    } else {
      const m: Record<string, Record<string, HorarioDia[]>> = {};
      (hp.data || []).forEach((r: { semana: string; planta: string; dias: HorarioDia[] }) => { (m[r.semana] = m[r.semana] || {})[r.planta] = r.dias || []; });
      setHorario(m);
    }
    const cat = await supabase.from('mant_turnos_catalogo').select('codigo, inicio, fin, color, texto, orden').order('orden').order('codigo');
    if (!cat.error && cat.data?.length) setTurnos(cat.data.map((r: any) => ({ codigo: r.codigo, horario: `${r.inicio} – ${r.fin}`, color: r.color, texto: r.texto || undefined })));
    let o = await supabase.from('mant_turnos_orden').select('tecnico_id, orden, oculto');
    if (o.error && /oculto/.test(o.error.message)) o = await supabase.from('mant_turnos_orden').select('tecnico_id, orden') as typeof o;
    if (!o.error) {
      const rows = (o.data || []) as { tecnico_id: number; orden: number; oculto?: boolean }[];
      setOrden(Object.fromEntries(rows.map(r => [r.tecnico_id, r.orden])));
      // 30/11/2026: ya no se quitan técnicos de la tabla de turnos (la lista de técnicos es una sola, en Configuración)
      setOcultos(new Set());
    }
    setCargando(false);
  }, [semanas]);
  useEffect(() => { void cargar(); }, [cargar]);
  // En solo vista se recarga al volver a la pestaña y cada 2 minutos, para ver los cambios del Gestor
  useEffect(() => {
    if (!soloLectura) return;
    const alVolver = () => { if (document.visibilityState === 'visible') void cargar(); };
    document.addEventListener('visibilitychange', alVolver);
    const t = setInterval(() => { if (document.visibilityState === 'visible') void cargar(); }, 120000);
    return () => { document.removeEventListener('visibilitychange', alVolver); clearInterval(t); };
  }, [soloLectura, cargar]);

  // Técnicos activos (y los que ya tienen turnos en la semana aunque ahora estén inactivos)
  const { lista, sinTurno } = useMemo(() => {
    const deSemana = filas[claveSemana] || [];
    const ids = new Set(deSemana.map(f => f.tecnico_id));
    // Activos y los que tienen turnos en alguna de las dos semanas (en descanso hoy quedan Inactivos, pero siguen en la tabla)
    // Solo cuentan filas con algún turno puesto (una fila vacía no hace aparecer a un técnico inactivo)
    const conTurnos = new Set(Object.values(filas).flat().filter(f => f.dias.some(Boolean)).map(f => f.tecnico_id));
    const activos = technicians.filter(t => t.id !== 9999 && (t.turno !== 'INACTIVO' || conTurnos.has(t.id)));
    const todos: { id: number; nombre: string }[] = [
      ...activos.map(t => ({ id: t.id, nombre: t.name })),
      ...deSemana.filter(f => f.dias.some(Boolean) && !activos.some(t => t.id === f.tecnico_id)).map(f => ({ id: f.tecnico_id, nombre: f.tecnico_nombre })),
    ];
    // Primero los que tienen turnos, en el orden del primer turno de la semana; luego el resto por nombre
    const primero = (id: number) => {
      const d = deSemana.find(f => f.tecnico_id === id)?.dias.find(x => x && x !== 'D' && x !== 'V');
      return d ? turnos.findIndex(t => t.codigo === d) : 99;
    };
    // El orden guardado (arrastrando) manda; los técnicos sin orden van al final
    const ord = (id: number) => (id in orden ? orden[id] : 100000);
    const ordenados = todos.filter(t => verOcultos || !ocultos.has(t.id)).sort((a, b) => ord(a.id) - ord(b.id) || (ids.has(b.id) ? 1 : 0) - (ids.has(a.id) ? 1 : 0) || primero(a.id) - primero(b.id) || a.nombre.localeCompare(b.nombre));
    const sinTurno = ordenados.filter(t => !conTurnos.has(t.id)).length;
    return { lista: verSinTurno ? ordenados : ordenados.filter(t => conTurnos.has(t.id)), sinTurno };
  }, [technicians, filas, claveSemana, orden, ocultos, verOcultos, turnos, verSinTurno]);

  // Quitar (o volver a mostrar) un técnico de la tabla de turnos
  const ocultar = async (id: number, valor: boolean) => {
    setError(null);
    const { error: e } = await supabase.from('mant_turnos_orden').upsert({ tecnico_id: id, orden: orden[id] ?? 100000, oculto: valor }, { onConflict: 'tecnico_id' });
    if (e) { setError(/oculto|mant_turnos_orden|relation|schema cache/i.test(e.message) ? 'Falta ejecutar mant_turnos_semana.sql en Supabase (para quitar técnicos de la tabla).' : e.message); return; }
    setOcultos(prev => { const n = new Set(prev); if (valor) n.add(id); else n.delete(id); return n; });
  };

  // Soltar una fila sobre otra: se mueve a esa posición y se guarda el orden de todas
  const soltar = async (desde: number, hasta: number) => {
    setArrastrando(null); setSobre(null);
    if (desde === hasta) return;
    const ids = lista.map(t => t.id);
    const i = ids.indexOf(desde), j = ids.indexOf(hasta);
    if (i < 0 || j < 0) return;
    ids.splice(i, 1); ids.splice(j, 0, desde);
    const nuevo = Object.fromEntries(ids.map((id, k) => [id, k + 1]));
    const antes = orden;
    setOrden(nuevo);
    const { error: e } = await supabase.from('mant_turnos_orden').upsert(ids.map((id, k) => ({ tecnico_id: id, orden: k + 1 })), { onConflict: 'tecnico_id' });
    if (e) { setOrden(antes); setError(/mant_turnos_orden|relation|schema cache/i.test(e.message) ? 'No se guardó el orden: falta ejecutar mant_turnos_semana.sql (tabla mant_turnos_orden).' : `No se guardó el orden: ${e.message}`); }
  };

  const diasDe = (id: number) => (filas[claveSemana] || []).find(f => f.tecnico_id === id)?.dias || [];

  const guardarFila = async (semana: string, id: number, nombre: string, dias: (string | null)[]) => {
    setGuardando(id); setError(null);
    const { error: e } = await supabase.from('mant_turnos_semana').upsert(
      { semana, tecnico_id: id, tecnico_nombre: nombre, dias, actualizado_por: userEmail || null, actualizado_at: new Date().toISOString() },
      { onConflict: 'semana,tecnico_id' });
    setGuardando(null);
    if (e) { setError(`No se guardó el turno: ${e.message}`); return false; }
    setFilas(prev => {
      const l = (prev[semana] || []).filter(f => f.tecnico_id !== id);
      return { ...prev, [semana]: [...l, { tecnico_id: id, tecnico_nombre: nombre, dias }] };
    });
    return true;
  };

  const cambiar = (id: number, nombre: string, dia: number, valor: string) => {
    const dias = Array.from({ length: 7 }, (_, i) => diasDe(id)[i] ?? null);
    dias[dia] = valor || null;
    void guardarFila(claveSemana, id, nombre, dias);
  };

  // Toda la semana del técnico con un mismo turno (lunes a sábado; domingo descanso)
  const llenarSemana = (id: number, nombre: string, valor: string) => {
    if (!valor) return;
    void guardarFila(claveSemana, id, nombre, valor === 'V' ? Array(7).fill('V') : ['D', valor, valor, valor, valor, valor, valor]);
  };

  const copiarDeActual = async () => {
    const origen = filas[iso(semanas.actual)] || [];
    if (!origen.length) { setError('La semana actual no tiene turnos para copiar.'); return; }
    if ((filas[claveSemana] || []).some(f => f.dias.some(Boolean)) && !confirm('La próxima semana ya tiene turnos. ¿Reemplazarlos con los de la semana actual?')) return;
    for (const f of origen) { if (!(await guardarFila(claveSemana, f.tecnico_id, f.tecnico_nombre, f.dias))) return; }
  };

  const limpiarFila = (id: number, nombre: string) => { void guardarFila(claveSemana, id, nombre, [null, null, null, null, null, null, null]); };

  // ── Horario de las plantas de la semana elegida (selector propio) ──
  const domingoH = semanas[etapaH];
  const claveH = iso(domingoH);
  const horarioSemana = horario[claveH] || {};
  const plantasHorario = [...PLANTAS_PROD, ...Object.keys(horarioSemana).filter(p => !PLANTAS_PROD.includes(p))];
  // Lo guardado en la semana manda; la próxima semana, si un día no tiene nada, copia el de la semana actual
  // (27/11/2026); si tampoco hay, el horario por defecto de la planta
  const copiaActual = useCallback((semana: string, planta: string, i: number) =>
    semana === iso(semanas.proxima) ? horario[iso(semanas.actual)]?.[planta]?.[i] : undefined, [horario, semanas]);
  const diasDeSemana = useCallback((semana: string, planta: string) =>
    Array.from({ length: 7 }, (_, i) => horario[semana]?.[planta]?.[i] ?? copiaActual(semana, planta, i) ?? DEFECTO_PLANTA[planta]?.[i] ?? null) as HorarioDia[], [horario, copiaActual]);
  const diasPlanta = (planta: string) => diasDeSemana(claveH, planta);
  const esCopiado = (planta: string, i: number) => horarioSemana[planta]?.[i] == null && copiaActual(claveH, planta, i) != null;
  const esDefecto = (planta: string, i: number) => horarioSemana[planta]?.[i] == null && !esCopiado(planta, i) && DEFECTO_PLANTA[planta]?.[i] != null;
  const guardarHorario = async (planta: string, dias: HorarioDia[]) => {
    setError(null); setEditH(null);
    const { error: e } = await supabase.from('mant_horario_plantas').upsert(
      { semana: claveH, planta, dias, actualizado_por: userEmail || null, actualizado_at: new Date().toISOString() }, { onConflict: 'semana,planta' });
    if (e) { setError(`No se guardó el horario de ${planta}: ${e.message}`); return; }
    setHorario(prev => ({ ...prev, [claveH]: { ...(prev[claveH] || {}), [planta]: dias } }));
  };
  const ponerHorario = (planta: string, dia: number, valor: HorarioDia, lunesASabado = false) => {
    const d = diasPlanta(planta);
    if (lunesASabado) { for (let k = 1; k <= 6; k++) d[k] = valor; } else d[dia] = valor;
    void guardarHorario(planta, d);
  };
  const textoHorario = (h: HorarioDia) => !h ? '—' : h === 'NO' ? 'No trabaja' : h.i === h.f ? '24 h' : `${h.i} – ${h.f}`;

  // ── Ubicación automática en la cuadrilla: turno de HOY de cada técnico + horario de plantas de esta semana ──
  const hoyIdx = hoy.getDay();
  const semanaHoy = iso(semanas.actual);
  // Distribución de un día: turnos de esa semana + horario de plantas (sig = semana siguiente, por los turnos que
  // pasan de medianoche el sábado). Se usa para hoy (reubica la cuadrilla) y para la próxima semana (solo se muestra).
  const calcularDistribucion = useCallback((semana: string, diaIdx: number, semanaSig: string) => {
    const plantas = [...new Set([...PLANTAS_PROD, ...Object.keys(horario[semana] || {})])];
    const hp = plantas.map(p => diasDeSemana(semana, p));
    const res: Record<number, { modalidad: Modalidad; pct: number | null; plantas?: string[] | null }> = {};
    // Sin horario ese día en ninguna planta no se reubica (todo quedaría como no producción)
    if (!hp.some(d => d[diaIdx] != null)) return { listo: false, res };
    const sig = plantas.map(p => diasDeSemana(semanaSig, p));
    (filas[semana] || []).forEach(f => {
      // Los quitados de la tabla de turnos no se mueven (p. ej. siempre PR)
      if (ocultos.has(f.tecnico_id)) return;
      const cod = f.dias[diaIdx];
      // Solo las plantas del técnico (su especialidad, p. ej. "MS, FV, RTM"); sin ninguna con horario → todas
      const tec = technicians.find(t => t.id === f.tecnico_id);
      const suyas = (tec?.especialidad || tec?.planta || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      const idx = plantas.map((p, k) => (suyas.includes(p.toUpperCase()) ? k : -1)).filter(k => k >= 0);
      const usar = idx.length ? idx : plantas.map((_, k) => k);
      const r = modalidadDeHoy(cod, turnos.find(t => t.codigo === cod)?.horario, usar.map(k => hp[k]), diaIdx, usar.map(k => sig[k]));
      if (r) res[f.tecnico_id] = { ...r, plantas: idx.length ? idx.map(k => plantas[k]) : null };
    });
    return { listo: true, res };
  }, [horario, filas, diasDeSemana, technicians, ocultos, turnos]);
  const ubicacion = useMemo(() => calcularDistribucion(semanaHoy, hoyIdx, iso(semanas.proxima)),
    [calcularDistribucion, semanaHoy, hoyIdx, semanas]);
  // Los 7 días de la próxima semana, para la cuadrilla (vista "Próxima semana")
  const previstaSemana = useMemo<PrevistaSemana>(() => {
    const prox = iso(semanas.proxima);
    return {
      dias: DIAS.map((d, k) => {
        const r = calcularDistribucion(prox, k, prox);
        return { etiqueta: `${d.slice(0, 3)} ${masDias(semanas.proxima, k).getDate()}`, listo: r.listo, res: r.res };
      }),
      hayTurnos: (filas[prox] || []).some(x => x.dias.some(Boolean)),
      ocultos: [...ocultos],
    };
  }, [calcularDistribucion, semanas, filas, ocultos]);
  useEffect(() => { onPrevista?.(previstaSemana); }, [previstaSemana, onPrevista]);

  // Próxima semana: distribución prevista del día elegido (por defecto el lunes)
  const [diaPrevisto, setDiaPrevisto] = useState(1);
  const previsto = useMemo(() => calcularDistribucion(iso(semanas.proxima), diaPrevisto, iso(semanas.proxima)),
    [calcularDistribucion, semanas, diaPrevisto]);

  // La cuadrilla muestra el reparto real de los NPPR con estos %
  useEffect(() => {
    onDistribucion?.(Object.fromEntries(Object.entries(ubicacion.res).map(([id, r]) => [Number(id), r.pct])));
  }, [ubicacion, onDistribucion]);

  // Si la cuadrilla no coincide con lo calculado, se actualiza el técnico (modalidad y activo) y se recarga
  useEffect(() => {
    if (soloLectura || !ubicacion.listo || reubicando) return;
    // Se guarda la modalidad y el % del turno en producción (la asignación de preventivos reparte la capacidad con él:
    // tareas NP solo en la parte del turno sin producción, PR en la parte con producción)
    const pct2 = (v: number | null | undefined) => v == null ? null : Math.round(Number(v) * 100) / 100;
    const cambios = Object.entries(ubicacion.res)
      .map(([id, r]) => {
        const tec = technicians.find(t => t.id === Number(id));
        return { id: Number(id), mod: r.modalidad, pct: pct2(r.pct), actual: tec?.turno, pctActual: pct2(tec?.pctProduccion) };
      })
      .filter(c => c.actual !== undefined && (c.actual !== c.mod || (c.mod !== 'INACTIVO' && c.pct !== c.pctActual)));
    if (!cambios.length) return;
    // El mismo intento no se repite (si falló, queda el aviso en rojo en vez de reintentar sin fin)
    const clave = cambios.map(c => `${c.id}:${c.mod}:${c.pct}`).sort().join(',');
    if (ultimoIntento.current === clave) return;
    ultimoIntento.current = clave;
    setReubicando(true);
    void (async () => {
      const fallas: string[] = [];
      for (const c of cambios) {
        let { error: e } = await supabase.from('mantenimiento_tecnicos')
          .update({ modalidad_operativa: c.mod, activo: c.mod !== 'INACTIVO', ...(c.mod !== 'INACTIVO' ? { pct_produccion: c.pct } : {}) }).eq('id', c.id);
        // Sin la columna pct_produccion (falta mant_pct_produccion.sql) se guarda solo la modalidad
        if (e && /pct_produccion/i.test(e.message)) ({ error: e } = await supabase.from('mantenimiento_tecnicos').update({ modalidad_operativa: c.mod, activo: c.mod !== 'INACTIVO' }).eq('id', c.id));
        if (e) fallas.push(`${technicians.find(t => t.id === c.id)?.name || c.id}: ${e.message}`);
      }
      setAvisoReubicacion(fallas.length ? `No se pudo reubicar a: ${fallas.join('; ')}` : `Cuadrilla reubicada para hoy (${cambios.length} técnico(s)).`);
      // Solo se recuerda el intento si falló; si salió bien, un cambio a mano posterior se vuelve a corregir
      if (!fallas.length) ultimoIntento.current = '';
      onTechsUpdated?.();
      setReubicando(false);
    })();
  }, [ubicacion, technicians, reubicando, onTechsUpdated]);

  // % que se muestra: PR → % del turno en producción; NP → % en no producción; NPPR → los dos
  const textoPct = (m: Modalidad, pct: number | null) => {
    if (pct == null) return '';
    const pr = Math.round(pct * 100);
    return m === 'PR' ? ` (${pr} %)` : m === 'NP' ? ` (${100 - pr} %)` : ` (${pr} % PR · ${100 - pr} % NP)`;
  };

  const fechas = DIAS.map((_, i) => masDias(domingo, i));
  const fechasH = DIAS.map((_, i) => masDias(domingoH, i));
  const sabadoH = masDias(domingoH, 6);
  const rangoH = `${domingoH.getDate()} ${MESES[domingoH.getMonth()]} – ${sabadoH.getDate()} ${MESES[sabadoH.getMonth()]} ${sabadoH.getFullYear()}`;
  const sabado = fechas[6];
  const rango = `${domingo.getDate()} ${MESES[domingo.getMonth()]} – ${sabado.getDate()} ${MESES[sabado.getMonth()]} ${sabado.getFullYear()}`;
  const estilo = (c: string | null | undefined) => {
    if (!c) return { background: '#ffffff', color: '#94a3b8' };
    if (c === 'D') return { background: DESCANSO.color, color: '#64748b' };
    if (c === 'V') return { background: VACACIONES.color, color: '#3b0764' };
    const t = turnos.find(x => x.codigo === c);
    return t ? { background: t.color, color: t.texto || '#1f2937' } : { background: '#fff', color: '#1f2937' };
  };

  return (
    <>
    <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-3 w-full">
      {/* Encabezado: título, etapas y acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="w-5 h-5 text-[#324354] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-[#324354] leading-tight">Turnos de Mantenimiento</h2>
            <p className="text-[11px] text-slate-500">Semana del {rango}{soloLectura ? ' · solo consulta: los turnos se cambian en el Gestor de Mantenimiento → Configuración' : ' · toque una celda para cambiar el turno · arrastre ⋮⋮ para ordenar los técnicos'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 rounded-lg p-0.5">
            {(['actual', 'proxima'] as const).map(e => (
              <button key={e} type="button" onClick={() => setEtapa(e)}
                className={`h-7 px-3 rounded-md text-[11px] sm:text-xs font-bold whitespace-nowrap ${etapa === e ? 'bg-[#324354] text-white shadow' : 'text-slate-600 hover:bg-slate-200'}`}>
                {e === 'actual' ? 'Semana actual' : 'Próxima semana'}
              </button>
            ))}
          </div>
          {!soloLectura && sinTurno > 0 && (
            <button type="button" onClick={() => setVerSinTurno(!verSinTurno)}
              title={verSinTurno ? 'Esconder los técnicos que no tienen turnos en la semana actual ni en la próxima' : 'Mostrar los técnicos sin turnos para asignarles uno'}
              className="h-7 px-3 rounded-lg bg-white border border-[#e2ded5] text-slate-600 text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#F6F3EE]">
              {verSinTurno ? <EyeOff size={13} /> : <Eye size={13} />} {verSinTurno ? `Ocultar sin turno (${sinTurno})` : `Ver sin turno (${sinTurno})`}
            </button>
          )}
          {ocultos.size > 0 && (
            <button type="button" onClick={() => setVerOcultos(v => !v)}
              className="h-7 px-3 rounded-lg bg-white border border-[#e2ded5] text-slate-600 text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#F6F3EE]">
              {verOcultos ? <EyeOff size={13} /> : <Eye size={13} />} {verOcultos ? 'Esconder quitados' : `Ver quitados (${ocultos.size})`}
            </button>
          )}
          {/* Ventana de programación y reorganización de las órdenes de la semana (28/11/2026) */}
          {!soloLectura && <ReorganizarSemana etapa={etapa} domingo={claveSemana} userEmail={userEmail} onAplicado={onTechsUpdated} />}
          {!soloLectura && etapa === 'proxima' && (
            <button type="button" onClick={() => void copiarDeActual()} title="Copiar los turnos de la semana actual a la próxima"
              className="h-7 px-3 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#F6F3EE]">
              <Copy size={13} /> Copiar semana actual
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs font-semibold text-[#d14747] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {cargando ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-xs">
            <thead>
              <tr>
                <th rowSpan={2} className="border border-slate-300 bg-[#F6F3EE] px-2 py-1.5 text-left font-black text-[#324354] w-[230px]">TÉCNICO</th>
                {DIAS.map((d, i) => {
                  const esHoy = iso(fechas[i]) === iso(hoy);
                  return <th key={d} className={`border border-slate-300 px-1 pt-1.5 font-black ${esHoy ? 'bg-[#324354] text-white' : 'bg-[#F6F3EE] text-[#324354]'}`}>{d}</th>;
                })}
                {!soloLectura && <th rowSpan={2} className="border border-slate-300 bg-[#F6F3EE] px-1 font-bold text-[10px] text-slate-500 w-[120px]">Toda la semana</th>}
              </tr>
              <tr>
                {fechas.map((f, i) => {
                  const esHoy = iso(f) === iso(hoy);
                  return <th key={i} className={`border border-slate-300 px-1 pb-1.5 text-sm font-black ${esHoy ? 'bg-[#324354] text-white' : 'bg-[#F6F3EE] text-[#324354]'}`}>{f.getDate()}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {lista.map(t => {
                const dias = diasDe(t.id);
                return (
                  <tr key={t.id} draggable={!soloLectura}
                    onDragStart={e => { if (soloLectura) return; setArrastrando(t.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(t.id)); }}
                    onDragOver={e => { if (arrastrando != null) { e.preventDefault(); if (sobre !== t.id) setSobre(t.id); } }}
                    onDrop={e => { e.preventDefault(); if (arrastrando != null) void soltar(arrastrando, t.id); }}
                    onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                    className={`group ${arrastrando === t.id ? 'opacity-40' : ''} ${sobre === t.id && arrastrando !== t.id ? 'outline outline-2 outline-[#324354] -outline-offset-2' : ''}`}>
                    <td className="border border-slate-300 px-2 py-1 font-semibold text-[#324354]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1 min-w-0">
                          {!soloLectura && <GripVertical size={14} className="text-slate-400 shrink-0 cursor-grab active:cursor-grabbing" aria-label="Arrastrar para mover la fila" />}
                          <span className="truncate" title={soloLectura ? t.nombre : `${t.nombre} · arrastre la fila para cambiar el orden`}>{t.nombre}</span>
                        </span>
                        {guardando === t.id ? <Loader2 size={12} className="animate-spin text-slate-400 shrink-0" />
                          : (
                            <span className="flex items-center gap-1 shrink-0">
                              {!soloLectura && dias.some(Boolean) && (
                                <button type="button" onClick={() => limpiarFila(t.id, t.nombre)} title="Borrar los turnos de la semana"
                                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-[#d14747]"><Trash2 size={12} /></button>
                              )}
                            </span>
                          )}
                      </div>
                    </td>
                    {DIAS.map((_, i) => (
                      <td key={i} className={`border border-slate-300 p-0 h-9 relative ${soloLectura ? '' : 'hover:brightness-95'}`} style={estilo(dias[i])} title={soloLectura ? (info(dias[i]).sub || 'Sin turno') : undefined}>
                        {/* Se ve el turno y su horario; la lista para cambiarlo queda invisible encima */}
                        <div className="flex items-baseline justify-center gap-1.5 h-9 leading-9 whitespace-nowrap pointer-events-none px-1">
                          <span className="font-black text-sm">{info(dias[i]).cod}</span>
                          {info(dias[i]).sub && <span className="text-[11px] font-semibold opacity-80">{info(dias[i]).sub}</span>}
                        </div>
                        {!soloLectura && <select value={dias[i] || ''} onChange={e => cambiar(t.id, t.nombre, i, e.target.value)} disabled={guardando === t.id}
                          title={info(dias[i]).sub || 'Sin turno'} aria-label={`Turno ${DIAS[i].toLowerCase()} de ${t.nombre}`}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
                          <option value="">— Sin turno</option>
                          {turnos.map(x => <option key={x.codigo} value={x.codigo}>{x.codigo} · {x.horario}</option>)}
                          <option value="D">D · Descanso</option>
                          <option value="V">V · Vacaciones</option>
                        </select>}
                      </td>
                    ))}
                    {!soloLectura && <td className="border border-slate-300 p-0.5">
                      <select value="" onChange={e => llenarSemana(t.id, t.nombre, e.target.value)} disabled={guardando === t.id}
                        title="Poner el mismo turno de lunes a sábado (domingo descanso), o vacaciones toda la semana"
                        className="w-full h-7 bg-white border border-slate-200 rounded text-[10px] font-bold text-slate-600 outline-none cursor-pointer">
                        <option value="">Lun–Sáb…</option>
                        {turnos.map(x => <option key={x.codigo} value={x.codigo}>{x.codigo} · {x.horario}</option>)}
                        <option value="V">V · Vacaciones (toda la semana)</option>
                      </select>
                    </td>}
                  </tr>
                );
              })}
              {!lista.length && (
                <tr><td colSpan={9} className="border border-slate-300 py-8 text-center text-slate-400 font-semibold">{sinTurno > 0 ? `Nadie tiene turnos esta semana ni la próxima. Toque "Ver sin turno (${sinTurno})" para asignarlos.` : 'No hay técnicos activos.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Convenciones de turnos */}
      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
        {turnos.map(x => (
          <span key={x.codigo} className="flex items-center gap-1.5 text-[11px] font-bold rounded-md border border-slate-300 overflow-hidden">
            <span className="px-1.5 py-0.5 bg-[#F6F3EE] text-[#324354]">{x.codigo}</span>
            <span className="px-1.5 py-0.5" style={{ background: x.color, color: x.texto || '#1f2937' }}>{x.horario}</span>
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-[11px] font-bold rounded-md border border-slate-300 overflow-hidden">
          <span className="px-1.5 py-0.5 bg-[#F6F3EE] text-[#324354]">D</span>
          <span className="px-1.5 py-0.5" style={{ background: DESCANSO.color, color: '#64748b' }}>Descanso</span>
        </span>
        <span className="flex items-center gap-1.5 text-[11px] font-bold rounded-md border border-slate-300 overflow-hidden">
          <span className="px-1.5 py-0.5 bg-[#F6F3EE] text-[#324354]">V</span>
          <span className="px-1.5 py-0.5" style={{ background: VACACIONES.color, color: '#3b0764' }}>Vacaciones</span>
        </span>
        {!soloLectura && <button type="button" onClick={() => setEditTurnos(true)} title="Agregar, editar o eliminar turnos"
          className="h-6 px-2.5 rounded-md bg-[#324354] text-white text-[11px] font-bold flex items-center gap-1 hover:bg-[#254153]">
          <Pencil size={12} /> Editar turnos
        </button>}
      </div>
    </section>
    {!soloLectura && <>
    {editTurnos && (
      <EditorTurnos turnos={turnos} userEmail={userEmail} onClose={() => setEditTurnos(false)}
        enUso={c => Object.values(filas).flat().some(f => f.dias.includes(c))}
        onGuardado={l => { setTurnos(l); setEditTurnos(false); }} />
    )}

    {/* Horario de las plantas en la semana: con él y el turno de hoy de cada técnico se ubica la cuadrilla */}
    <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-3 w-full mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <Factory className="w-5 h-5 text-[#324354] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-[#324354] leading-tight">Horario de las Plantas</h2>
            <p className="text-[11px] text-slate-500">
              {etapaH === 'actual' ? 'Semana actual' : 'Próxima semana'} ({rangoH}) · toque un día para poner el horario{etapaH === 'proxima' ? ' (lo que no se haya cambiado se copia de la semana actual)' : ''}. La cuadrilla se ubica sola con el turno de hoy:
              {' '}todo el turno ({Math.round(MIN_PR * 100)} %) con alguna de SUS plantas (especialidad) trabajando → PR · nada ({Math.round(MAX_NP * 100)} %) → NP · parcial → NPPR · Descanso o Vacaciones → Inactivo. Sin plantas con horario se compara con todas.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex bg-slate-100 rounded-lg p-0.5">
            {(['actual', 'proxima'] as const).map(e => (
              <button key={e} type="button" onClick={() => { setEtapaH(e); setEditH(null); }}
                className={`h-7 px-3 rounded-md text-[11px] sm:text-xs font-bold whitespace-nowrap ${etapaH === e ? 'bg-[#324354] text-white shadow' : 'text-slate-600 hover:bg-slate-200'}`}>
                {e === 'actual' ? 'Semana actual' : 'Próxima semana'}
              </button>
            ))}
          </div>
          <select value={plantaNueva} onChange={e => setPlantaNueva(e.target.value)} className="h-7 px-2 text-[11px] font-bold bg-white border border-[#e2ded5] rounded-lg outline-none">
            <option value="">Otra planta…</option>
            {PLANTAS_SP.filter(p => !plantasHorario.includes(p.value)).map(p => <option key={p.value} value={p.value}>{p.value} · {p.label}</option>)}
          </select>
          <button type="button" disabled={!plantaNueva} onClick={() => { void guardarHorario(plantaNueva, Array(7).fill(null)); setPlantaNueva(''); }}
            className="h-7 px-2.5 rounded-lg bg-[#324354] text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"><Plus size={13} /> Agregar</button>
        </div>
      </div>

      <div className="overflow-x-auto min-[1100px]:overflow-visible">
        <table className="w-full min-w-[1000px] border-collapse text-xs">
          <thead>
            <tr>
              <th className="border border-slate-300 bg-[#F6F3EE] px-2 py-1.5 text-left font-black text-[#324354] w-[230px]">PLANTA</th>
              {DIAS.map((d, i) => {
                const esHoy = iso(fechasH[i]) === iso(hoy);
                return <th key={d} className={`border border-slate-300 px-1 py-1.5 font-black ${esHoy ? 'bg-[#324354] text-white' : 'bg-[#F6F3EE] text-[#324354]'}`}>{d} {fechasH[i].getDate()}</th>;
              })}
            </tr>
          </thead>
          <tbody>
            {plantasHorario.map(planta => (
              <tr key={planta}>
                <td className="border border-slate-300 px-2 py-1 font-black text-[#324354]">
                  {planta} <span className="font-semibold text-slate-400 text-[10px]">{PLANTAS_SP.find(p => p.value === planta)?.label || ''}</span>
                </td>
                {diasPlanta(planta).map((h, i) => {
                  const abierto = editH && editH.planta === planta && editH.dia === i;
                  return (
                    <td key={i} className={`border border-slate-300 p-0 h-10 relative text-center ${h === 'NO' ? 'bg-slate-100 text-slate-400' : h ? 'bg-emerald-50 text-emerald-800' : 'text-slate-300'}`}>
                      <button type="button" onClick={ev => { const b = ev.currentTarget.getBoundingClientRect(); setEditH({ planta, dia: i, i: h && h !== 'NO' ? h.i : '06:00', f: h && h !== 'NO' ? h.f : '17:30', r: { top: b.top, bottom: b.bottom, left: b.left, width: b.width } }) }}
                        className={`w-full h-10 font-bold text-[11px] hover:bg-black/5 ${esDefecto(planta, i) || esCopiado(planta, i) ? 'italic opacity-75' : ''}`}
                        title={esCopiado(planta, i) ? 'Copiado de la semana actual (toque para cambiarlo)' : esDefecto(planta, i) ? 'Horario por defecto de la planta (toque para cambiarlo)' : 'Cambiar el horario de este día'}>{textoHorario(h)}</button>
                      {abierto && editH && typeof document !== 'undefined' && createPortal(
                        <>
                        {/* Fondo transparente: clic afuera cierra */}
                        <div className="fixed inset-0 z-[150]" onMouseDown={() => setEditH(null)} />
                        <div className="fixed z-[151] w-[260px] bg-white border-2 border-[#324354] rounded-xl shadow-xl p-2 space-y-1.5 text-left"
                          style={(() => {
                            const r = editH.r, alto = 300, ancho = 260
                            if (!r) return { top: 80, left: 80 }
                            const left = Math.max(8, Math.min(window.innerWidth - ancho - 8, r.left + r.width / 2 - ancho / 2))
                            // Abajo de la celda si cabe; si no, arriba (las últimas filas quedaban cortadas)
                            const top = r.bottom + alto + 8 <= window.innerHeight ? r.bottom + 4 : Math.max(8, r.top - alto - 4)
                            return { top, left }
                          })()}>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black text-[#324354] uppercase">{planta} · {DIAS[i].toLowerCase()}</span>
                            <button type="button" onClick={() => setEditH(null)} className="text-slate-400 hover:text-slate-600" title="Cerrar"><X size={13} /></button>
                          </div>
                          <div className="flex items-center gap-1">
                            <input type="time" value={editH.i} onChange={e => setEditH({ ...editH, i: e.target.value })} className="flex-1 min-w-0 h-7 px-1 text-xs border border-slate-300 rounded" />
                            <span className="text-slate-400">–</span>
                            <input type="time" value={editH.f} onChange={e => setEditH({ ...editH, f: e.target.value })} className="flex-1 min-w-0 h-7 px-1 text-xs border border-slate-300 rounded" />
                          </div>
                          {/* Horarios más usados */}
                          <div className="grid grid-cols-2 gap-1">
                            {HORARIOS_RAPIDOS.map(r => {
                              const sel = editH.i === r.i && editH.f === r.f;
                              return (
                                <button key={`${r.i}-${r.f}`} type="button" onClick={() => setEditH({ ...editH, i: r.i, f: r.f })}
                                  className={`h-6 rounded-md border text-[10px] font-bold ${sel ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'}`}
                                  title={r.nota}>{r.i}–{r.f}{r.nota ? ' ·' : ''}{r.nota ? <span className="font-semibold"> {r.nota}</span> : null}</button>
                              );
                            })}
                          </div>
                          <p className="text-[9px] text-slate-400 leading-tight">O escriba otro horario arriba. Si termina antes de empezar, pasa de medianoche; mismo inicio y fin = 24 h.</p>
                          <div className="grid grid-cols-2 gap-1">
                            <button type="button" onClick={() => ponerHorario(planta, i, { i: editH.i, f: editH.f })} className="h-7 rounded-lg bg-[#324354] text-white text-[10px] font-bold">Guardar</button>
                            <button type="button" onClick={() => ponerHorario(planta, i, 'NO')} className="h-7 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold">No trabaja</button>
                            <button type="button" onClick={() => ponerHorario(planta, i, { i: editH.i, f: editH.f }, true)}
                              className="col-span-2 h-7 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-[10px] font-bold">Guardar de lunes a sábado</button>
                            <button type="button" onClick={() => ponerHorario(planta, i, null)} className="col-span-2 h-6 text-[10px] font-semibold text-slate-400 hover:text-[#d14747]">{DEFECTO_PLANTA[planta] ? "Volver al horario por defecto" : "Quitar"}</button>
                          </div>
                        </div>
                        </>,
                        document.body
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Próxima semana: distribución prevista del día elegido */}
      {etapaH === 'proxima' && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
          <span className="font-black text-[#324354] mr-1">Distribución prevista:</span>
          <div className="flex bg-slate-100 rounded-lg p-0.5 mr-1">
            {DIAS.map((d, k) => (
              <button key={d} type="button" onClick={() => setDiaPrevisto(k)}
                className={`h-6 px-2 rounded-md text-[10px] font-bold ${diaPrevisto === k ? 'bg-[#324354] text-white shadow' : 'text-slate-600 hover:bg-slate-200'}`}>
                {d.slice(0, 3)} {fechasH[k].getDate()}
              </button>
            ))}
          </div>
          {!(filas[iso(semanas.proxima)] || []).some(x => x.dias.some(Boolean)) ? (
            <span className="font-semibold text-amber-700">La próxima semana no tiene turnos de técnicos: póngalos arriba (o "Copiar semana actual") para ver la distribución.</span>
          ) : !previsto.listo ? (
            <span className="font-semibold text-amber-700">Ninguna planta trabaja ese día.</span>
          ) : Object.keys(previsto.res).length === 0 ? (
            <span className="font-semibold text-slate-500">Nadie tiene turno ese día.</span>
          ) : (
            Object.entries(previsto.res).sort((a, b) => a[1].modalidad.localeCompare(b[1].modalidad)).map(([id, r]) => (
              <span key={id} className={`px-2 py-0.5 rounded-md border font-bold ${COLOR_MOD[r.modalidad]}`} title={`${NOMBRE_MOD[r.modalidad]} · comparado con ${r.plantas?.join(", ") || "todas las plantas"}`}>
                {(technicians.find(t => t.id === Number(id))?.name || String(id)).split(' ').slice(0, 2).join(' ')}: {CORTO_MOD[r.modalidad]}{textoPct(r.modalidad, r.pct)}
              </span>
            ))
          )}
        </div>
      )}

      {/* Resultado de hoy */}
      {etapaH === 'actual' && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px] relative">
          <span className="font-black text-[#324354] mr-1">Distribución de hoy ({DIAS[hoyIdx].toLowerCase()}):</span>
          {!ubicacion.listo ? (
            <span className="font-semibold text-amber-700">Ponga el horario de hoy de al menos una planta para que la cuadrilla se ubique sola.</span>
          ) : (
            <>
              {Object.entries(ubicacion.res).sort((a, b) => a[1].modalidad.localeCompare(b[1].modalidad)).map(([id, r]) => (
                <span key={id} className={`px-2 py-0.5 rounded-md border font-bold ${COLOR_MOD[r.modalidad]}`} title={`${NOMBRE_MOD[r.modalidad]} · comparado con ${r.plantas?.join(", ") || "todas las plantas"}`}>
                  {(technicians.find(t => t.id === Number(id))?.name || String(id)).split(' ').slice(0, 2).join(' ')}: {CORTO_MOD[r.modalidad]}{textoPct(r.modalidad, r.pct)}
                </span>
              ))}
              {reubicando && <Loader2 size={13} className="animate-spin text-slate-400" />}
              {avisoReubicacion && <span className={`font-semibold ${avisoReubicacion.startsWith('No') ? 'text-[#d14747]' : 'text-emerald-700'}`}>{avisoReubicacion}</span>}
            </>
          )}
        </div>
      )}
    </section>
    </>}
    </>
  );
}

// ── Editor del catálogo de turnos (agregar, editar, eliminar) ──
type FilaEdit = { codigo: string; original?: string; inicio: string; fin: string; color: string; letraBlanca: boolean };
const partir = (h: string) => { const m = h.match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/); return m ? [m[1].padStart(5, '0'), m[2].padStart(5, '0')] : ['06:00', '14:00']; };

function EditorTurnos({ turnos, userEmail, enUso, onClose, onGuardado }: {
  turnos: TurnoMant[]; userEmail?: string; enUso: (codigo: string) => boolean;
  onClose: () => void; onGuardado: (l: TurnoMant[]) => void;
}) {
  const [lista, setLista] = useState<FilaEdit[]>(() => turnos.map(t => {
    const [inicio, fin] = partir(t.horario);
    return { codigo: t.codigo, original: t.codigo, inicio, fin, color: t.color, letraBlanca: (t.texto || '').toLowerCase() === '#ffffff' };
  }));
  const [borrados, setBorrados] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, guardando]);

  const set = (i: number, c: Partial<FilaEdit>) => setLista(l => l.map((x, j) => (j === i ? { ...x, ...c } : x)));
  const agregar = () => {
    const usados = new Set(lista.map(x => x.codigo.toUpperCase()));
    let n = 1; while (usados.has(`T${n}`)) n++;
    setLista(l => [...l, { codigo: `T${n}`, inicio: '06:00', fin: '14:00', color: '#E0F2FE', letraBlanca: false }]);
  };
  const quitar = (i: number) => {
    const x = lista[i];
    if (x.original && enUso(x.original)) { setError(`${x.original} está puesto en los turnos de esta semana o la próxima: cámbielo a los técnicos antes de eliminarlo.`); return; }
    if (x.original) setBorrados(b => [...b, x.original!]);
    setLista(l => l.filter((_, j) => j !== i));
    setError(null);
  };

  const guardar = async () => {
    setError(null);
    const cods = lista.map(x => x.codigo.trim().toUpperCase());
    if (cods.some(c => !c)) { setError('Todos los turnos necesitan un código.'); return; }
    if (cods.some(c => c === 'D' || c === 'V')) { setError('D y V están reservados para Descanso y Vacaciones.'); return; }
    if (new Set(cods).size !== cods.length) { setError('Hay códigos repetidos.'); return; }
    if (lista.some(x => !/^\d{2}:\d{2}$/.test(x.inicio) || !/^\d{2}:\d{2}$/.test(x.fin))) { setError('Revise las horas de inicio y fin.'); return; }
    // Un código renombrado que ya está puesto en los turnos dejaría esas celdas sin horario
    const renombrado = lista.find(x => x.original && x.original !== x.codigo.trim().toUpperCase() && enUso(x.original));
    if (renombrado) { setError(`${renombrado.original} está puesto en los turnos de esta semana o la próxima: no se puede cambiar su código (sí su horario y color).`); return; }
    setGuardando(true);
    const ahora = new Date().toISOString();
    const filas = lista.map((x, k) => ({
      codigo: x.codigo.trim().toUpperCase(), inicio: x.inicio, fin: x.fin, color: x.color,
      texto: x.letraBlanca ? '#ffffff' : null, orden: k + 1, actualizado_por: userEmail || null, actualizado_at: ahora,
    }));
    const quitarCods = [...borrados, ...lista.filter(x => x.original && x.original !== x.codigo.trim().toUpperCase()).map(x => x.original!)]
      .filter(c => !filas.some(f => f.codigo === c));
    const up = await supabase.from('mant_turnos_catalogo').upsert(filas, { onConflict: 'codigo' });
    let err = up.error;
    if (!err && quitarCods.length) err = (await supabase.from('mant_turnos_catalogo').delete().in('codigo', quitarCods)).error;
    setGuardando(false);
    if (err) {
      setError(/mant_turnos_catalogo|relation|schema cache/i.test(err.message) ? 'Falta ejecutar mant_turnos_catalogo.sql en Supabase.' : `No se guardó: ${err.message}`);
      return;
    }
    onGuardado(filas.map(f => ({ codigo: f.codigo, horario: `${f.inicio} – ${f.fin}`, color: f.color, texto: f.texto || undefined })));
  };

  return createPortal(
    <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
      onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onClose(); }}>
      <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-2xl max-h-[94vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 p-4 border-b border-[#e2ded5]">
          <div>
            <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">Configuración</span>
            <h3 className="text-xl font-black text-[#324354] mt-1">Turnos de mantenimiento</h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600" title="Cerrar"><X size={18} /></button>
        </div>
        <div className="p-4 space-y-2 overflow-y-auto">
          <p className="text-[11px] text-slate-500">Si la hora de fin es menor que la de inicio, el turno pasa de medianoche (p. ej. 22:10 – 05:30). Los cambios de horario se aplican a la ubicación de la cuadrilla y a la asignación de preventivos.</p>
          <div className="grid grid-cols-[70px_1fr_1fr_44px_70px_28px] gap-1.5 items-center text-[10px] font-black uppercase text-slate-500 px-1">
            <span>Código</span><span>Inicio</span><span>Fin</span><span>Color</span><span>Letra</span><span />
          </div>
          {lista.map((x, i) => (
            <div key={i} className="grid grid-cols-[70px_1fr_1fr_44px_70px_28px] gap-1.5 items-center">
              <input value={x.codigo} onChange={e => set(i, { codigo: e.target.value.toUpperCase().slice(0, 6) })}
                className="h-8 px-2 rounded-lg border border-gray-300 text-xs font-black text-center outline-none focus:ring-2 focus:ring-[#324354]/20"
                style={{ background: x.color, color: x.letraBlanca ? '#ffffff' : '#1f2937' }} />
              <input type="time" value={x.inicio} onChange={e => set(i, { inicio: e.target.value })} className="h-8 px-2 rounded-lg border border-gray-300 text-xs font-bold" />
              <input type="time" value={x.fin} onChange={e => set(i, { fin: e.target.value })} className="h-8 px-2 rounded-lg border border-gray-300 text-xs font-bold" />
              <input type="color" value={x.color} onChange={e => set(i, { color: e.target.value })} className="h-8 w-full rounded-lg border border-gray-300 cursor-pointer" title="Color del turno" />
              <button type="button" onClick={() => set(i, { letraBlanca: !x.letraBlanca })} title="Color de la letra"
                className={`h-8 rounded-lg border text-[10px] font-black ${x.letraBlanca ? 'bg-[#324354] text-white border-[#324354]' : 'bg-white text-[#324354] border-gray-300'}`}>
                {x.letraBlanca ? 'Blanca' : 'Oscura'}
              </button>
              <button type="button" onClick={() => quitar(i)} title="Eliminar turno" className="h-8 flex items-center justify-center text-slate-400 hover:text-[#d14747]"><Trash2 size={14} /></button>
            </div>
          ))}
          <button type="button" onClick={agregar} className="h-8 px-3 rounded-lg border border-dashed border-[#324354] text-[#324354] text-xs font-bold flex items-center gap-1.5 hover:bg-[#F6F3EE]">
            <Plus size={14} /> Agregar turno
          </button>
          {error && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#d14747] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              <AlertTriangle size={14} className="shrink-0" /> {error}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 p-3 bg-[#F6F3EE] border-t border-[#e2ded5]">
          <button type="button" onClick={onClose} disabled={guardando} className="h-9 px-4 rounded-lg bg-white border border-[#e2ded5] text-slate-600 text-xs font-bold">Cancelar</button>
          <button type="button" onClick={() => void guardar()} disabled={guardando}
            className="h-9 px-4 rounded-lg bg-[#324354] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
            {guardando && <Loader2 size={13} className="animate-spin" />} Guardar turnos
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
