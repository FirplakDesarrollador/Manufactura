'use client';

// Configuración → Turnos (28/11/2026): ventana de programación de preventivos y reorganización de la semana.
// - "Programar N días": cuántos días hacia adelante genera el proceso de las 5:00 a. m. (mantenimiento_parametros).
// - Próxima semana: "Confirmar semana" → vista previa → reasigna las órdenes PREV de esa semana con su rotación.
// - Semana actual: "Reorganizar desde mañana" (cuando se cambian turnos a mitad de semana).
// Solo cambia el técnico de órdenes Pendientes no fijadas a mano; nunca la fecha, nunca hoy ni días pasados.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { calcularReorganizacion, aplicarReorganizacion, type PreviaReorganizacion, type CambioReorganizacion } from '@/lib/mantenimiento/reorganizarSemana';
import { sumarDiasIso } from '@/lib/mantenimiento/distribucionSemana';

const fechaCorta = (iso: string) => {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
};

export default function ReorganizarSemana({ etapa, domingo, userEmail, onAplicado }: {
  etapa: 'actual' | 'proxima';
  /** domingo (YYYY-MM-DD) de la semana que se está viendo */
  domingo: string;
  userEmail?: string;
  onAplicado?: () => void;
}) {
  const [ventana, setVentana] = useState<number | null>(null);
  const [faltaSql, setFaltaSql] = useState(false);
  const [confirmada, setConfirmada] = useState<{ por: string | null; en: string } | null>(null);
  const [previa, setPrevia] = useState<PreviaReorganizacion | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [montado, setMontado] = useState(false);
  // Selección de cambios a aplicar (por defecto todos). Se puede quitar uno por uno o todos los de un técnico.
  const [excluidos, setExcluidos] = useState<Set<number>>(new Set());
  const [filtroTec, setFiltroTec] = useState<string | null>(null);
  useEffect(() => { setMontado(true); }, []);

  const cargar = useCallback(async () => {
    const p = await supabase.from('mantenimiento_parametros').select('valor').eq('clave', 'ventana_dias').maybeSingle();
    if (p.error) { setFaltaSql(true); setVentana(7); } else setVentana(Number((p.data as any)?.valor) || 7);
    const c = await supabase.from('mant_semanas_confirmadas').select('confirmada_por, confirmada_en').eq('semana', domingo).maybeSingle();
    setConfirmada(!c.error && c.data ? { por: (c.data as any).confirmada_por, en: (c.data as any).confirmada_en } : null);
  }, [domingo]);
  useEffect(() => { void cargar(); }, [cargar]);

  const cambiarVentana = async (v: number) => {
    setVentana(v);
    const { error } = await supabase.from('mantenimiento_parametros').upsert({ clave: 'ventana_dias', valor: String(v) }, { onConflict: 'clave' });
    setAviso(error ? `No se guardó: ${error.message}` : `Desde mañana a las 5:00 a. m. se programan ${v} días.`);
  };

  const sabado = sumarDiasIso(domingo, 6);
  const calcular = async () => {
    setCalculando(true); setAviso(null);
    try { setPrevia(await calcularReorganizacion(supabase, domingo, sabado)); setExcluidos(new Set()); setFiltroTec(null); }
    catch (e: any) { setAviso(`No se pudo calcular: ${e?.message || e}`); }
    finally { setCalculando(false); }
  };

  const aplicar = async () => {
    if (!previa) return;
    setAplicando(true);
    const r = await aplicarReorganizacion(supabase, [...previa.cambios, ...previa.rellenos].filter(c => !excluidos.has(c.ordenId)));
    if (etapa === 'proxima' && !r.fallas.length) {
      await supabase.from('mant_semanas_confirmadas').upsert({ semana: domingo, confirmada_por: userEmail || null, confirmada_en: new Date().toISOString() }, { onConflict: 'semana' });
    }
    setAplicando(false);
    setPrevia(null);
    setAviso(r.fallas.length ? `Se reasignaron ${r.ok}; fallaron ${r.fallas.length}: ${r.fallas.slice(0, 3).join('; ')}` : `Listo: ${r.ok} orden(es) reasignada(s).`);
    await cargar();
    onAplicado?.();
  };

  // Filas de la vista previa y técnicos involucrados (por quién tiene hoy la orden)
  const filas = useMemo<CambioReorganizacion[]>(() => previa ? [...previa.cambios, ...previa.rellenos].sort((a, b) => a.fecha.localeCompare(b.fecha)) : [], [previa]);
  const tecnicos = useMemo(() => {
    const m = new Map<string, { nombre: string; total: number; incluidas: number }>();
    for (const c of filas) {
      const t = m.get(c.antesNombre) || { nombre: c.antesNombre, total: 0, incluidas: 0 };
      t.total++; if (!excluidos.has(c.ordenId)) t.incluidas++;
      m.set(c.antesNombre, t);
    }
    return [...m.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
  }, [filas, excluidos]);
  const visibles = filtroTec ? filas.filter(c => c.antesNombre === filtroTec || c.despuesNombre === filtroTec) : filas;
  const nSel = filas.filter(c => !excluidos.has(c.ordenId)).length;
  const alternar = (ids: number[], incluir: boolean) => setExcluidos(prev => {
    const n = new Set(prev); ids.forEach(id => incluir ? n.delete(id) : n.add(id)); return n;
  });
  const todasVisiblesIncl = visibles.length > 0 && visibles.every(c => !excluidos.has(c.ordenId));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {/* Ventana de programación */}
        <label className="h-7 pl-2 pr-1 rounded-lg bg-white border border-[#e2ded5] text-[11px] font-bold text-slate-600 flex items-center gap-1"
          title="Días hacia adelante que genera el proceso de las 5:00 a. m.">
          Programar
          <select value={ventana ?? 7} onChange={e => void cambiarVentana(Number(e.target.value))} disabled={faltaSql}
            className="bg-transparent font-black text-[#324354] outline-none cursor-pointer">
            {[1, 3, 5, 7, 10, 14].map(n => <option key={n} value={n}>{n} día{n > 1 ? 's' : ''}</option>)}
          </select>
        </label>

        {etapa === 'proxima' ? (
          <>
            {confirmada ? (
              <span className="h-7 px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1"
                title={`Confirmada el ${new Date(confirmada.en).toLocaleString('es-CO')}${confirmada.por ? ` por ${confirmada.por}` : ''}`}>
                <CheckCircle2 size={13} /> Confirmada {new Date(confirmada.en).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}
              </span>
            ) : (
              <span className="h-7 px-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center"
                title="Las órdenes de esta semana se asignaron con los turnos de la semana actual (provisional)">
                Sin confirmar
              </span>
            )}
            <button type="button" onClick={() => void calcular()} disabled={calculando || faltaSql}
              className="h-7 px-3 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              {calculando ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} {confirmada ? 'Reorganizar semana' : 'Confirmar semana'}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => void calcular()} disabled={calculando || faltaSql}
            title="Si cambió turnos de esta semana: reasigna las órdenes desde mañana hasta el sábado"
            className="h-7 px-3 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#F6F3EE] disabled:opacity-50 cursor-pointer">
            {calculando ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Reorganizar desde mañana
          </button>
        )}
      </div>
      {faltaSql && <p className="w-full text-[11px] font-semibold text-[#d14747]">Falta ejecutar mant_ventana_reorganizacion.sql en Supabase para programar varios días y confirmar semanas.</p>}
      {aviso && <p className="w-full text-[11px] font-semibold text-[#324354]">{aviso}</p>}

      {/* Vista previa */}
      {previa && montado && createPortal(
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto font-sans"
          onMouseDown={e => { if (e.target === e.currentTarget && !aplicando) setPrevia(null); }}>
          <div className="bg-white rounded-2xl p-4 sm:p-5 border-2 border-[#324354] shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">
                  {etapa === 'proxima' ? (confirmada ? 'Reorganizar semana' : 'Confirmar semana') : 'Reorganizar desde mañana'}
                </span>
                <h2 className="text-xl font-black text-[#324354] mt-1.5">Órdenes preventivas del {fechaCorta(previa.desde)} al {fechaCorta(previa.hasta)}</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">Reasigna el técnico de las órdenes Pendientes (la fecha no se mueve) y programa atrasadas en los huecos libres (en azul). Las fijadas a mano no se tocan.</p>
              </div>
              <button onClick={() => setPrevia(null)} disabled={aplicando} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-3">
              {[
                ['Revisadas', previa.revisadas, 'bg-slate-50 border-slate-200 text-[#324354]'],
                ['Quedan igual', previa.iguales, 'bg-emerald-50 border-emerald-200 text-emerald-800'],
                ['Cambian de técnico', previa.cambios.length - previa.aPendientes, 'bg-amber-50 border-amber-200 text-amber-800'],
                ['A Pendientes por Asignar', previa.aPendientes, 'bg-rose-50 border-rose-200 text-rose-800'],
                ['Atrasadas a huecos', previa.rellenos.length, 'bg-sky-50 border-sky-200 text-sky-800'],
              ].map(([t, n, c]) => (
                <div key={t as string} className={`rounded-xl border px-3 py-2 ${c}`}>
                  <p className="text-[10px] font-black uppercase">{t}</p>
                  <p className="text-2xl font-black leading-tight">{n as number}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 mb-2">
              Capacidad con {previa.margen} % de sobrecarga. {previa.fijadas} orden(es) fijada(s) a mano no se tocan.
              {previa.diasProvisionales.length > 0 && <span className="text-amber-700 font-semibold"> · Sin turnos propios (se usan los de la semana actual): {previa.diasProvisionales.map(fechaCorta).join(', ')}.</span>}
            </p>

            {filas.length > 0 && (
              <div className="mb-2">
                <p className="text-[10px] font-black uppercase text-slate-500 mb-1">Por técnico (quien tiene hoy la orden): clic en el nombre para ver sus órdenes · casilla para mover o no sus órdenes</p>
                <div className="flex flex-wrap gap-1.5">
                  {tecnicos.map(t => {
                    const ids = filas.filter(c => c.antesNombre === t.nombre).map(c => c.ordenId);
                    const todo = t.incluidas === t.total, nada = t.incluidas === 0;
                    return (
                      <div key={t.nombre} className={`h-7 flex items-center rounded-lg border text-[11px] font-bold overflow-hidden ${filtroTec === t.nombre ? 'border-[#324354] ring-2 ring-[#324354]/20' : 'border-[#e2ded5]'} ${nada ? 'bg-slate-100 text-slate-400' : 'bg-white text-[#324354]'}`}>
                        <label className="h-full pl-2 pr-1 flex items-center cursor-pointer" title={todo ? 'No mover las órdenes de este técnico' : 'Mover las órdenes de este técnico'}>
                          <input type="checkbox" checked={!nada} ref={el => { if (el) el.indeterminate = !todo && !nada; }}
                            onChange={() => alternar(ids, nada || !todo ? true : false)} className="accent-[#324354] cursor-pointer" />
                        </label>
                        <button type="button" onClick={() => setFiltroTec(filtroTec === t.nombre ? null : t.nombre)}
                          className={`h-full pr-2 pl-0.5 cursor-pointer ${nada ? 'line-through' : ''}`}>
                          {t.nombre} <span className="font-black">{t.incluidas}/{t.total}</span>
                        </button>
                      </div>
                    );
                  })}
                  {filtroTec && <button type="button" onClick={() => setFiltroTec(null)} className="h-7 px-2 rounded-lg text-[11px] font-bold text-sky-700 hover:underline cursor-pointer">Ver todos</button>}
                </div>
              </div>
            )}

            <div className="flex-1 min-h-[120px] overflow-y-auto border border-slate-200 rounded-xl">
              {previa.cambios.length === 0 && previa.rellenos.length === 0 ? (
                <p className="p-6 text-center text-sm font-semibold text-slate-500">No hay cambios: todas las órdenes ya tienen el técnico que corresponde.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-[#F6F3EE] sticky top-0">
                    <tr className="text-left text-[10px] uppercase text-slate-500">
                      <th className="px-2 py-1.5 w-8">
                        <input type="checkbox" checked={todasVisiblesIncl} onChange={() => alternar(visibles.map(c => c.ordenId), !todasVisiblesIncl)}
                          title={todasVisiblesIncl ? 'Quitar todas las de la lista' : 'Incluir todas las de la lista'} className="accent-[#324354] cursor-pointer" />
                      </th>
                      <th className="px-2 py-1.5">Día</th><th className="px-2 py-1.5">Orden</th><th className="px-2 py-1.5">Antes</th><th className="px-2 py-1.5">Ahora</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map(c => { const incl = !excluidos.has(c.ordenId); return (
                      <tr key={c.ordenId} onClick={() => alternar([c.ordenId], !incl)}
                        className={`border-t border-slate-100 cursor-pointer ${!incl ? 'opacity-45 bg-slate-50' : c.fechaAntes ? 'bg-sky-50/50 hover:bg-sky-50' : 'hover:bg-[#F6F3EE]'}`}>
                        <td className="px-2 py-1.5"><input type="checkbox" checked={incl} readOnly className="accent-[#324354] pointer-events-none" /></td>
                        <td className="px-2 py-1.5 whitespace-nowrap font-semibold text-[#324354]">
                          {fechaCorta(c.fecha)}
                          {c.fechaAntes && <span className="block text-[9.5px] font-bold text-sky-700">atrasada {fechaCorta(c.fechaAntes)}</span>}
                        </td>
                        <td className="px-2 py-1.5 max-w-[380px]"><div className="truncate" title={c.titulo}><span className="font-mono font-bold text-sky-800">{c.codigo}</span> <span className="text-slate-500">{c.titulo}</span></div></td>
                        <td className="px-2 py-1.5 text-slate-500 whitespace-nowrap">{c.antesNombre}</td>
                        <td className={`px-2 py-1.5 font-bold whitespace-nowrap ${!incl ? 'line-through text-slate-400' : c.despuesId ? 'text-[#324354]' : 'text-rose-700'}`}>{c.despuesNombre}</td>
                      </tr>
                    ); })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-3 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 sm:px-5 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex items-center justify-end gap-2">
              {filas.length > 0 && nSel < filas.length && <span className="mr-auto text-[11px] font-semibold text-slate-600">{filas.length - nSel} cambio(s) quitado(s): esas órdenes quedan con su técnico actual.</span>}
              <button onClick={() => setPrevia(null)} disabled={aplicando} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer">Cancelar</button>
              <button onClick={() => void aplicar()} disabled={aplicando}
                className="px-4 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-bold disabled:opacity-60 cursor-pointer flex items-center gap-1.5">
                {aplicando && <Loader2 size={13} className="animate-spin" />}
{(() => { const n = nSel; return etapa === 'proxima' ? (n ? `Aplicar ${n} cambio(s) y confirmar` : 'Confirmar semana') : `Aplicar ${n} cambio(s)`; })()}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
