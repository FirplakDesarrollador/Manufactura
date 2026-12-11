'use client';

// Gestor de Mantenimiento → Indicadores (02/12/2026), con la misma dinámica del tablero de Sistema de Producción:
// filtros Año → Mes → Semana → Día, tarjetas (periodo, hoy, semana, mes, año), cumplimiento por mes y seguimiento
// semanal / diario, y barras por tipo de orden, por planta y por técnico que filtran todo con un clic.
//
// Cumplimiento = órdenes cerradas a tiempo ÷ órdenes programadas (fecha programada en el periodo y hasta hoy). A tiempo:
// cerrada antes de las 6:00 a. m. del día siguiente a su fecha programada (igual que la pestaña Novedades).

import React, { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, LabelList, ReferenceLine } from 'recharts';
import { Loader2, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import FiltroPbi from '@/components/calidad/FiltroPbi';
import { semanaDe } from '@/lib/sistema-produccion/cumplimiento';
import { plantaSP } from '@/lib/sistema-produccion/ejecuciones';

const LIM_SUP = 80, LIM_INF = 60;
const C_VERDE = '#59a96a', C_AMAR = '#deb841', C_ROJO = '#d14747', C_META = '#3b8f50';
const color = (v: number | null | undefined) => (v == null ? '#cbd5e1' : v >= LIM_SUP ? C_VERDE : v >= LIM_INF ? C_AMAR : C_ROJO);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const CERRADAS = ['Completado', 'Resuelta', 'Cerrada', 'cerrada'];
const norm = (s: unknown) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const pct = (v: number | null | undefined) => (v == null ? '—' : `${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`);
const hoyCol = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
const sumarDia = (iso: string) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);

type Tipo = 'Preventivo' | 'Correctivo' | 'TPM';
type Obs = { id: number; codigo: string; titulo: string; maquina: string; fecha: string; semana: string; mes: string; anio: string; tipo: Tipo; planta: string; tecnico: string; ok: 0 | 1; estado: string; cierre: string | null; hProg: number; hEjec: number };
type Gran = 'mes' | 'semana' | 'dia';

function resumir(l: Obs[]) {
  const n = l.length, ok = l.reduce((s, o) => s + o.ok, 0);
  return { n, ok, valor: n ? Math.round((ok / n) * 1000) / 10 : null, hProg: Math.round(l.reduce((s, o) => s + o.hProg, 0) * 10) / 10, hEjec: Math.round(l.reduce((s, o) => s + o.hEjec, 0) * 10) / 10 };
}

const Tip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-md p-2.5 text-[11px] min-w-[180px] space-y-0.5">
      <p className="font-black text-slate-800 capitalize mb-1">{d.titulo || d.nombre}</p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">Cumplimiento</span><span className="font-black" style={{ color: color(d.valor) }}>{pct(d.valor)}</span></p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">A tiempo / programadas</span><span className="font-black">{d.ok} / {d.n}</span></p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">Horas ejec. / prog.</span><span className="font-black">{d.hEjec} / {d.hProg}</span></p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">Límites</span><span className="font-black">sup. {LIM_SUP} % · inf. {LIM_INF} %</span></p>
    </div>
  );
};

// Datos en memoria mientras la página esté abierta: al volver a la pestaña se muestran de una vez (y se refrescan por detrás)
let cacheIndicadores: { obs: Obs[]; bolsa: Set<string> } | null = null;

export default function IndicadoresMantenimiento() {
  const [obs, setObs] = useState<Obs[]>(() => cacheIndicadores?.obs || []);
  const [cargando, setCargando] = useState(!cacheIndicadores);
  const [error, setError] = useState<string | null>(null);
  const [conBolsa, setConBolsa] = useState(false);
  const [bolsaIds, setBolsaIds] = useState<Set<string>>(() => cacheIndicadores?.bolsa || new Set());
  const hoy = hoyCol();
  const anioActual = hoy.slice(0, 4);
  const [anios, setAnios] = useState<string[]>([anioActual]);
  const [meses, setMeses] = useState<string[]>([]);
  const [semanas, setSemanas] = useState<string[]>([]);
  const [dias, setDias] = useState<string[]>([]);
  const [selTipo, setSelTipo] = useState<string | null>(null);
  const [selPlanta, setSelPlanta] = useState<string | null>(null);
  const [selTec, setSelTec] = useState<string | null>(null);
  const [selCol, setSelCol] = useState<{ gran: Gran; key: string } | null>(null);
  const [granSeg, setGranSeg] = useState<'semana' | 'dia'>('semana');
  // Detalle de órdenes: filtros sobre la tabla
  const [detRes, setDetRes] = useState<'todas' | 'tiempo' | 'tarde' | 'abiertas'>('todas');
  const [detEstado, setDetEstado] = useState('');
  const [detBuscar, setDetBuscar] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const cols = 'id, codigo, tipo_orden, titulo, maquina, planta, id_tecnico, tecnico_nombre, estado, fecha_programada, fecha_cierre, duracion_estimada_min, tiempo_ejecucion_min, duracion_real_min';
        const filas: any[] = [];
        for (let i = 0; ; i += 1000) {
          const { data, error: e } = await supabase.from('mantenimiento_ordenes').select(cols).not('fecha_programada', 'is', null).lte('fecha_programada', hoy).order('id').range(i, i + 999);
          if (e) throw new Error(e.message);
          filas.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        const { data: tecs } = await supabase.from('mantenimiento_tecnicos').select('id, nombre');
        const techs = (tecs || []) as { id: number; nombre: string }[];
        const nombreTec = (o: any) => {
          const t = (o.id_tecnico && techs.find(x => x.id === o.id_tecnico)) || techs.find(x => norm(x.nombre) === norm(o.tecnico_nombre));
          if (t) return t.nombre;
          return !o.tecnico_nombre || ['sin asignar', 'por asignar'].includes(norm(o.tecnico_nombre)) ? 'Sin técnico' : String(o.tecnico_nombre);
        };
        // Bolsa de órdenes acumuladas a nombre de Héctor (pendientes de depurar): fuera por defecto
        const bolsa = new Set<string>();
        const lista: Obs[] = filas.filter(o => o.estado !== 'Cancelada').map(o => {
          const f = String(o.fecha_programada).slice(0, 10);
          const cierre = o.fecha_cierre ? String(o.fecha_cierre).replace(' ', 'T').slice(0, 16) : null;
          const ok: 0 | 1 = CERRADAS.includes(o.estado) && (!cierre || cierre < `${sumarDia(f)}T06:00`) ? 1 : 0;
          const codigo = o.codigo || `#${o.id}`;
          const tipo: Tipo = /^PREV/i.test(codigo) || /PREVENT/i.test(o.tipo_orden || '') ? 'Preventivo' : /^(TPM|TFA)/i.test(codigo) ? 'TPM' : 'Correctivo';
          const crudo = String(o.planta || '').split(',')[0].trim();
          const tecnico = nombreTec(o);
          if (o.id_tecnico === 20 || /^hector jose chinchilla/.test(norm(tecnico))) bolsa.add(codigo);
          return {
            id: o.id, codigo, titulo: o.titulo || '', maquina: o.maquina || '', fecha: f, semana: semanaDe(f).clave, mes: f.slice(0, 7), anio: f.slice(0, 4),
            tipo, planta: plantaSP(crudo) || crudo || 'Sin planta', tecnico, ok, estado: o.estado || '', cierre,
            hProg: (Number(o.duracion_estimada_min) || 0) / 60, hEjec: (Number(o.tiempo_ejecucion_min ?? o.duracion_real_min) || 0) / 60,
          };
        });
        cacheIndicadores = { obs: lista, bolsa };
        setBolsaIds(bolsa);
        setObs(lista);
      } catch (e: any) {
        setError(e?.message || String(e));
      } finally {
        setCargando(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const base = useMemo(() => (conBolsa ? obs : obs.filter(o => !bolsaIds.has(o.codigo))), [obs, conBolsa, bolsaIds]);
  const pasaPeriodo = (o: Obs) => (!anios.length || anios.includes(o.anio)) && (!meses.length || meses.includes(o.mes.slice(5))) && (!semanas.length || semanas.includes(o.semana)) && (!dias.length || dias.includes(o.fecha));
  const pasaCol = (o: Obs) => !selCol || (selCol.gran === 'mes' ? o.mes : selCol.gran === 'semana' ? o.semana : o.fecha) === selCol.key;
  const cruce = (o: Obs, sin?: 'tipo' | 'planta' | 'tec') => (sin === 'tipo' || !selTipo || o.tipo === selTipo) && (sin === 'planta' || !selPlanta || o.planta === selPlanta) && (sin === 'tec' || !selTec || o.tecnico === selTec);

  // Opciones de filtros
  const aniosOp = useMemo(() => [...new Set(base.map(o => o.anio))].sort().reverse(), [base]);
  const mesesOp = useMemo(() => [...new Set(base.filter(o => !anios.length || anios.includes(o.anio)).map(o => o.mes.slice(5)))].sort(), [base, anios]);
  const semanasOp = useMemo(() => [...new Set(base.filter(o => (!anios.length || anios.includes(o.anio)) && (!meses.length || meses.includes(o.mes.slice(5)))).map(o => o.semana))].sort(), [base, anios, meses]);
  const diasOp = useMemo(() => [...new Set(base.filter(o => (!anios.length || anios.includes(o.anio)) && (!meses.length || meses.includes(o.mes.slice(5))) && (!semanas.length || semanas.includes(o.semana))).map(o => o.fecha))].sort(), [base, anios, meses, semanas]);

  const periodo = useMemo(() => base.filter(pasaPeriodo), [base, anios, meses, semanas, dias]); // eslint-disable-line react-hooks/exhaustive-deps
  const general = useMemo(() => resumir(periodo.filter(o => cruce(o) && pasaCol(o))), [periodo, selTipo, selPlanta, selTec, selCol]); // eslint-disable-line react-hooks/exhaustive-deps
  const kpis = useMemo(() => {
    const c = base.filter(o => cruce(o));
    const sHoy = semanaDe(hoy).clave;
    return [
      { t: 'Hoy', ...resumir(c.filter(o => o.fecha === hoy)) },
      { t: `Semana ${Number(sHoy.slice(6))}`, ...resumir(c.filter(o => o.semana === sHoy)) },
      { t: MESES[Number(hoy.slice(5, 7)) - 1], ...resumir(c.filter(o => o.mes === hoy.slice(0, 7))) },
      { t: `Acumulado ${anioActual}`, ...resumir(c.filter(o => o.anio === anioActual)) },
    ];
  }, [base, selTipo, selPlanta, selTec, hoy]); // eslint-disable-line react-hooks/exhaustive-deps

  const columnas = (gran: Gran) => {
    const m = new Map<string, Obs[]>();
    periodo.filter(o => cruce(o)).forEach(o => { const k = gran === 'mes' ? o.mes : gran === 'semana' ? o.semana : o.fecha; (m.get(k) || m.set(k, []).get(k)!).push(o); });
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, l]) => ({
      key, ...resumir(l),
      label: gran === 'mes' ? MESES[Number(key.slice(5)) - 1].slice(0, 3) : gran === 'semana' ? `S${Number(key.slice(6))}` : `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`,
      titulo: gran === 'mes' ? `${MESES[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}` : gran === 'semana' ? `Semana ${Number(key.slice(6))} · ${key.slice(0, 4)}` : key.split('-').reverse().join('/'),
    }));
  };
  const colsMes = useMemo(() => columnas('mes'), [periodo, selTipo, selPlanta, selTec]); // eslint-disable-line react-hooks/exhaustive-deps
  const colsSeg = useMemo(() => {
    const mesElegido = selCol?.gran === 'mes' ? selCol.key : null;
    return columnas(granSeg).filter(c => !mesElegido || (granSeg === 'semana' ? periodo.some(o => o.semana === c.key && o.mes === mesElegido) : c.key.startsWith(mesElegido)));
  }, [periodo, selTipo, selPlanta, selTec, granSeg, selCol]); // eslint-disable-line react-hooks/exhaustive-deps

  const categoria = (campo: 'tipo' | 'planta' | 'tecnico', sin: 'tipo' | 'planta' | 'tec') => {
    const m = new Map<string, Obs[]>();
    periodo.filter(o => cruce(o, sin) && pasaCol(o)).forEach(o => { const k = o[campo]; (m.get(k) || m.set(k, []).get(k)!).push(o); });
    return [...m.entries()].map(([k, l]) => ({ key: k, nombre: k, ...resumir(l) })).sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1) || b.n - a.n);
  };
  const porTipo = useMemo(() => categoria('tipo', 'tipo'), [periodo, selPlanta, selTec, selCol]); // eslint-disable-line react-hooks/exhaustive-deps
  const porPlanta = useMemo(() => categoria('planta', 'planta'), [periodo, selTipo, selTec, selCol]); // eslint-disable-line react-hooks/exhaustive-deps
  const porTec = useMemo(() => categoria('tecnico', 'tec'), [periodo, selTipo, selPlanta, selCol]); // eslint-disable-line react-hooks/exhaustive-deps
  const resultado = (o: Obs): 'tiempo' | 'tarde' | 'abiertas' => (o.ok ? 'tiempo' : CERRADAS.includes(o.estado) ? 'tarde' : 'abiertas');
  const detalleBase = useMemo(() => periodo.filter(o => cruce(o) && pasaCol(o)).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.codigo.localeCompare(b.codigo)), [periodo, selTipo, selPlanta, selTec, selCol]); // eslint-disable-line react-hooks/exhaustive-deps
  const conteoRes = useMemo(() => {
    const c = { todas: detalleBase.length, tiempo: 0, tarde: 0, abiertas: 0 };
    detalleBase.forEach(o => { c[resultado(o)]++; });
    return c;
  }, [detalleBase]); // eslint-disable-line react-hooks/exhaustive-deps
  const estadosOp = useMemo(() => [...new Set(detalleBase.map(o => o.estado || 'Sin estado'))].sort(), [detalleBase]);
  const detalle = useMemo(() => {
    const q = norm(detBuscar);
    return detalleBase.filter(o => (detRes === 'todas' || resultado(o) === detRes) && (!detEstado || (o.estado || 'Sin estado') === detEstado)
      && (!q || norm(`${o.codigo} ${o.titulo} ${o.maquina} ${o.tecnico} ${o.planta}`).includes(q)));
  }, [detalleBase, detRes, detEstado, detBuscar]); // eslint-disable-line react-hooks/exhaustive-deps
  const fmtCierre = (c: string | null) => (c ? `${c.slice(8, 10)}/${c.slice(5, 7)} ${c.slice(11, 16)}`.trim() : '—');

  const chips = [
    selCol && { t: selCol.gran === 'mes' ? colsMes.find(c => c.key === selCol.key)?.titulo || selCol.key : selCol.key, q: () => setSelCol(null) },
    selTipo && { t: selTipo, q: () => setSelTipo(null) },
    selPlanta && { t: selPlanta, q: () => setSelPlanta(null) },
    selTec && { t: selTec, q: () => setSelTec(null) },
  ].filter(Boolean) as { t: string; q: () => void }[];
  const sufijo = [selTipo, selPlanta, selTec].filter(Boolean).join(' · ');

  const graficaTiempo = (cols: ReturnType<typeof columnas>, gran: Gran) => (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={cols} margin={{ top: 22, right: 4, left: 54, bottom: 0 }} style={{ cursor: 'pointer' }}
        onClick={(e: any) => { const c = cols[Number(e?.activeIndex)]; if (!c) return; setSelCol(p => (p && p.gran === gran && p.key === c.key ? null : { gran, key: c.key })); }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
        <XAxis dataKey="label" tick={{ fontSize: cols.length > 24 ? 8 : 10 }} interval={cols.length > 40 ? 'preserveStartEnd' : 0} />
        <YAxis tick={{ fontSize: 9 }} width={32} domain={[0, 100]} tickFormatter={v => `${v}%`} />
        <Tooltip content={<Tip />} cursor={{ fill: '#f1f5f9' }} />
        <ReferenceLine y={LIM_SUP} stroke={C_META} strokeDasharray="4 4" strokeWidth={1.5} label={{ value: `Sup. ${LIM_SUP}%`, position: 'left', offset: 34, fill: C_META, fontSize: 9, fontWeight: 800 }} />
        <ReferenceLine y={LIM_INF} stroke={C_ROJO} strokeDasharray="4 4" strokeWidth={1.5} label={{ value: `Inf. ${LIM_INF}%`, position: 'left', offset: 34, fill: C_ROJO, fontSize: 9, fontWeight: 800 }} />
        <Bar dataKey="valor" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={48}>
          {cols.map(c => <Cell key={c.key} fill={color(c.valor)} fillOpacity={selCol && selCol.gran === gran && selCol.key !== c.key ? 0.3 : 1} />)}
          <LabelList dataKey="valor" position="top" content={(p: any) => p.value == null ? null : <text x={p.x + p.width / 2} y={p.y - 5} textAnchor="middle" fontSize={cols.length > 20 ? 8 : 10} fontWeight={800} fill="#334155">{Number(p.value).toFixed(cols.length > 20 ? 0 : 1)}</text>} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
  const barras = (datos: { key: string; nombre: string; valor: number | null }[], sel: string | null, set: (k: string | null) => void, ancho: number) => (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={datos} layout="vertical" margin={{ top: 4, right: 44, left: 4, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 9 }} tickFormatter={v => `${v}%`} />
        <YAxis type="category" dataKey="nombre" width={ancho} tick={{ fontSize: 10, fill: '#334155' }} interval={0} />
        <Tooltip content={<Tip />} cursor={{ fill: '#f1f5f9' }} />
        <ReferenceLine x={LIM_SUP} stroke={C_META} strokeDasharray="4 4" strokeWidth={1.5} />
        <ReferenceLine x={LIM_INF} stroke={C_ROJO} strokeDasharray="4 4" strokeWidth={1.5} />
        <Bar dataKey="valor" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} cursor="pointer" onClick={(d: any) => { const k = d?.payload?.key ?? d?.key; if (k) set(sel === k ? null : k); }}>
          {datos.map(d => <Cell key={d.key} fill={color(d.valor)} fillOpacity={sel && sel !== d.key ? 0.3 : 1} />)}
          <LabelList dataKey="valor" position="right" formatter={(v: any) => (v == null ? '' : `${Number(v).toFixed(1)}%`)} style={{ fontSize: 10, fontWeight: 800, fill: '#334155' }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  if (cargando) return <div className="py-20 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-slate-400" /></div>;
  if (error) return <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3 py-2 text-xs font-bold">No se pudieron leer las órdenes: {error}</div>;

  return (
    <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-3">
      {/* Encabezado: título y filtros */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-[#324354]">Cumplimiento de Mantenimiento</h2>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mt-1 cursor-pointer" title="Órdenes acumuladas a nombre de Héctor Chinchilla pendientes de depurar">
            <input type="checkbox" checked={conBolsa} onChange={e => setConBolsa(e.target.checked)} className="accent-[#324354]" />
            Incluir la bolsa de órdenes acumuladas de Héctor ({bolsaIds.size})
          </label>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <FiltroPbi compacto titulo="Año" seleccion={anios} opciones={aniosOp.map(a => ({ value: a, label: a }))} onChange={v => { setAnios(v); setMeses([]); setSemanas([]); setDias([]); setSelCol(null); }} onBorrar={() => setAnios([])} puedeBorrar={anios.length > 0} />
          <FiltroPbi compacto titulo="Mes" seleccion={meses} opciones={mesesOp.map(m => ({ value: m, label: MESES[Number(m) - 1] }))} onChange={v => { setMeses(v); setSemanas([]); setDias([]); setSelCol(null); }} onBorrar={() => setMeses([])} puedeBorrar={meses.length > 0} />
          <FiltroPbi compacto titulo="Semana" seleccion={semanas} opciones={semanasOp.map(s => ({ value: s, label: `Semana ${Number(s.slice(6))}` }))} onChange={v => { setSemanas(v); setDias([]); setSelCol(null); }} onBorrar={() => setSemanas([])} puedeBorrar={semanas.length > 0} />
          <FiltroPbi compacto titulo="Día" seleccion={dias} opciones={diasOp.map(d => ({ value: d, label: d.split('-').reverse().slice(0, 2).join('/') }))} onChange={v => { setDias(v); setSelCol(null); }} onBorrar={() => setDias([])} puedeBorrar={dias.length > 0} />
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">Filtrando por:</span>
          {chips.map(c => <button key={c.t} onClick={c.q} className="h-6 px-2.5 rounded-full bg-[#324354] text-white font-bold flex items-center gap-1">{c.t} ✕</button>)}
          <button onClick={() => { setSelCol(null); setSelTipo(null); setSelPlanta(null); setSelTec(null); }} className="font-bold text-[#324354] underline">Quitar todo</button>
        </div>
      )}

      {/* Tarjetas */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#e2ded5] px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase text-slate-500 truncate">Cumplimiento {sufijo ? `· ${sufijo}` : ''}</span>
            <span className="text-[8px] font-black px-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">Sup. 80% · Inf. 60%</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-black leading-tight" style={{ color: color(general.valor) }}>{pct(general.valor)}</span>
            <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{general.ok} de {general.n} a tiempo</span>
          </div>
        </div>
        {kpis.map(k => (
          <div key={k.t} className="rounded-xl border border-[#e2ded5] px-3 py-2 shadow-2xs" title={`${k.ok} a tiempo de ${k.n} programadas · ${k.hEjec} h ejecutadas de ${k.hProg} h`}>
            <span className="text-[10px] font-black uppercase text-slate-500 capitalize">{k.t}</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-black leading-tight" style={{ color: color(k.valor) }}>{pct(k.valor)}</span>
              <span className="text-[8px] font-bold text-slate-400">{k.ok}/{k.n}</span>
            </div>
          </div>
        ))}
      </div>

      {/* En el tiempo */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-3">
        <div className="bg-white rounded-xl p-3 shadow-xs border border-slate-200">
          <h3 className="text-xs sm:text-sm font-black text-slate-800 mb-1.5">Cumplimiento {sufijo || 'Mantenimiento'} por Mes</h3>
          <div className="h-[260px]">{colsMes.length ? graficaTiempo(colsMes, 'mes') : <p className="text-xs text-slate-400 font-bold">Sin datos</p>}</div>
        </div>
        <div className="bg-white rounded-xl p-3 shadow-xs border border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 truncate">Seguimiento {granSeg === 'dia' ? 'Diario' : 'Semanal'} {sufijo || 'Mantenimiento'}{selCol?.gran === 'mes' ? ` · ${colsMes.find(c => c.key === selCol.key)?.titulo || ''}` : ''}</h3>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold shrink-0">
              {(['dia', 'semana'] as const).map(g => <button key={g} onClick={() => setGranSeg(g)} className={`px-2.5 py-0.5 rounded-md ${granSeg === g ? 'bg-[#324354] text-white' : 'text-slate-600'}`}>{g === 'dia' ? 'Diario' : 'Semanal'}</button>)}
            </div>
          </div>
          <div className="h-[260px]">{colsSeg.length ? graficaTiempo(colsSeg, granSeg) : <p className="text-xs text-slate-400 font-bold">Sin datos</p>}</div>
        </div>
      </div>

      {/* Por categoría */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {[
          { t: 'Cumplimiento por Tipo de Orden', d: porTipo, s: selTipo, f: setSelTipo, a: 90 },
          { t: 'Cumplimiento por Planta', d: porPlanta, s: selPlanta, f: setSelPlanta, a: 70 },
          { t: 'Cumplimiento por Técnico', d: porTec, s: selTec, f: setSelTec, a: 170 },
        ].map(g => (
          <div key={g.t} className="bg-white rounded-xl p-3 shadow-xs border border-slate-200">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 mb-1.5">{g.t}</h3>
            <div className="h-[260px] overflow-y-auto">
              <div style={{ height: `max(100%, ${g.d.length * 30 + 30}px)` }}>{barras(g.d, g.s, g.f, g.a)}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Detalle de órdenes con filtros sobre la tabla */}
      <div className="bg-white rounded-xl p-3 shadow-xs border border-slate-200">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h3 className="text-xs sm:text-sm font-black text-slate-800 mr-1">Detalle de órdenes programadas ({detalle.length})</h3>
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
            {([['todas', 'Todas'], ['tiempo', 'Completadas a tiempo'], ['tarde', 'Cerradas tarde'], ['abiertas', 'Sin cerrar']] as const).map(([k, t]) => (
              <button key={k} onClick={() => setDetRes(k)} className={`h-6 px-2.5 rounded-md whitespace-nowrap ${detRes === k ? 'bg-[#324354] text-white' : 'text-slate-600 hover:bg-slate-200'}`}>{t} ({conteoRes[k]})</button>
            ))}
          </div>
          <select value={detEstado} onChange={e => setDetEstado(e.target.value)} className="h-7 px-2 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-[#324354]" title="Estado de la orden">
            <option value="">Estado: todos</option>
            {estadosOp.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
          <div className="relative flex-1 min-w-[180px] max-w-[320px]">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={detBuscar} onChange={e => setDetBuscar(e.target.value)} placeholder="Buscar orden, título, máquina o técnico" className="w-full h-7 pl-7 pr-2 rounded-lg border border-slate-300 text-[11px] outline-none focus:border-[#324354]" />
          </div>
          {(detRes !== 'todas' || detEstado || detBuscar) && <button onClick={() => { setDetRes('todas'); setDetEstado(''); setDetBuscar(''); }} className="h-7 px-2.5 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-600 hover:bg-slate-50">Limpiar</button>}
        </div>
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-[11px]">
            <thead className="sticky top-0"><tr className="bg-[#324354] text-white">
              {['Fecha', 'Orden', 'Tipo', 'Técnico', 'Planta', 'Título', 'Máquina', 'Cierre', 'H. ejec.', 'Estado'].map(h => <th key={h} className="px-2 py-1.5 text-left font-black whitespace-nowrap">{h}</th>)}
            </tr></thead>
            <tbody>
              {detalle.slice(0, 500).map(o => {
                const r = resultado(o);
                return (
                  <tr key={o.id} className="border-b border-slate-100">
                    <td className="px-2 py-1 whitespace-nowrap">{o.fecha.split('-').reverse().join('/')}</td>
                    <td className="px-2 py-1 font-black text-[#324354] whitespace-nowrap">{o.codigo}</td>
                    <td className="px-2 py-1">{o.tipo}</td>
                    <td className="px-2 py-1 whitespace-nowrap font-bold">{o.tecnico}</td>
                    <td className="px-2 py-1">{o.planta}</td>
                    <td className="px-2 py-1 min-w-[220px]">{o.titulo}</td>
                    <td className="px-2 py-1 min-w-[140px] text-slate-600">{o.maquina}</td>
                    <td className="px-2 py-1 whitespace-nowrap text-slate-600">{fmtCierre(o.cierre)}</td>
                    <td className="px-2 py-1 whitespace-nowrap text-right">{o.hEjec ? o.hEjec.toFixed(1) : '—'}</td>
                    <td className="px-2 py-1 whitespace-nowrap"><span className={`px-1.5 rounded font-bold ${r === 'tiempo' ? 'bg-emerald-50 text-emerald-800' : r === 'tarde' ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800'}`}>{r === 'tiempo' ? `${o.estado} a tiempo` : r === 'tarde' ? 'Cerrada tarde' : o.estado || 'Sin estado'}</span></td>
                  </tr>
                );
              })}
              {!detalle.length && <tr><td colSpan={10} className="px-2 py-4 text-center text-slate-400 font-bold">Sin órdenes con estos filtros</td></tr>}
            </tbody>
          </table>
          {detalle.length > 500 && <p className="text-[10px] text-slate-400 font-bold pt-1">Se muestran las 500 más recientes. Use los filtros para ver el resto.</p>}
        </div>
      </div>
    </section>
  );
}
