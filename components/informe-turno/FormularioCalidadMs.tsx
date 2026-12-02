'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Eye, EyeOff, Info, Loader2, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { Auto, ConSugerencias, Dato, campo, etiqueta, fechaLarga, hoyBogota } from './controles';
import { supabase } from '@/lib/supabase';
import {
    CORTES_CALIDAD_MS, CorteCalidadMs, DatosCalidadMs, InformeCalidadMsGuardado, ManualCalidadMs, cargarDatosCalidadMs, cargarInformesCalidadMs,
    armarDefectos, claveDefecto, construirTextoCalidadMs, cortePorHora, guardarInformeCalidadMs, manualCalidadVacio
} from '@/lib/informe-turno/calidadMs';
import InputNumero from '@/components/ui/InputNumero'

// Informe de Turno → Calidad MS: reporte hora a hora del supervisor de calidad, armado con los datos de la app de Calidad MS
export default function FormularioCalidadMs() {
    const [fecha, setFecha] = useState(hoyBogota());
    const [corte, setCorte] = useState<CorteCalidadMs>(cortePorHora());
    const [informes, setInformes] = useState<InformeCalidadMsGuardado[]>([]);
    const [errorInformes, setErrorInformes] = useState<string | null>(null);
    const [recarga, setRecarga] = useState(0);

    const [auto, setAuto] = useState<DatosCalidadMs | null>(null);
    const [cargando, setCargando] = useState(true);
    const [errorAuto, setErrorAuto] = useState<string | null>(null);

    const [m, setM] = useState<ManualCalidadMs>(manualCalidadVacio());
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
    const [copiado, setCopiado] = useState(false);

    useEffect(() => {
        let vivo = true;
        cargarInformesCalidadMs(supabase)
            .then(d => { if (vivo) { setInformes(d); setErrorInformes(null); } })
            .catch(e => { if (vivo) setErrorInformes(e?.message || 'No se pudieron cargar los informes'); });
        return () => { vivo = false; };
    }, [recarga]);

    const leer = useCallback(async (f: string, c: CorteCalidadMs) => {
        setCargando(true);
        setErrorAuto(null);
        try {
            setAuto(await cargarDatosCalidadMs(supabase, f, c));
        } catch (e: any) {
            setAuto(null);
            setErrorAuto(e?.message || 'No se pudieron leer los datos de Calidad MS');
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { leer(fecha, corte); }, [fecha, corte, leer]);

    const existente = useMemo(() => informes.find(i => i.fecha === fecha && i.corte === corte) || null, [informes, fecha, corte]);

    // Las novedades del corte anterior del mismo día se proponen (el supervisor las ajusta)
    useEffect(() => {
        if (existente?.datos?.manual) setM({ ...manualCalidadVacio(), ...existente.datos.manual });
        else {
            const previo = informes.filter(i => i.fecha === fecha).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))[0];
            setM({ ...manualCalidadVacio(), novedades: previo?.datos?.manual?.novedades || '' });
        }
        setMensaje(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fecha, corte, existente?.id]);

    const texto = useMemo(() => construirTextoCalidadMs(fecha, corte, auto, m), [fecha, corte, auto, m]);
    const labelCorte = CORTES_CALIDAD_MS.find(c => c.id === corte)?.label || corte;

    const armado = useMemo(() => armarDefectos(auto, m), [auto, m]);

    // Sumar piezas a mano: se busca el defecto en el catálogo de Calidad MS (o se escribe) y se agrega con el +
    const [nuevo, setNuevo] = useState({ nombre: '', cantidad: '1', reparacion: true });
    const agregarDefecto = () => {
        // La sugerencia trae la cantidad del día, ej. "corrugada (1)": se quita para guardar solo el nombre
        const nombre = nuevo.nombre.replace(/s*(d+)s*$/, '').trim().toLowerCase();
        const cantidad = Math.round(Number(nuevo.cantidad.replace(',', '.')));
        if (!nombre || !(cantidad > 0)) return;
        setM(p => ({ ...p, ocultos: p.ocultos.filter(x => x !== nombre), agregados: [...(p.agregados || []), { nombre, cantidad, reparacion: nuevo.reparacion }] }));
        setNuevo({ nombre: '', cantidad: '1', reparacion: true });
    };
    // Sugerencias: solo los defectos que salieron ese día (hasta el corte), con sus piezas
    const sugerencias = useMemo(() => [...(auto?.defectos || [])]
        .sort((x, y) => y.cantidad - x.cantidad || x.nombre.localeCompare(y.nombre))
        .map(d => `${d.nombre} (${d.cantidad})`), [auto]);
    const quitarAgregado = (i: number) => setM(p => ({ ...p, agregados: (p.agregados || []).filter((_, j) => j !== i) }));

    const alternar = (k: string) => setM(p => ({ ...p, ocultos: p.ocultos.includes(k) ? p.ocultos.filter(x => x !== k) : [...p.ocultos, k] }));

    const guardar = async () => {
        setGuardando(true);
        setMensaje(null);
        try {
            await guardarInformeCalidadMs(supabase, { id: existente?.id, fecha, corte, manual: m, auto, texto });
            setMensaje({ ok: true, texto: `Reporte ${labelCorte} del ${fechaLarga(fecha)} guardado.` });
            setRecarga(n => n + 1);
        } catch (e: any) {
            setMensaje({ ok: false, texto: e?.message || 'No se pudo guardar el informe' });
        } finally {
            setGuardando(false);
        }
    };

    const copiar = async () => {
        try {
            await navigator.clipboard.writeText(texto);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = texto;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
    };

    // Guarda y abre WhatsApp con el informe listo para elegir el grupo
    const enviarWhatsapp = async () => {
        const ventana = window.open('', '_blank');
        await guardar();
        const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    const a = auto;
    const cargandoTxt = cargando ? <Loader2 className="w-4 h-4 animate-spin text-slate-400 inline" /> : '—';
    const horaHasta = a ? new Date(Math.min(new Date(a.hasta).getTime(), Date.now())).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' }) : '';

    const listaEventos = (titulo: string, arr: DatosCalidadMs['saldos'] | undefined) => (
        <div>
            <span className="text-[11px] font-black uppercase text-slate-600">{titulo} <span className="text-slate-400">({(arr || []).reduce((s, e) => s + e.cantidad, 0)})</span></span>
            {arr && arr.length > 0 ? (
                <ul className="mt-1 space-y-0.5">
                    {arr.map(e => (
                        <li key={`${e.referencia}|${e.causa}`} className="text-xs text-slate-700 border-b border-slate-100 py-1">
                            <span className="font-bold">{e.referencia}</span> <span className="text-slate-500">({e.causa})</span>
                            {e.cantidad > 1 && <span className="font-black text-[#324354]"> × {e.cantidad}</span>}
                        </li>
                    ))}
                </ul>
            ) : <p className="text-xs text-slate-400 mt-1">{cargando ? 'Cargando…' : 'Sin registros'}</p>}
        </div>
    );

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <section className={`lg:col-span-7 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border ${existente ? 'border-amber-400 ring-4 ring-amber-100' : 'border-[#e2ded5]'} space-y-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">MS · Calidad</span>
                        <h2 className="text-lg font-black text-[#324354] mt-1.5">Reporte de calidad hora a hora</h2>
                        <p className="text-xs text-slate-500 capitalize">{fechaLarga(fecha)}</p>
                    </div>
                    <div className="flex items-end gap-2">
                        {existente && (
                            <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded-md px-2 py-1" title={`Guardado por ${existente.usuario_email || '—'}`}>
                                Modo edición
                            </span>
                        )}
                        <button type="button" onClick={() => leer(fecha, corte)} disabled={cargando} className="h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1 disabled:opacity-50" title="Volver a leer Calidad MS">
                            <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} /> Actualizar
                        </button>
                        <div>
                            <label className={etiqueta}>Fecha</label>
                            <input type="date" value={fecha} max={hoyBogota()} onChange={e => e.target.value && setFecha(e.target.value)} className={`${campo} w-40`} />
                        </div>
                    </div>
                </div>

                {/* Corte del reporte */}
                <div>
                    <label className={etiqueta}>Reporte de las</label>
                    <div className="flex flex-wrap gap-1.5">
                        {CORTES_CALIDAD_MS.map(c => {
                            const guardado = informes.some(i => i.fecha === fecha && i.corte === c.id);
                            return (
                                <button key={c.id} type="button" onClick={() => setCorte(c.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-black border flex items-center gap-1 ${corte === c.id ? 'bg-[#324354] text-white border-[#324354]' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}`}>
                                    {guardado && <CheckCircle2 className={`w-3.5 h-3.5 ${corte === c.id ? 'text-emerald-300' : 'text-emerald-600'}`} />} {c.label}
                                </button>
                            );
                        })}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 flex items-start gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
                        <span>Acumulado del día: registros de <Auto fuente="Calidad MS" /> desde las 12:00 a. m. {corte === 'FIN' ? 'hasta el cierre del día' : `hasta las ${labelCorte}`}{horaHasta && fecha === hoyBogota() ? ` (datos hasta las ${horaHasta})` : ''}.</span>
                    </p>
                </div>

                {errorAuto && (
                    <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {errorAuto}</p>
                )}

                {/* 1. Indicadores */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">1. Indicadores</h3>
                    <div className="grid grid-cols-3 gap-2">
                        <Dato t="% Calidad" v={a ? (a.calidad == null ? '—' : `${a.calidad.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`) : cargandoTxt} />
                        <Dato t="Piezas revisadas" v={a ? a.revisadas : cargandoTxt} />
                        <Dato t="Enviadas a reparación" v={a ? armado.reparacion : cargandoTxt} />
                    </div>
                </div>

                {/* 2. Defectos */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-1">2. Defectos más significativos</h3>
                    <p className="text-[11px] text-slate-500 mb-2"><b className="text-[#d14747]">(R)</b> = la pieza va a reparación especial (no pasa derecho). Con el ojo puede quitar un defecto del mensaje.</p>
                    {a && armado.defectos.length === 0 && <p className="text-xs text-slate-400">Sin defectos registrados.</p>}
                    {[{ titulo: 'Top 3 defectos', lista: armado.defectos.filter(d => d.top) }, { titulo: 'Otros defectos que van a reparación', lista: armado.defectos.filter(d => !d.top) }]
                        .filter(g => g.lista.length > 0).map(g => (
                    <div key={g.titulo} className="mb-2">
                    <span className="text-[11px] font-black uppercase text-slate-600">{g.titulo}</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                        {g.lista.map(d => {
                            const k = claveDefecto(d);
                            const oculto = m.ocultos.includes(k);
                            const r = d.enReparacion > 0;
                            return (
                                <div key={k} className={`flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 ${oculto ? 'opacity-40 line-through' : ''}`}>
                                    <span className="text-slate-700 min-w-0">
                                        {d.nombre} {r && <b className="text-[#d14747] no-underline">(R)</b>}
                                    </span>
                                    <span className="flex items-center gap-1.5 shrink-0">
                                        <span className={`font-black ${r ? 'text-[#d14747]' : 'text-slate-600'}`} title={d.top && r ? `${d.enReparacion} de ${d.cantidad} van a reparación` : undefined}>{d.top ? d.cantidad : d.enReparacion}</span>
                                        <button type="button" onClick={() => alternar(k)} className="p-0.5 text-slate-400 hover:text-[#324354]" title={oculto ? 'Volver a incluir en el mensaje' : 'Quitar del mensaje'}>
                                            {oculto ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                        </button>
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                    </div>
                    ))}

                    {/* Agregar piezas a mano */}
                    <div className="mt-3 rounded-xl border border-slate-200 bg-[#F6F3EE] p-2.5">
                        <span className="text-[11px] font-black uppercase text-slate-600">Agregar defecto</span>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                            <div className="flex-1 min-w-[200px]">
                                <ConSugerencias value={nuevo.nombre} onChange={v => setNuevo(p => ({ ...p, nombre: v }))} opciones={sugerencias} placeholder="Busque un defecto del día o escríbalo…" />
                            </div>
                            <InputNumero type="number" inputMode="numeric" min={1} step={1} value={nuevo.cantidad} onChange={e => setNuevo(p => ({ ...p, cantidad: e.target.value }))}
                                onKeyDown={e => { if (e.key === 'Enter') agregarDefecto(); }} className={`${campo} w-16`} title="Piezas" />
                            <label className="flex items-center gap-1 text-xs font-bold text-[#d14747] cursor-pointer select-none" title="La pieza va a reparación especial">
                                <input type="checkbox" checked={nuevo.reparacion} onChange={e => setNuevo(p => ({ ...p, reparacion: e.target.checked }))} className="accent-[#d14747]" /> (R)
                            </label>
                            <button type="button" onClick={agregarDefecto} disabled={!nuevo.nombre.trim() || !(Number(nuevo.cantidad) > 0)} title="Agregar"
                                className="w-9 h-[34px] shrink-0 flex items-center justify-center rounded-lg bg-[#324354] text-white hover:bg-[#26333f] disabled:opacity-40 disabled:cursor-not-allowed">
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>
                        {(m.agregados || []).length > 0 && (
                            <ul className="mt-2 space-y-0.5">
                                {(m.agregados || []).map((x, i) => (
                                    <li key={i} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                                        <span>+{x.cantidad} {x.nombre} {x.reparacion && <b className="text-[#d14747]">(R)</b>} <span className="text-slate-400">· agregado a mano</span></span>
                                        <button type="button" onClick={() => quitarAgregado(i)} className="p-0.5 text-rose-600 hover:bg-rose-50 rounded" title="Quitar"><Trash2 className="w-3.5 h-3.5" /></button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                {/* 3. Destrucciones y saldos */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">3. Destrucciones y saldos</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {listaEventos('Destrucciones', a?.destrucciones)}
                        {listaEventos('Saldos', a?.saldos)}
                    </div>
                </div>

                {/* 4. Novedades */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">4. Novedades y/o observaciones</h3>
                    <textarea value={m.novedades} onChange={e => setM(p => ({ ...p, novedades: e.target.value }))} rows={4}
                        placeholder="Alarmas, novedades del proceso, piezas pendientes por reparar…" className={`${campo} font-medium`} />
                </div>

                <div className="-mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex flex-wrap items-center justify-end gap-2">
                    {mensaje && (
                        <span className={`mr-auto text-xs font-bold flex items-center gap-1.5 ${mensaje.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {mensaje.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {mensaje.texto}
                        </span>
                    )}
                    <button onClick={guardar} disabled={guardando} className="px-5 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} {existente ? 'Guardar cambios' : 'Guardar reporte'}
                    </button>
                </div>
            </section>

            <aside className="lg:col-span-5 space-y-3">
                <section className="bg-[#324354] text-white rounded-2xl p-3 shadow-sm space-y-2 lg:sticky lg:top-[100px]">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[10px] font-black uppercase tracking-wider text-white/70">Mensaje para WhatsApp</h3>
                        <div className="flex gap-1.5">
                            <button onClick={copiar} className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1">
                                {copiado ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copiado ? 'Copiado' : 'Copiar'}
                            </button>
                            <button onClick={enviarWhatsapp} disabled={guardando} className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb757] text-[#0b3d1f] text-xs font-black flex items-center gap-1 disabled:opacity-50" title="Guarda el reporte y abre WhatsApp para elegir el grupo">
                                <Send className="w-3.5 h-3.5" /> Guardar y enviar
                            </button>
                        </div>
                    </div>
                    <pre className="bg-white text-[#1f2c36] rounded-xl p-3 text-[11.5px] leading-snug whitespace-pre-wrap font-sans max-h-[calc(100vh-190px)] overflow-y-auto">{texto}</pre>
                </section>

                <section className="bg-white rounded-2xl p-3 shadow-sm border border-[#e2ded5]">
                    <h3 className="text-xs font-black text-[#324354] mb-1.5">Últimos reportes</h3>
                    {errorInformes ? (
                        <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">{errorInformes}</p>
                    ) : (
                        <>
                            <table className="w-full text-[11px]">
                                <thead className="text-[9px] uppercase text-slate-500 border-b border-slate-200">
                                    <tr><th className="text-left py-1">Fecha</th><th className="text-left">Corte</th><th className="text-left">Supervisor</th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {informes.slice(0, 15).map(r => (
                                        <tr key={r.id} onClick={() => { setFecha(r.fecha); setCorte(r.corte); }} className={`cursor-pointer hover:bg-slate-50 ${r.fecha === fecha && r.corte === corte ? 'bg-amber-50' : ''}`} title="Abrir para editar">
                                            <td className="py-1 font-bold text-slate-700">{r.fecha.split('-').reverse().join('/')}</td>
                                            <td className="text-slate-600">{CORTES_CALIDAD_MS.find(c => c.id === r.corte)?.label || r.corte}</td>
                                            <td className="text-slate-500 truncate max-w-[180px]">{r.usuario_email || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {!informes.length && <p className="text-xs text-slate-400 text-center py-4">Aún no hay reportes guardados.</p>}
                        </>
                    )}
                </section>
            </aside>
        </div>
    );
}
