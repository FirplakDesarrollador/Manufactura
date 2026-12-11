'use client';

// Gestor de Mantenimiento → Novedades (02/12/2026): resumen diario de la ejecución de mantenimiento. Cada día a las
// 6:00 a. m. se guarda la foto del día anterior (api/cron/mant-resumen-diario → mant_resumen_diario): quién cerró y
// quién no, qué no se cumplió y las novedades. Aquí se consulta por día y se puede volver a calcular un día.

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ResumenDiario, NovedadResumen, OrdenResumen } from '@/lib/mantenimiento/resumenDiario';
import { AlertTriangle, CheckCircle2, RefreshCw, Loader2, CalendarDays, UserX, X, User, MessageSquare, Download, Copy, Moon, XCircle } from 'lucide-react';
import { toPng, toBlob } from 'html-to-image';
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
  // Ficha del técnico elegido en la lista (lista para pantallazo / imagen)
  const [fichaTec, setFichaTec] = useState<string | null>(null);
  const fichaRef = React.useRef<HTMLDivElement>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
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
    const codigos = [...new Set([...(base?.noCumplidas || []), ...(base?.cierres || [])].map(o => o.codigo).filter(c => !c.startsWith('#')))];
    if (!codigos.length) { setComentarios({}); return; }
    let vivo = true;
    (async () => {
      const out: Record<string, string> = {};
      for (let i = 0; i < codigos.length; i += 150) {
        const { data } = await supabase.from('mantenimiento_ordenes').select('codigo, comentarios_ejecucion, accion_realizada').in('codigo', codigos.slice(i, i + 150));
        (data || []).forEach((r: any) => { const c = [r.comentarios_ejecucion, r.accion_realizada].map(x => String(x || '').trim()).filter(Boolean).filter((x, j, a) => a.indexOf(x) === j).join(' · '); if (c) out[r.codigo] = c; });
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
  // Técnicos del día (de toda la planta, sin filtrar): peor cumplimiento primero; los que descansaron, al final
  const comentarioDe = (o: OrdenResumen) => (comentarios[o.codigo] ?? o.comentario ?? '').trim();
  const lista = (base?.tecnicos || []).map(x => {
    const falt = (base?.noCumplidas || []).filter(o => o.tecnico === x.nombre);
    const cerr = (base?.cierres || []).filter(o => o.tecnico === x.nombre);
    return { ...x, falt, cerr, sinCom: [...falt, ...cerr].filter(o => !comentarioDe(o)).length };
  }).sort((a, b) => Number(a.descansa && !a.programadas) - Number(b.descansa && !b.programadas) || (a.pct ?? 101) - (b.pct ?? 101) || b.noCumplidas - a.noCumplidas);
  const elegido = tecnicosSel.length === 1 ? tecnicosSel[0] : fichaTec;
  const fe = lista.find(x => x.nombre === elegido) || (filtrando ? lista.find(x => tecnicosSel.includes(x.nombre)) : undefined) || lista[0];
  // Clic en un técnico de la lista = filtro (gráfica, totales y ficha); otro clic en el mismo lo quita
  const elegirTecnico = (n: string) => {
    if (tecnicosSel.length === 1 && tecnicosSel[0] === n) { setTecnicosSel([]); return; }
    setTecnicosSel([n]); setFichaTec(n);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-3 items-start pb-6 animate-in fade-in duration-300">
      {/* Lista de técnicos: columna izquierda de todo el alto; funciona como filtro */}
      <aside className="bg-white rounded-2xl p-2 shadow-sm border border-[#e2ded5] lg:sticky lg:top-[96px] lg:h-[calc(100dvh-104px)] flex flex-col min-h-0">
        <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-2 py-1">Técnicos · de menor a mayor cumplimiento</p>
        <button type="button" onClick={() => setTecnicosSel([])}
          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[12px] font-black mb-0.5 ${!filtrando ? 'bg-[#324354] text-white' : 'hover:bg-[#F6F3EE] text-[#324354]'}`}>
          <User size={13} className="shrink-0" /> Todos los técnicos
        </button>
        <ul className="space-y-0.5 flex-1 min-h-0 overflow-y-auto max-h-[60vh] lg:max-h-none">
          {lista.length === 0 && <li className="px-2 py-3 text-xs font-bold text-slate-400">Sin datos del día.</li>}
          {lista.map(x => {
            const activo = tecnicosSel.includes(x.nombre);
            const verFicha = !activo && !filtrando && fe?.nombre === x.nombre;
            const descanso = x.descansa && !x.programadas;
            return (
              <li key={`${x.id}-${x.nombre}`}>
                <button type="button" onClick={() => elegirTecnico(x.nombre)} title={activo ? 'Clic para ver a todos' : 'Clic para filtrar por este técnico'}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${activo ? 'bg-[#324354] text-white' : verFicha ? 'bg-[#F6F3EE] text-slate-800' : 'hover:bg-[#F6F3EE] text-slate-800'}`}>
                  {descanso ? <Moon size={12} className={`shrink-0 ${activo ? 'text-white/70' : 'text-slate-400'}`} /> : <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colorPct(x.pct) }} />}
                  <span className="flex-1 min-w-0 text-[12px] font-bold leading-tight line-clamp-2 break-words" title={x.nombre}>{x.nombre === 'Sin técnico' ? <span className="inline-flex items-center gap-1"><UserX size={12} /> Sin técnico</span> : x.nombre}</span>
                  {x.sinCom > 0 && <span title={`${x.sinCom} orden(es) sin comentario`} className={`shrink-0 text-[9px] font-black px-1 rounded ${activo ? 'bg-white/20' : 'bg-amber-100 text-amber-800'}`}>💬{x.sinCom}</span>}
                  <span className={`shrink-0 text-[11px] font-black tabular-nums ${activo ? '' : 'text-slate-500'}`}>{descanso ? 'descansó' : `${x.cumplidas}/${x.programadas}`}</span>
                  {!descanso && <span className={`shrink-0 w-9 text-right text-[12px] font-black tabular-nums ${activo ? '' : pctColor(x.pct)}`}>{x.pct == null ? '—' : `${Math.round(x.pct)}%`}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="flex flex-col gap-3 min-w-0">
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
            <div className="h-[200px]">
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

      {actual && t && (() => {
        const primerNombre = (n: string) => n.split(' ')[0];
        const textoWhatsapp = () => {
          if (!fe) return '';
          const l: string[] = [`Hola ${primerNombre(fe.nombre)} 👋 Resumen de mantenimiento del ${fechaLarga(actual.fecha)}:`, ''];
          l.push(`${fe.pct == null ? '⚪' : fe.pct >= LIM_SUP ? '🟢' : fe.pct >= LIM_INF ? '🟡' : '🔴'} Cumplimiento: ${fe.pct == null ? '—' : `${fe.pct.toLocaleString('es-CO')} %`} (${fe.cumplidas} de ${fe.programadas})`);
          l.push(`⏱ Horas: ${fe.horasEjec} de ${fe.horasProg} h`);
          if (fe.falt.length) {
            l.push('', `❌ Te faltó cerrar (${fe.falt.length}):`);
            fe.falt.forEach(o => { const c = comentarioDe(o); l.push(`• ${o.codigo} ${o.titulo}${o.maquina ? ` (${o.maquina})` : ''}`, c ? `   Comentaste: "${c}"` : '   ⚠ No dejaste comentario'); });
          }
          if (fe.cerr.length) {
            l.push('', `✅ Cerraste (${fe.cerr.length}):`);
            fe.cerr.forEach(o => { const c = comentarioDe(o); l.push(`• ${o.codigo} ${o.titulo}${c ? '' : ' ⚠ sin comentario'}`); });
          }
          if (fe.atrasadasAcum) l.push('', `📌 Tienes ${fe.atrasadasAcum} órdenes atrasadas acumuladas.`);
          return l.join('\n');
        };
        const avisar = (m: string) => { setCopiado(m); setTimeout(() => setCopiado(null), 2500); };
        const opcionesImg = { pixelRatio: 2, backgroundColor: '#ffffff', filter: (n: HTMLElement) => !n.dataset?.sinImagen };
        const descargar = async () => {
          if (!fichaRef.current || !fe) return;
          const url = await toPng(fichaRef.current, opcionesImg);
          const a = document.createElement('a'); a.href = url; a.download = `Novedades_${fe.nombre.replace(/\s+/g, '_')}_${actual.fecha}.png`; a.click();
        };
        const copiarImagen = async () => {
          if (!fichaRef.current) return;
          try {
            const blob = await toBlob(fichaRef.current, opcionesImg);
            if (!blob) throw new Error('sin imagen');
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            avisar('Imagen copiada: péguela en WhatsApp con Ctrl+V');
          } catch { void descargar(); }
        };
        const copiarTexto = async () => { await navigator.clipboard.writeText(textoWhatsapp()); avisar('Texto copiado para WhatsApp'); };
        const chipCom = (o: OrdenResumen, fuerte: boolean) => {
          const c = comentarioDe(o);
          return c
            ? <p className="mt-1 flex items-start gap-1.5 text-[12px] text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-2 py-1"><MessageSquare size={13} className="shrink-0 mt-0.5 text-sky-700" /><span>“{c}”</span></p>
            : <p className={`mt-1 inline-flex items-center gap-1 text-[11px] font-black rounded-md px-2 py-0.5 ${fuerte ? 'bg-[#d14747] text-white' : 'bg-amber-100 text-amber-800'}`}><AlertTriangle size={12} /> SIN COMENTARIO</p>;
        };
        return (
          <>
            {/* Día elegido y totales en una línea */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] font-bold text-slate-600">
              <h3 className="text-sm font-black text-[#324354] capitalize mr-1">{fechaLarga(actual.fecha)}</h3>
              <span>Cumplimiento <b className={pctColor(t.pct)}>{t.pct == null ? '—' : `${t.pct.toLocaleString('es-CO')} %`}</b></span>
              <span>· {t.cumplidas} de {t.programadas} cerradas</span>
              <span className={t.noCumplidas ? 'text-[#d14747]' : ''}>· {t.noCumplidas} sin cerrar</span>
              <span>· {t.horasEjec} / {t.horasProg} h</span>
              <span className="text-amber-700">· {t.atrasadasAcum} atrasadas acum.</span>
              {!Number.isNaN(t.correctivosNuevos) && <span className="text-rose-700">· {t.correctivosNuevos} correctivos nuevos</span>}
              {tecnicosSel.map(n => (
                <button key={n} type="button" onClick={() => alternarTecnico(n)} className="flex items-center gap-1 h-6 px-2.5 rounded-full bg-[#324354] text-white text-[11px] font-bold" title="Quitar de la selección">
                  {n} <X size={12} />
                </button>
              ))}
            </div>

              {/* Ficha del técnico: lista para pantallazo o imagen */}
              {fe && (
                <section ref={fichaRef} className="bg-white rounded-2xl shadow-sm border border-[#e2ded5] overflow-hidden">
                  <div className="bg-[#324354] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-lg font-black leading-tight">{fe.nombre}</p>
                      <p className="text-[11px] text-white/75 font-semibold capitalize">{fechaLarga(actual.fecha)}{fe.turno ? ` · Turno ${fe.turno}` : ''}{fe.descansa ? ' · Descansó' : ''}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-black leading-none" style={{ color: fe.pct == null ? '#cbd5e1' : fe.pct >= LIM_SUP ? '#8fd19e' : fe.pct >= LIM_INF ? '#f3d77a' : '#ff9b9b' }}>{fe.pct == null ? '—' : `${fe.pct.toLocaleString('es-CO')} %`}</p>
                      <p className="text-[10px] text-white/75 font-bold">cumplimiento · {fe.cumplidas} de {fe.programadas}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#e2ded5] text-center">
                    {[
                      { l: 'Le faltó cerrar', v: fe.falt.length, c: fe.falt.length ? 'text-[#d14747]' : 'text-slate-400' },
                      { l: 'Cerró', v: fe.cerr.length, c: 'text-[#3b8f50]' },
                      { l: 'Horas ejec. / prog.', v: `${fe.horasEjec} / ${fe.horasProg}`, c: 'text-[#324354]' },
                      { l: 'Atrasadas acumuladas', v: fe.atrasadasAcum, c: fe.atrasadasAcum >= 10 ? 'text-amber-700' : 'text-slate-600' },
                    ].map(k => (
                      <div key={k.l} className="py-2 border-r last:border-r-0 border-[#e2ded5]">
                        <p className={`text-xl font-black leading-tight ${k.c}`}>{k.v}</p>
                        <p className="text-[10px] font-black uppercase text-slate-500">{k.l}</p>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 space-y-4">
                    <div>
                      <h4 className="text-sm font-black text-[#d14747] flex items-center gap-1.5 mb-2"><XCircle size={16} /> Le faltó cerrar ({fe.falt.length})</h4>
                      {fe.falt.length === 0 ? <p className="text-xs font-bold text-[#3b8f50] flex items-center gap-1.5"><CheckCircle2 size={14} /> Cerró todo lo programado para el día.</p> : (
                        <ul className="space-y-2">
                          {fe.falt.map((o, i) => (
                            <li key={`${o.codigo}-${i}`} className="border-l-4 border-[#d14747] bg-rose-50/50 rounded-r-lg px-3 py-2">
                              <p className="text-[13px] font-bold text-slate-800"><span className="font-black text-[#324354]">{o.codigo}</span> · {o.titulo}</p>
                              <p className="text-[11px] text-slate-500 font-semibold">{[o.maquina, o.planta, o.tipo, `${o.horasProg} h`].filter(Boolean).join(' · ')} · <span className={o.estado === 'Incompleto' ? 'text-amber-700' : 'text-rose-700'}>{o.estado}</span>{o.motivo ? <span className="text-amber-700"> · Motivo: {o.motivo}</span> : null}</p>
                              {chipCom(o, true)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-[#3b8f50] flex items-center gap-1.5 mb-2"><CheckCircle2 size={16} /> Cerró ({fe.cerr.length})</h4>
                      {fe.cerr.length === 0 ? <p className="text-xs font-bold text-slate-400">No cerró órdenes este día.</p> : (
                        <ul className="space-y-2">
                          {fe.cerr.map((o, i) => (
                            <li key={`${o.codigo}-${i}`} className="border-l-4 border-[#59a96a] bg-emerald-50/40 rounded-r-lg px-3 py-2">
                              <p className="text-[13px] font-bold text-slate-800"><span className="font-black text-[#324354]">{o.codigo}</span> · {o.titulo}</p>
                              <p className="text-[11px] text-slate-500 font-semibold">{[o.maquina, o.tipo].filter(Boolean).join(' · ')}{o.cierre ? ` · cerrada ${horaDe(o.cierre)}` : ''}{o.horasEjec ? ` · ${o.horasEjec} h` : ''}{o.programada && o.programada < actual.fecha ? <span className="text-sky-700 font-bold"> · atrasada del {o.programada.split('-').reverse().slice(0, 2).join('/')}</span> : null}</p>
                              {chipCom(o, false)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div data-sin-imagen="1" className="bg-[#F6F3EE] border-t border-[#e2ded5] px-4 py-2 flex flex-wrap items-center justify-end gap-2">
                    {copiado && <span className="text-[11px] font-bold text-[#3b8f50] mr-auto">{copiado}</span>}
                    <button type="button" onClick={copiarTexto} className="h-8 px-3 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"><Copy size={14} /> Copiar texto</button>
                    <button type="button" onClick={copiarImagen} className="h-8 px-3 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"><Copy size={14} /> Copiar imagen</button>
                    <button type="button" onClick={descargar} className="h-8 px-3 rounded-lg bg-[#324354] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#25323f]"><Download size={14} /> Descargar imagen</button>
                  </div>
                </section>
              )}
          </>
        );
      })()}
      </div>
    </div>
  );
}
