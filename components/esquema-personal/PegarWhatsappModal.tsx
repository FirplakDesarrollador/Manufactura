'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, MessageCircle, X } from 'lucide-react';
import type { Empleado, Esquema, PlantaEsquema, Turno } from '@/lib/esquema-personal';
import { Ajustes, FilaPlan, MensajeLeido, PlanHorario, aplicarHorario, leerMensaje, planificar, textoHora } from '@/lib/esquema-whatsapp';

// Pegar el horario que mandan los supervisores por WhatsApp: cada persona pasa al turno de su horario,
// en el puesto de su sección. Primero se revisa y luego se aplica.
export default function PegarWhatsappModal({ planta, esq, empleados, email, nombreDe, onCerrar, onAplicado }: {
    planta: PlantaEsquema;
    esq: Esquema;
    empleados: Empleado[];
    email?: string;
    nombreDe: (id: number | null) => string;
    onCerrar: () => void;
    onAplicado: (resumen: string) => void;
}) {
    const [texto, setTexto] = useState('');
    const [leido, setLeido] = useState<MensajeLeido | null>(null);
    const [ajustes, setAjustes] = useState<Ajustes>({});
    const [omitidas, setOmitidas] = useState<Set<number>>(new Set());
    const [aplicando, setAplicando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !aplicando) onCerrar(); };
        window.addEventListener('keydown', esc);
        return () => window.removeEventListener('keydown', esc);
    }, [onCerrar, aplicando]);

    const revisar = () => {
        setError(null);
        setAjustes({});
        setOmitidas(new Set());
        const l = leerMensaje(texto);
        if (!l.personas.length) { setLeido(null); setError('No se encontró ninguna persona con horario. Cada persona debe tener su hora de entrada y de salida (ej. "-Wilson Copete 6:20 am a 1:40 pm").'); return; }
        setLeido(l);
    };

    const plan = useMemo<PlanHorario | null>(() => (leido ? planificar(leido, esq, empleados, planta.planta_th, ajustes) : null), [leido, esq, empleados, planta.planta_th, ajustes]);
    const filas = plan?.filas ?? [];
    const aplicables = filas.filter(f => (f.estado === 'mover' || f.estado === 'nuevo') && !omitidas.has(f.i));
    const turnoNum = (t: Turno | null | undefined) => (t ? `T${esq.turnos.findIndex(x => x.id === t.id) + 1}` : '-');
    const puestoNombre = (id: number) => esq.puestos.find(p => p.id === id)?.nombre || '';

    const cambiar = (tipo: keyof Ajustes, i: number, v: number | null) => setAjustes(a => ({ ...a, [tipo]: { ...(a[tipo] || {}), [i]: v } }));
    const alternar = (i: number) => setOmitidas(s => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });

    const aplicar = async () => {
        setAplicando(true);
        setError(null);
        try {
            if (!plan) return;
            const r = await aplicarHorario(planta.id, esq, plan, omitidas, nombreDe, email);
            onAplicado(`Horario de WhatsApp aplicado: ${r.movidos} persona(s) reubicadas${r.filas ? `, ${r.filas} fila(s) nueva(s)` : ''}${r.salen ? `, ${r.salen} salen del esquema (quedan en Sin ubicar)` : ''}.`);
        } catch (e) {
            setError((e as Error).message || 'No se pudo aplicar el horario');
        } finally {
            setAplicando(false);
        }
    };

    const ESTADOS: Record<FilaPlan['estado'], { t: string; c: string }> = {
        sin_cambio: { t: 'Sin cambio', c: 'text-slate-500 bg-slate-100' },
        mover: { t: 'Se mueve', c: 'text-[#324354] bg-[#324354]/10' },
        nuevo: { t: 'Entra al esquema', c: 'text-emerald-800 bg-emerald-50' },
        conflicto: { t: 'Puesto repetido', c: 'text-rose-700 bg-rose-50' },
        sin_persona: { t: 'Elegir persona', c: 'text-amber-800 bg-amber-50' },
        sin_turno: { t: 'Sin turno', c: 'text-rose-700 bg-rose-50' },
        sin_puesto: { t: 'Elegir puesto', c: 'text-amber-800 bg-amber-50' },
        repetido: { t: 'Repetido', c: 'text-slate-500 bg-slate-100' }
    };
    const resumen = {
        mover: filas.filter(f => f.estado === 'mover' || f.estado === 'nuevo').length,
        igual: filas.filter(f => f.estado === 'sin_cambio').length,
        revisar: filas.filter(f => !['mover', 'nuevo', 'sin_cambio', 'repetido'].includes(f.estado) || !f.exacto).length
    };
    const activos = useMemo(() => empleados.filter(e => e.activo).sort((a, b) => a.nombre.localeCompare(b.nombre)), [empleados]);
    const etiquetaEmp = (e: Empleado) => `${e.nombre}${e.planta ? ` · ${e.planta}` : ''}`;
    const sel = 'w-full border border-slate-300 rounded-md px-1.5 py-1 text-[12px] font-bold text-[#324354] bg-white outline-none focus:border-[#324354]';

    return (
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget && !aplicando) onCerrar(); }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
                <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-slate-100">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">{planta.codigo} · Pegar horario</span>
                        <h3 className="text-xl font-black text-[#324354] mt-1.5 flex items-center gap-2"><MessageCircle className="w-5 h-5 text-[#59a96a]" /> Horario desde WhatsApp</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">Cada persona pasa al turno de su horario (misma duración de jornada y, si hay varios, el que empieza más cerca) y a un puesto de su sección; si no alcanzan, se crean filas.</p>
                    </div>
                    <button type="button" onClick={onCerrar} disabled={aplicando} title="Cerrar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-3">
                    {!leido ? (
                        <>
                            <textarea value={texto} onChange={e => setTexto(e.target.value)} autoFocus rows={14}
                                placeholder={'Pegue aquí el mensaje del supervisor, por ejemplo:\n\nDesmolde\n-Wilson Copete 6:20 AM a 1:40 pm\n-Johan Bejarano\n7:15 am a 4:27 pm'}
                                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium text-[#324354] outline-none focus:border-[#324354] resize-y" />
                            <div className="text-[11px] text-slate-500 space-y-0.5">
                                <p><b>Turnos del esquema:</b> {esq.turnos.map(t => `${turnoNum(t)} ${t.horario || 'sin horario'}`).join(' · ')}</p>
                                <p>Los errores de pocos minutos (ej. 3:13 en vez de 3:12) cuentan como el mismo turno.</p>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-black">
                                <span className="px-2 py-1 rounded-md bg-[#324354]/10 text-[#324354]">{resumen.mover} cambian</span>
                                <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-600">{resumen.igual} sin cambio</span>
                                {resumen.revisar > 0 && <span className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> {resumen.revisar} por revisar</span>}
                                <button type="button" onClick={() => setLeido(null)} className="ml-auto px-2.5 py-1 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">Cambiar el mensaje</button>
                            </div>
                            <datalist id="wpp-empleados">{activos.map(e => <option key={e.id} value={etiquetaEmp(e)} />)}</datalist>
                            <div className="border border-slate-200 rounded-xl overflow-x-auto">
                                <table className="w-full text-[12px] min-w-[900px]">
                                    <thead className="bg-[#324354] text-white text-[10px] uppercase tracking-wider">
                                        <tr>
                                            <th className="w-8 px-2 py-1.5" />
                                            <th className="text-left px-2 py-1.5">Mensaje</th>
                                            <th className="text-left px-2 py-1.5 w-[220px]">Persona (Talento Humano)</th>
                                            <th className="text-left px-2 py-1.5">Horario → turno</th>
                                            <th className="text-left px-2 py-1.5">Hoy</th>
                                            <th className="text-left px-2 py-1.5 w-[200px]">Queda en</th>
                                            <th className="text-left px-2 py-1.5">Estado</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filas.map(f => {
                                            const aplica = f.estado === 'mover' || f.estado === 'nuevo';
                                            const est = ESTADOS[f.estado];
                                            return (
                                                <tr key={f.i} className={`border-t border-slate-100 align-top ${aplica && omitidas.has(f.i) ? 'opacity-50' : ''}`}>
                                                    <td className="px-2 py-1.5 text-center">
                                                        {aplica && <input type="checkbox" checked={!omitidas.has(f.i)} onChange={() => alternar(f.i)} className="w-4 h-4 accent-[#324354] mt-1" title="Aplicar este cambio" />}
                                                    </td>
                                                    <td className="px-2 py-1.5">
                                                        <span className="block font-bold text-[#324354]">{f.linea.nombre}</span>
                                                        <span className="block text-[10px] text-slate-400">{f.linea.seccion || 'Sin sección'}</span>
                                                    </td>
                                                    <td className="px-2 py-1.5">
                                                        {f.opciones.length === 1 && f.empleadoId === f.opciones[0].id ? (
                                                            <span className="font-semibold text-[#324354]">{f.opciones[0].nombre}</span>
                                                        ) : f.opciones.length ? (
                                                            <select value={f.empleadoId ?? ''} onChange={e => cambiar('empleado', f.i, e.target.value ? Number(e.target.value) : null)} className={sel}>
                                                                <option value="">Elegir… ({f.opciones.length} opciones)</option>
                                                                {f.opciones.map(e => <option key={e.id} value={e.id}>{e.nombre}{e.planta ? ` · ${e.planta}` : ''}</option>)}
                                                            </select>
                                                        ) : (
                                                            <>
                                                                {f.empleadoId != null
                                                                    ? <span className="block font-semibold text-[#324354]">{empleados.find(e => e.id === f.empleadoId)?.nombre}</span>
                                                                    : <span className="block text-[10px] text-rose-700 font-bold">No se encontró con ese nombre en Talento Humano</span>}
                                                                <input list="wpp-empleados" placeholder="Buscar persona…" className={`${sel} mt-1 font-semibold`}
                                                                    onChange={e => { const v = e.target.value.trim(); const emp = activos.find(x => etiquetaEmp(x) === v); if (emp) cambiar('empleado', f.i, emp.id); else if (!v) cambiar('empleado', f.i, null); }} />
                                                            </>
                                                        )}
                                                    </td>
                                                    <td className="px-2 py-1.5 whitespace-nowrap">
                                                        <span className="text-slate-600">{textoHora(f.linea.inicio)} – {textoHora(f.linea.fin)}</span>
                                                        <span className="block font-black text-[#324354]">{f.turno ? `${turnoNum(f.turno)} · ${f.turno.horario || ''}` : 'Sin turno'}</span>
                                                        {f.turno && !f.exacto && <span className="text-[10px] font-bold text-amber-700">Turno más cercano: confirme</span>}
                                                    </td>
                                                    <td className="px-2 py-1.5 text-slate-600">
                                                        {f.actual ? `${puestoNombre(f.actual.puesto_id)} · ${turnoNum(esq.turnos.find(t => t.id === f.actual!.turno_id))}` : <span className="text-slate-400">No está en este esquema</span>}
                                                    </td>
                                                    <td className="px-2 py-1.5">
                                                        {f.empleadoId != null && f.turno && f.estado !== 'repetido' ? (
                                                            <select value={f.destino?.puesto.id ?? ''} onChange={e => cambiar('puesto', f.i, e.target.value ? Number(e.target.value) : null)} className={sel}>
                                                                {!f.destino && <option value="">Elegir puesto…</option>}
                                                                {f.destino?.filaNueva && <option value={f.destino.puesto.id}>{f.destino.puesto.nombre} (fila nueva)</option>}
                                                                {f.puestosSugeridos.length > 0 && (
                                                                    <optgroup label={`Sección «${f.linea.seccion}»`}>
                                                                        {f.puestosSugeridos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                                                                    </optgroup>
                                                                )}
                                                                <optgroup label="Todos los puestos">
                                                                    {esq.puestos.filter(p => !f.puestosSugeridos.includes(p)).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                                                                </optgroup>
                                                            </select>
                                                        ) : <span className="text-slate-400">-</span>}
                                                    </td>
                                                    <td className="px-2 py-1.5">
                                                        <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${est.c}`}>{est.t}</span>
                                                        {f.estado === 'conflicto' && (
                                                            <span className="block text-[10px] text-rose-700 mt-0.5">Otra persona del mensaje ya va en ese puesto y turno: elija otro</span>
                                                        )}
                                                        {f.estado === 'repetido' && <span className="block text-[10px] text-slate-500 mt-0.5">Ya aparece antes en el mensaje</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            {leido.sinLeer.length > 0 && (
                                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                                    <b>Líneas que no se pudieron leer</b> (no tienen hora de entrada y de salida): {leido.sinLeer.join(' · ')}
                                </div>
                            )}
                            {plan && plan.nuevasFilas.length > 0 && (
                                <div className="rounded-xl border border-[#324354]/20 bg-[#324354]/5 px-3 py-2 text-[11px] text-[#324354]">
                                    <b>Filas nuevas</b> (no alcanzan las celdas de la sección): {plan.nuevasFilas.map(n => `${n.nombre}${n.seccion_id ? ` · ${esq.secciones.find(x => x.id === n.seccion_id)?.nombre || ''}` : ''}`).join(' · ')}
                                </div>
                            )}
                            {plan && plan.salen.length > 0 && (
                                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
                                    <b>Salen del esquema ({plan.salen.length})</b>: estaban en esas secciones y turnos pero no aparecen en el mensaje; quedan en «Sin ubicar».
                                    <span className="block mt-0.5 font-semibold">{plan.salen.map(a => `${nombreDe(a.empleado_id)} (${puestoNombre(a.puesto_id)} · ${turnoNum(esq.turnos.find(t => t.id === a.turno_id))})`).join(' · ')}</span>
                                </div>
                            )}
                            <p className="text-[10px] text-slate-500">El mensaje manda: cada sección se vuelve a llenar con las personas del mensaje, sin importar quién esté hoy. Las demás secciones y turnos no cambian. Nada se borra: queda en el historial.</p>
                        </>
                    )}
                    {error && <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 shrink-0" /> {error}</p>}
                </div>

                <div className="flex items-center justify-end gap-2 px-4 sm:px-5 py-3 bg-[#F6F3EE] border-t border-[#e2ded5]">
                    <button type="button" onClick={onCerrar} disabled={aplicando} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">Cancelar</button>
                    {!leido ? (
                        <button type="button" onClick={revisar} disabled={!texto.trim()} className="px-4 py-2 rounded-lg bg-[#324354] text-white text-sm font-black hover:bg-[#254153] disabled:opacity-40">Revisar</button>
                    ) : (
                        <button type="button" onClick={aplicar} disabled={aplicando || (!aplicables.length && !plan?.salen.length)} className="px-4 py-2 rounded-lg bg-[#324354] text-white text-sm font-black hover:bg-[#254153] disabled:opacity-40 flex items-center gap-1.5">
                            {aplicando ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Aplicar {aplicables.length} cambio(s){plan?.salen.length ? ` y ${plan.salen.length} salida(s)` : ''}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
