'use client';

// Gestor de Mantenimiento → Novedades (02/12/2026): resumen diario de la ejecución de mantenimiento. Cada día a las
// 6:00 a. m. se guarda la foto del día anterior (api/cron/mant-resumen-diario → mant_resumen_diario): quién cerró y
// quién no, qué no se cumplió y las novedades. Aquí se consulta por día y se puede volver a calcular un día.

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ResumenDiario, NovedadResumen, OrdenResumen } from '@/lib/mantenimiento/resumenDiario';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Loader2, Info, ChevronDown, ChevronRight, CalendarDays, UserX, X, User, MessageSquare } from 'lucide-react';
import SelectorMultipleExcel from '@/components/ui/SelectorMultipleExcel';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, LabelList, ReferenceLine } from 'recharts';

type Fila = { fecha: string; generado_at: string; datos: ResumenDiario };

const pctColor = (v: number | null | undefined) => v == null ? 'text-slate-400' : v >= 80 ? 'text-[#3b8f50]' : v >= 60 ? 'text-[#b8941f]' : 'text-[#d14747]';
const pctBg = (v: number | null | undefined) => v == null ? 'bg-slate-200' : v >= 80 ? 'bg-[#59a96a]' : v >= 60 ? 'bg-[#deb841]' : 'bg-[#d14747]';
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
const fechaCorta = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric' }).replace('.', '');
const horaDe = (v?: string | null) => (v ? v.slice(11, 16) : '');
const LIM_SUP = 80, LIM_INF = 60;
const C_VERDE = '#59a96a', C_AMAR = '#deb841', C_ROJO = '#d14747', C_META = '#3b8f50';
const colorPct = (v: number | null | undefined) => (v == null ? '#cbd5e1' : v >= LIM_SUP ? C_VERDE : v >= LIM_INF ? C_AMAR : C_ROJO);
const TipDia = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-md p-2.5 text-[11px] min-w-[180px] space-y-0.5">
      <p className="font-black text-slate-800 capitalize mb-1">{d.titulo}</p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">Cumplimiento</span><span className="font-black" style={{ color: colorPct(d.valor) }}>{d.valor == null ? '—' : `${d.valor.toLocaleString('es-CO')} %`}</span></p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">A tiempo / programadas</span><span className="font-black">{d.ok} / {d.n}</span></p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">Horas ejec. / prog.</span><span className="font-black">{d.hEjec} / {d.hProg}</span></p>
      <p className="flex justify-between gap-3"><span className="text-slate-600">Límites</span><span className="font-black">sup. {LIM_SUP} % · inf. {LIM_INF} %</span></p>
    </div>
  );
};
const ayerColombia = () => new Date(Date.now() - 5 * 3600000 - 86400000).toISOString().slice(0, 10);

export default function ResumenDiarioMantenimiento() {
  const [filas, setFilas] = useState<Fila[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);
  const [fechaGenerar, setFechaGenerar] = useState(ayerColombia());
  const [verCierres, setVerCierres] = useState(false);
  // Filtro por técnicos (lista tipo Excel, uno, varios o todos; o clic en su fila): cambia indicadores, tendencia, novedades y listas
  const [tecnicosSel, setTecnicosSel] = useState<string[]>([]);
  const filtrando = tecnicosSel.length > 0;
  const incluye = (n?: string) => !filtrando || (!!n && tecnicosSel.includes(n));
  const alternarTecnico = (n: string) => setTecnicosSel(p => (p.includes(n) ? p.filter(x => x !== n) : [...p, n]));
  // Comentarios del técnico en las órdenes sin cerrar, leídos EN VIVO (el técnico puede escribirlos después del barrido de las 6:00 a. m.)
  const [comentarios, setComentarios] = useState<Record<string, string>>({});
  const autoGenerado = React.useRef(false);

  const cargar = async (elegir?: string) => {
    setCargando(true);
    const { data, error: e } = await supabase.from('mant_resumen_diario').select('fecha, generado_at, datos').order('fecha', { ascending: false }).limit(45);
    setCargando(false);
    if (e) { setError(/mant_resumen_diario|relation|schema cache/i.test(e.message) ? 'Falta crear la tabla del resumen: ejecute mant_resumen_diario.sql en Supabase.' : e.message); return undefined; }
    setError(null);
    const l = (data || []) as Fila[];
    setFilas(l);
    // Por defecto: el informe de hoy a las 6:00 a. m., que evalúa el día de ayer
    const ayer = ayerColombia();
    setSel(prev => elegir || (prev && l.some(f => f.fecha === prev) ? prev : l.some(f => f.fecha === ayer) ? ayer : l[0]?.fecha || null));
    return l;
  };
  useEffect(() => {
    void cargar().then(l => {
      // Si el barrido de hoy aún no corrió, se genera el de ayer una sola vez
      const ayer = ayerColombia();
      if (l && !l.some(f => f.fecha === ayer) && !autoGenerado.current) { autoGenerado.current = true; void generar(ayer); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generar = async (fecha: string) => {
    setGenerando(true);
    try {
      const r = await fetch(`/api/cron/mant-resumen-diario?fecha=${fecha}`, { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error(j.error || `Error ${r.status}`);
      await cargar(fecha);
    } catch (e: any) {
      setError(`No se pudo generar el resumen del ${fecha}: ${e?.message || e}`);
    } finally {
      setGenerando(false);
    }
  };

  const base = useMemo(() => filas.find(f => f.fecha === sel)?.datos || null, [filas, sel]);
  useEffect(() => {
    const codigos = [...new Set((base?.noCumplidas || []).map(o => o.codigo).filter(c => !c.startsWith('#')))];
    if (!codigos.length) { setComentarios({}); return; }
    let vivo = true;
    (async () => {
      const out: Record<string, string> = {};
      for (let i = 0; i < codigos.length; i += 150) {
        const { data } = await supabase.from('mantenimiento_ordenes').select('codigo, comentarios_ejecucion').in('codigo', codigos.slice(i, i + 150));
        (data || []).forEach((r: any) => { const c = String(r.comentarios_ejecucion || '').trim(); if (c) out[r.codigo] = c; });
      }
      if (vivo) setComentarios(out);
    })();
    return () => { vivo = false; };
  }, [base]);
  const tecnicosLista = useMemo(() => [...new Set(filas.flatMap(f => f.datos.tecnicos.map(x => x.nombre)))].sort((a, b) => a.localeCompare(b, 'es')), [filas]);
  // Con técnicos elegidos: la suma de sus números, sus novedades y sus órdenes. Siempre con los comentarios en vivo.
  const actual = useMemo(() => {
    if (!base) return base;
    const noCumplidas: OrdenResumen[] = base.noCumplidas.map(o => ({ ...o, comentario: comentarios[o.codigo] ?? o.comentario ?? null }));
    // Novedades: las del barrido (sin las de comentario de una foto vieja) + un comentario por orden, debajo de la novedad de su técnico
    const novedades: NovedadResumen[] = base.novedades.filter(n => !n.comentario);
    noCumplidas.filter(o => o.comentario).forEach(o => {
      const nov: NovedadResumen = { nivel: 'info', tecnico: o.tecnico, codigo: o.codigo, comentario: o.comentario!, texto: `${o.codigo} · ${o.titulo}` };
      let pos = -1; novedades.forEach((n, i) => { if (n.tecnico === o.tecnico) pos = i; });
      if (pos >= 0) novedades.splice(pos + 1, 0, nov); else novedades.push(nov);
    });
    if (!filtrando) return { ...base, noCumplidas, novedades } as ResumenDiario;
    const fs = base.tecnicos.filter(x => tecnicosSel.includes(x.nombre));
    const suma = (k: 'programadas' | 'cumplidas' | 'noCumplidas' | 'recuperadas' | 'cierres' | 'horasProg' | 'horasEjec' | 'atrasadasAcum') => Math.round(fs.reduce((s, f) => s + (f[k] || 0), 0) * 10) / 10;
    const prog = suma('programadas'), cumpl = suma('cumplidas');
    return {
      ...base,
      totales: {
        ...base.totales,
        programadas: prog, cumplidas: cumpl, noCumplidas: suma('noCumplidas'), recuperadas: suma('recuperadas'), cierres: suma('cierres'),
        horasProg: suma('horasProg'), horasEjec: suma('horasEjec'), pct: prog ? Math.round((cumpl / prog) * 1000) / 10 : null, atrasadasAcum: suma('atrasadasAcum'),
        correctivosNuevos: NaN,
      },
      tecnicos: fs,
      novedades: novedades.filter(n => incluye(n.tecnico)),
      noCumplidas: noCumplidas.filter(o => incluye(o.tecnico)),
      cierres: base.cierres.filter(o => incluye(o.tecnico)),
    } as ResumenDiario;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, tecnicosSel, comentarios]);
  const pctDia = (d: ResumenDiario) => {
    if (!filtrando) return d.totales.pct;
    const fs = d.tecnicos.filter(x => tecnicosSel.includes(x.nombre));
    const prog = fs.reduce((s, f) => s + f.programadas, 0);
    return prog ? Math.round((fs.reduce((s, f) => s + f.cumplidas, 0) / prog) * 1000) / 10 : null;
  };
  const tecnicoTxt = tecnicosSel.length === 1 ? tecnicosSel[0] : `los ${tecnicosSel.length} técnicos elegidos`;
  const tendencia = useMemo(() => [...filas].slice(0, 14).reverse(), [filas]);
  const datosGrafica = tendencia.map(f => {
    const fs = filtrando ? f.datos.tecnicos.filter(x => tecnicosSel.includes(x.nombre)) : null;
    const sum = (k: 'programadas' | 'cumplidas' | 'horasEjec' | 'horasProg') => Math.round((fs ? fs.reduce((s, x) => s + (x[k] || 0), 0) : (f.datos.totales[k] || 0)) * 10) / 10;
    return { key: f.fecha, label: fechaCorta(f.fecha), titulo: fechaLarga(f.fecha), valor: pctDia(f.datos), ok: sum('cumplidas'), n: sum('programadas'), hEjec: sum('horasEjec'), hProg: sum('horasProg') };
  });
  const t = actual?.totales;

  return (
    <div className="flex flex-col gap-3 pb-6 animate-in fade-in duration-300">
      {/* Encabezado: título, día elegido y acciones */}
      <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-[#324354]">Novedades · Ejecución de Mantenimiento</h2>
            <p className="text-[11px] text-slate-500 font-semibold">
              Barrido automático todos los días a las 6:00 a. m. con lo del día anterior (de 6:00 a. m. a 6:00 a. m.).
              {actual && <> Foto tomada el {new Date(actual.generado_at).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Técnicos: lista tipo Excel (uno, varios o todos); también se marcan con clic en su fila */}
            <SelectorMultipleExcel opciones={tecnicosLista} seleccion={tecnicosSel} onSeleccion={setTecnicosSel}
              todos="Todos los técnicos" plural="técnicos" icono={<User size={14} className="shrink-0" />} ancho="w-[220px]" />
            <label className="flex items-center gap-1 h-8 bg-[#F6F3EE] border border-[#e2ded5] rounded-lg px-2 font-bold text-[#324354]">
              <CalendarDays size={14} />
              <input type="date" value={fechaGenerar} max={new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)}
                onChange={e => setFechaGenerar(e.target.value)} className="bg-transparent outline-none text-xs font-bold" />
            </label>
            <button type="button" onClick={() => filas.some(f => f.fecha === fechaGenerar) ? setSel(fechaGenerar) : generar(fechaGenerar)} disabled={generando}
              className="h-8 px-3 rounded-lg bg-white border border-[#e2ded5] hover:bg-[#F6F3EE] text-[#324354] font-bold">
              Ver día
            </button>
            <button type="button" onClick={() => generar(sel || fechaGenerar)} disabled={generando}
              title="Vuelve a calcular el día con el estado actual de las órdenes (reemplaza la foto de ese día)"
              className="h-8 px-3 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white font-bold flex items-center gap-1.5 disabled:opacity-60">
              {generando ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Actualizar
            </button>
          </div>
        </div>

        {/* Cumplimiento por día (mismo estilo del tablero de Indicadores): clic en una columna para ver ese día */}
        {datosGrafica.length > 0 && (
          <div>
            <p className="text-xs sm:text-sm font-black text-slate-800">Cumplimiento por día{filtrando ? ` · ${tecnicoTxt}` : ''}</p>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosGrafica} margin={{ top: 22, right: 4, left: 54, bottom: 0 }} style={{ cursor: 'pointer' }}
                  onClick={(e: any) => { const d = datosGrafica[Number(e?.activeIndex)]; if (d) setSel(d.key); }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} />
                  <YAxis tick={{ fontSize: 9 }} width={32} domain={[0, 100]} tickFormatter={v => `${v}%`} />
                  <Tooltip content={<TipDia />} cursor={{ fill: '#f1f5f9' }} />
                  <ReferenceLine y={LIM_SUP} stroke={C_META} strokeDasharray="4 4" strokeWidth={1.5} label={{ value: `Sup. ${LIM_SUP}%`, position: 'left', offset: 34, fill: C_META, fontSize: 9, fontWeight: 800 }} />
                  <ReferenceLine y={LIM_INF} stroke={C_ROJO} strokeDasharray="4 4" strokeWidth={1.5} label={{ value: `Inf. ${LIM_INF}%`, position: 'left', offset: 34, fill: C_ROJO, fontSize: 9, fontWeight: 800 }} />
                  <Bar dataKey="valor" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={48}>
                    {datosGrafica.map(d => <Cell key={d.key} fill={colorPct(d.valor)} fillOpacity={sel && sel !== d.key ? 0.35 : 1} />)}
                    <LabelList dataKey="valor" position="top" content={(p: any) => p.value == null ? null : <text x={p.x + p.width / 2} y={p.y - 5} textAnchor="middle" fontSize={10} fontWeight={800} fill="#334155">{Number(p.value).toFixed(1)}</text>} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      {error && <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3 py-2 text-xs font-bold">{error}</div>}
      {cargando && !actual && <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>}
      {!cargando && !actual && !error && (
        <div className="bg-white rounded-2xl border border-[#e2ded5] p-8 text-center text-sm text-slate-500 font-bold">
          Aún no hay resúmenes guardados. El primero se genera mañana a las 6:00 a. m., o use “Actualizar” para generar el de ayer ahora.
        </div>
      )}

      {actual && t && (
        <>
          <div className="flex flex-wrap items-center gap-2 px-1">
            <h3 className="text-sm font-black text-[#324354] capitalize">{fechaLarga(actual.fecha)}</h3>
            {tecnicosSel.map(n => (
              <button key={n} type="button" onClick={() => alternarTecnico(n)} className="flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#324354] text-white text-[11px] font-bold" title="Quitar de la selección">
                {n} <X size={12} />
              </button>
            ))}
          </div>
          {/* KPIs del día */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
            <div className="bg-[#324354] text-white rounded-xl px-3 py-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-white/70">Cumplimiento</p>
              <p className="text-2xl font-black leading-tight">{t.pct == null ? '—' : `${t.pct.toLocaleString('es-CO')} %`}</p>
              <p className="text-[9px] text-white/70">cerradas a tiempo ÷ programadas</p>
            </div>
            {[
              { l: 'Programadas', v: t.programadas, c: 'text-[#324354]' },
              { l: 'Cumplidas', v: t.cumplidas, c: 'text-[#3b8f50]' },
              { l: 'Sin cerrar', v: t.noCumplidas, c: t.noCumplidas ? 'text-[#d14747]' : 'text-slate-400' },
              { l: 'Atrasadas cerradas', v: t.recuperadas, c: 'text-sky-700', ayuda: 'Órdenes de días anteriores que se cerraron este día' },
              { l: 'Horas ejec. / prog.', v: `${t.horasEjec} / ${t.horasProg}`, c: 'text-[#324354]' },
              { l: 'Atrasadas acumuladas', v: t.atrasadasAcum, c: 'text-amber-700', ayuda: 'Órdenes abiertas con fecha hasta este día (al momento del barrido)' },
              { l: 'Correctivos nuevos', v: Number.isNaN(t.correctivosNuevos) ? '—' : t.correctivosNuevos, c: 'text-rose-700', ayuda: filtrando ? 'Es de toda la planta (no por técnico)' : undefined },
            ].map(k => (
              <div key={k.l} className="bg-white border border-[#e2ded5] rounded-xl px-3 py-2 shadow-2xs" title={k.ayuda}>
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{k.l}</p>
                <p className={`text-xl font-black leading-tight ${k.c}`}>{k.v}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3">
            {/* Novedades */}
            <section className="bg-white rounded-2xl p-3.5 shadow-sm border border-[#e2ded5]">
              <h4 className="text-xs sm:text-sm font-black text-slate-800 mb-2 flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-[#d14747]" /> Novedades ({actual.novedades.length})
              </h4>
              {actual.novedades.length === 0 ? (
                <p className="text-xs text-slate-500 font-semibold flex items-center gap-1.5"><CheckCircle2 size={14} className="text-[#3b8f50]" /> {filtrando ? `Sin novedades de ${tecnicoTxt} este día.` : 'Sin novedades: todo lo programado se cerró.'}</p>
              ) : (
                <ul className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                  {actual.novedades.map((n, i) => n.comentario ? (
                    <li key={i} className="text-[11.5px] leading-snug rounded-lg px-2.5 py-1.5 border flex gap-2 bg-sky-50 border-sky-200 text-sky-950 ml-4">
                      <MessageSquare size={13} className="shrink-0 mt-0.5 text-sky-700" />
                      <span><strong>Comentario de {n.tecnico}</strong> <span className="text-sky-700">({n.texto})</span>: <em>“{n.comentario}”</em></span>
                    </li>
                  ) : (
                    <li key={i} className={`text-[11.5px] leading-snug rounded-lg px-2.5 py-1.5 border flex gap-2 ${n.nivel === 'alta' ? 'bg-rose-50 border-rose-200 text-rose-900' : n.nivel === 'media' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                      {n.nivel === 'info' ? <Info size={13} className="shrink-0 mt-0.5" /> : <AlertTriangle size={13} className="shrink-0 mt-0.5" />}
                      <span>{n.texto}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Por técnico */}
            <section className="bg-white rounded-2xl p-3.5 shadow-sm border border-[#e2ded5] overflow-hidden">
              <h4 className="text-xs sm:text-sm font-black text-slate-800 mb-2">Ejecución por técnico</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="bg-[#324354] text-white">
                      {['Técnico', 'Turno', 'Prog.', 'Cumpl.', 'Sin cerrar', 'Atras. cerradas', 'Horas ejec./prog.', 'Atrasadas acum.', '%'].map(h => (
                        <th key={h} className="px-2 py-1.5 text-left font-black whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(base?.tecnicos || []).map(f => (
                      <tr key={`${f.id}-${f.nombre}`} onClick={() => alternarTecnico(f.nombre)} title={tecnicosSel.includes(f.nombre) ? 'Clic para quitarlo de la selección' : 'Clic para agregarlo a la selección'}
                        className={`border-b border-slate-100 cursor-pointer transition-colors ${tecnicosSel.includes(f.nombre) ? 'bg-[#324354]/10 ring-2 ring-inset ring-[#324354]' : filtrando ? 'opacity-50 hover:opacity-100' : f.programadas && f.cierres === 0 && !f.descansa ? 'bg-rose-50/60 hover:bg-rose-100/60' : 'hover:bg-slate-50'}`}>
                        <td className="px-2 py-1.5 font-bold text-slate-800 whitespace-nowrap underline decoration-dotted underline-offset-2">{f.nombre === 'Sin técnico' ? <span className="flex items-center gap-1 text-amber-700"><UserX size={12} /> Sin técnico</span> : f.nombre}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{f.turno ? <span className={`px-1.5 rounded font-bold ${f.descansa ? 'bg-slate-200 text-slate-600' : 'bg-sky-50 text-sky-800'}`}>{f.turno}</span> : <span className="text-slate-300">—</span>}</td>
                        <td className="px-2 py-1.5 text-right font-bold">{f.programadas || '—'}</td>
                        <td className="px-2 py-1.5 text-right font-bold text-[#3b8f50]">{f.cumplidas || '—'}</td>
                        <td className={`px-2 py-1.5 text-right font-bold ${f.noCumplidas ? 'text-[#d14747]' : 'text-slate-300'}`}>{f.noCumplidas || '—'}</td>
                        <td className="px-2 py-1.5 text-right font-bold text-sky-700">{f.recuperadas || '—'}</td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">{f.horasEjec} / {f.horasProg}</td>
                        <td className={`px-2 py-1.5 text-right font-bold ${f.atrasadasAcum >= 10 ? 'text-amber-700' : 'text-slate-600'}`}>{f.atrasadasAcum || '—'}</td>
                        <td className={`px-2 py-1.5 text-right font-black ${pctColor(f.pct)}`}>{f.pct == null ? '—' : `${f.pct.toLocaleString('es-CO')} %`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Lo que no se cumplió */}
          <section className="bg-white rounded-2xl p-3.5 shadow-sm border border-[#e2ded5]">
            <h4 className="text-xs sm:text-sm font-black text-slate-800 mb-2 flex items-center gap-1.5">
              <Clock size={15} className="text-[#d14747]" /> Programado para el día y sin cerrar ({actual.noCumplidas.length})
            </h4>
            {actual.noCumplidas.length === 0 ? (
              <p className="text-xs text-slate-500 font-semibold">Todo lo programado se cerró a tiempo.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead><tr className="bg-[#F6F3EE] text-[#324354]">
                    {['Orden', 'Tipo', 'Técnico', 'Título', 'Máquina', 'Planta', 'Estado', 'Horas'].map(h => <th key={h} className="px-2 py-1.5 text-left font-black whitespace-nowrap">{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {actual.noCumplidas.map((o, i) => (
                      <tr key={`${o.codigo}-${i}`} className="border-b border-slate-100">
                        <td className="px-2 py-1.5 font-black text-[#324354] whitespace-nowrap">{o.codigo}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{o.tipo}{o.prioridad && o.tipo !== 'Preventivo' ? <span className="text-slate-400"> · {o.prioridad}</span> : null}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap font-bold">{o.tecnico}</td>
                        <td className="px-2 py-1.5 min-w-[220px]">{o.titulo}{o.motivo && <span className="block text-[10px] text-amber-700">Motivo: {o.motivo}</span>}
                          {o.comentario && <span className="mt-0.5 flex items-start gap-1 text-[10.5px] text-sky-800 bg-sky-50 border border-sky-200 rounded px-1.5 py-0.5"><MessageSquare size={11} className="shrink-0 mt-0.5" /><span><strong>Comentario del técnico:</strong> {o.comentario}</span></span>}</td>
                        <td className="px-2 py-1.5 min-w-[140px] text-slate-600">{o.maquina}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{o.planta}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap"><span className={`px-1.5 rounded font-bold ${o.estado === 'Incompleto' ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800'}`}>{o.estado}</span></td>
                        <td className="px-2 py-1.5 text-right">{o.horasProg}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Cierres del día (desplegable) */}
          <section className="bg-white rounded-2xl p-3.5 shadow-sm border border-[#e2ded5]">
            <button type="button" onClick={() => setVerCierres(v => !v)} className="w-full flex items-center justify-between text-xs sm:text-sm font-black text-slate-800">
              <span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-[#3b8f50]" /> Cierres del día ({actual.cierres.length})</span>
              {verCierres ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
            {verCierres && (
              <div className="overflow-x-auto mt-2">
                <table className="w-full text-[11px]">
                  <thead><tr className="bg-[#F6F3EE] text-[#324354]">
                    {['Hora', 'Orden', 'Tipo', 'Técnico', 'Título', 'Programada', 'Horas ejec.'].map(h => <th key={h} className="px-2 py-1.5 text-left font-black whitespace-nowrap">{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {actual.cierres.map(o => (
                      <tr key={`${o.codigo}-${o.cierre}`} className="border-b border-slate-100">
                        <td className="px-2 py-1.5 whitespace-nowrap">{horaDe(o.cierre)}</td>
                        <td className="px-2 py-1.5 font-black text-[#324354] whitespace-nowrap">{o.codigo}</td>
                        <td className="px-2 py-1.5">{o.tipo}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap font-bold">{o.tecnico}</td>
                        <td className="px-2 py-1.5 min-w-[220px]">{o.titulo}</td>
                        <td className={`px-2 py-1.5 whitespace-nowrap ${o.programada && o.programada < actual.fecha ? 'text-sky-700 font-bold' : ''}`}>{o.programada || '—'}{o.programada && o.programada < actual.fecha ? ' (atrasada)' : ''}</td>
                        <td className="px-2 py-1.5 text-right">{o.horasEjec || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
