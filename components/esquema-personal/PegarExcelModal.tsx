'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, Loader2, X } from 'lucide-react';
import type { Empleado, Esquema, PlantaEsquema } from '@/lib/esquema-personal';
import { CambioCelda, CambioNovedad, Pegado, aplicarPegado, candidatos, crearFaltantes, leerPegado, normalizar } from '@/lib/esquema-pegar';

// Actualiza el esquema copiando el bloque del Excel y pegándolo aquí: primero se revisa y luego se aplica
export default function PegarExcelModal({ planta, esq, empleados, email, nombreDe, onCerrar, onAplicado, onEstructura }: {
    planta: PlantaEsquema;
    esq: Esquema;
    empleados: Empleado[];
    email?: string;
    nombreDe: (id: number | null) => string;
    onCerrar: () => void;
    onAplicado: (resumen: string) => void;
    onEstructura: () => void;   // se crearon puestos o turnos: el esquema se vuelve a leer
}) {
    const [texto, setTexto] = useState('');
    const [pegado, setPegado] = useState<Pegado | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [mapa, setMapa] = useState<number[]>([]);                       // columna del Excel → índice del turno (-1 = no usar)
    const [eleccion, setEleccion] = useState<Record<string, number | null>>({});   // nombre del Excel → persona de TH
    const [aplicando, setAplicando] = useState(false);
    const [creando, setCreando] = useState(false);

    useEffect(() => {
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !aplicando) onCerrar(); };
        window.addEventListener('keydown', esc);
        return () => window.removeEventListener('keydown', esc);
    }, [onCerrar, aplicando]);

    const revisar = (t: string) => {
        setError(null);
        setPegado(null);
        if (!t.trim()) return;
        try {
            const p = leerPegado(t, esq);
            setPegado(p);
            // Las columnas con datos se asignan en orden a los turnos del esquema
            let siguiente = 0;
            setMapa(p.columnas.map((_, i) => (p.conDatos[i] && siguiente < esq.turnos.length ? siguiente++ : -1)));
            // Personas: se eligen solas cuando hay una sola opción (o una sola de esta planta)
            const plantas = (planta.planta_th || '').split(',').map(normalizar).filter(Boolean);
            const nombres = new Set<string>();
            p.filas.forEach(f => f.valores.forEach(v => { if (v?.estado === 'ocupado') nombres.add(v.texto); }));
            p.novedades?.forEach(n => nombres.add(n.texto));
            const yaEnEsquema = new Set<number>([...esq.asignaciones.map(a => a.empleado_id), ...esq.novedades.map(n => n.empleado_id)].filter((x): x is number => x != null));
            const el: Record<string, number | null> = {};
            nombres.forEach(n => {
                const c = candidatos(n, empleados, planta.planta_th);
                const dePlanta = c.filter(e => plantas.includes(normalizar(e.planta || '')));
                const enEsquema = c.filter(e => yaEnEsquema.has(e.id));
                el[normalizar(n)] = c.length === 1 ? c[0].id : dePlanta.length === 1 ? dePlanta[0].id : enEsquema.length === 1 ? enEsquema[0].id : null;
            });
            setEleccion(el);
        } catch (e) {
            setError((e as Error).message);
        }
    };

    // Al crear puestos o turnos el esquema se recarga: se vuelve a revisar lo pegado
    const [versionEsq, setVersionEsq] = useState(esq);
    useEffect(() => {
        if (esq !== versionEsq) { setVersionEsq(esq); if (pegado) revisar(texto); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [esq]);

    // Columnas con datos que no tienen turno en el esquema: se pueden crear como turnos nuevos
    const turnosPorCrear = pegado ? pegado.columnas.filter((_, i) => pegado.conDatos[i] && mapa[i] === -1) : [];
    const crearEstructura = async () => {
        if (!pegado) return;
        setCreando(true);
        setError(null);
        try {
            await crearFaltantes(planta.id, esq, turnosPorCrear, pegado.faltantes, email);
            onEstructura();
        } catch (e) {
            setError((e as Error).message || 'No se pudieron crear los puestos');
        } finally {
            setCreando(false);
        }
    };

    const personaDe = (t: string) => eleccion[normalizar(t)] ?? null;

    // Nombres que necesitan revisión (no encontrados o con varias opciones)
    const porRevisar = useMemo(() => {
        if (!pegado) return [];
        const vistos = new Map<string, string>();
        pegado.filas.forEach(f => f.valores.forEach(v => { if (v?.estado === 'ocupado') vistos.set(normalizar(v.texto), v.texto); }));
        pegado.novedades?.forEach(n => vistos.set(normalizar(n.texto), n.texto));
        return [...vistos.entries()]
            .map(([k, t]) => ({ k, t, opciones: candidatos(t, empleados, planta.planta_th) }))
            .filter(x => x.opciones.length !== 1 || eleccion[x.k] == null);
    }, [pegado, empleados, planta.planta_th, eleccion]);

    const turnoRepetido = mapa.filter(i => i >= 0).length !== new Set(mapa.filter(i => i >= 0)).size;

    // Celdas que cambian
    const { cambios, pendientes, iguales } = useMemo(() => {
        const cambios: CambioCelda[] = [];
        let pendientes = 0, iguales = 0;
        if (!pegado) return { cambios, pendientes, iguales };
        const celdas = new Map(esq.asignaciones.map(a => [`${a.puesto_id}-${a.turno_id}`, a]));
        for (const f of pegado.filas) {
            f.valores.forEach((v, k) => {
                const ti = mapa[k];
                if (ti == null || ti < 0) return;
                const turno = esq.turnos[ti];
                const actual = celdas.get(`${f.puesto.id}-${turno.id}`) || null;
                let nuevo: CambioCelda['nuevo'] = null;
                if (v) {
                    const id = v.estado === 'ocupado' ? personaDe(v.texto) : null;
                    if (v.estado === 'ocupado' && id == null) { pendientes++; return; }
                    nuevo = { estado: v.estado!, empleadoId: id, nuevo: v.nuevo };
                }
                const igual = (!actual && !nuevo) || (!!actual && !!nuevo && actual.estado === nuevo.estado && (actual.empleado_id ?? null) === (nuevo.empleadoId ?? null) && actual.nuevo === nuevo.nuevo);
                if (igual) iguales++;
                else cambios.push({ puesto: f.puesto, turno, actual, nuevo });
            });
        }
        return { cambios, pendientes, iguales };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pegado, mapa, eleccion, esq]);

    const cambioNov = useMemo((): CambioNovedad | null => {
        if (!pegado?.novedades) return null;
        const deseadas = new Map<number, string>();
        pegado.novedades.forEach(n => { const id = personaDe(n.texto); if (id != null) deseadas.set(id, n.observacion); });
        const actuales = new Map(esq.novedades.map(n => [n.empleado_id, n]));
        return {
            quitar: esq.novedades.filter(n => !deseadas.has(n.empleado_id)),
            editar: [...deseadas].filter(([id, o]) => actuales.has(id) && (actuales.get(id)!.observacion || '') !== o).map(([id, o]) => ({ n: actuales.get(id)!, observacion: o })),
            agregar: [...deseadas].filter(([id]) => !actuales.has(id)).map(([id, o]) => ({ empleadoId: id, observacion: o }))
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pegado, eleccion, esq]);

    const totalNov = cambioNov ? cambioNov.quitar.length + cambioNov.editar.length + cambioNov.agregar.length : 0;
    const contenidoDe = (c: CambioCelda['nuevo'] | null, a?: CambioCelda['actual']) => {
        const estado = c ? c.estado : a?.estado;
        const id = c ? c.empleadoId : a?.empleado_id ?? null;
        if (!c && !a) return 'vacío';
        return estado === 'vacante' ? 'Vacante' : estado === 'vacante_no_activa' ? 'Vacante no activa' : nombreDe(id);
    };

    const aplicar = async () => {
        setAplicando(true);
        setError(null);
        try {
            await aplicarPegado(planta.id, cambios, totalNov ? cambioNov : null, email);
            onAplicado(`Esquema actualizado desde Excel: ${cambios.length} celdas${totalNov ? ` y ${totalNov} novedades` : ''}.`);
        } catch (e) {
            setError((e as Error).message || 'No se pudo aplicar');
            setAplicando(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget && !aplicando) onCerrar(); }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#e2ded5]">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">{planta.codigo}</span>
                        <h3 className="text-xl font-black text-[#324354] mt-1.5 flex items-center gap-2"><ClipboardPaste className="w-5 h-5" /> Actualizar desde Excel</h3>
                        <p className="text-xs text-slate-500 mt-0.5">En Excel seleccione desde la celda <b>PUESTO</b> hasta la última fila (incluya <b>Personal con novedades</b> si también quiere actualizarlas), copie con Ctrl+C y pegue aquí con Ctrl+V.</p>
                    </div>
                    <button type="button" onClick={onCerrar} disabled={aplicando} title="Cerrar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-5 h-5" /></button>
                </div>

                <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                    {!pegado && (
                        <textarea autoFocus value={texto} placeholder="Pegue aquí el bloque copiado del Excel (Ctrl+V)…"
                            onChange={e => setTexto(e.target.value)}
                            onPaste={e => { const t = e.clipboardData.getData('text'); setTexto(t); setTimeout(() => revisar(t), 0); e.preventDefault(); }}
                            className="w-full h-56 border-2 border-dashed border-slate-300 rounded-xl p-3 text-xs font-mono outline-none focus:border-[#324354] bg-[#F6F3EE]/40" />
                    )}
                    {error && <p className="text-sm font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {error}</p>}

                    {pegado && (
                        <>
                            {/* Columnas del Excel → turnos del esquema */}
                            <div>
                                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Turnos</h4>
                                <div className="grid sm:grid-cols-2 gap-2">
                                    {pegado.columnas.map((c, i) => (
                                        <label key={i} className="flex items-center gap-2 text-xs border border-[#e2ded5] rounded-lg px-2.5 py-1.5">
                                            <span className="flex-1 min-w-0 truncate font-bold text-slate-600" title={c}>{c}</span>
                                            <span className="text-slate-400">→</span>
                                            <select value={mapa[i]} onChange={e => setMapa(m => m.map((x, j) => (j === i ? Number(e.target.value) : x)))}
                                                className="border border-slate-300 rounded px-1.5 py-1 font-bold text-[#324354] outline-none">
                                                {esq.turnos.map((t, ti) => <option key={t.id} value={ti}>Turno {ti + 1}{t.horario ? ` · ${t.horario}` : ''}</option>)}
                                                <option value={-1}>No usar</option>
                                            </select>
                                        </label>
                                    ))}
                                </div>
                                {turnoRepetido && <p className="text-xs font-bold text-rose-700 mt-1">Dos columnas apuntan al mismo turno.</p>}
                            </div>

                            {/* Nombres por revisar */}
                            {porRevisar.length > 0 && (
                                <div className="border border-[#deb841] bg-[#deb841]/10 rounded-xl p-3">
                                    <h4 className="text-xs font-black text-[#324354] mb-2">Elija la persona de Talento Humano ({porRevisar.length}) · si no la elige, esa celda queda como está</h4>
                                    <div className="space-y-1.5">
                                        {porRevisar.map(x => (
                                            <div key={x.k} className="flex flex-wrap items-center gap-2 text-xs">
                                                <span className="w-48 font-bold text-slate-700 truncate" title={x.t}>{x.t}</span>
                                                {x.opciones.length ? (
                                                    <select value={eleccion[x.k] ?? ''} onChange={e => setEleccion(m => ({ ...m, [x.k]: e.target.value ? Number(e.target.value) : null }))}
                                                        className="flex-1 min-w-[200px] border border-slate-300 rounded px-1.5 py-1 font-bold text-[#324354] bg-white">
                                                        <option value="">— Elegir —</option>
                                                        {x.opciones.map(o => <option key={o.id} value={o.id}>{o.nombre} · {o.cargo || 'sin cargo'} · {o.planta || 'sin planta'}</option>)}
                                                    </select>
                                                ) : (
                                                    <input list="pegar-empleados" placeholder="No se encontró: escriba el nombre…"
                                                        onChange={e => { const emp = empleados.find(o => o.nombre === e.target.value); setEleccion(m => ({ ...m, [x.k]: emp ? emp.id : null })); }}
                                                        className="flex-1 min-w-[200px] border border-slate-300 rounded px-1.5 py-1 font-bold text-[#324354] bg-white" />
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    <datalist id="pegar-empleados">{empleados.map(e => <option key={e.id} value={e.nombre} />)}</datalist>
                                </div>
                            )}

                            {(pegado.faltantes.length > 0 || turnosPorCrear.length > 0) && (
                                <div className="border border-[#324354]/30 bg-[#F6F3EE] rounded-xl p-3 text-xs">
                                    <p className="font-bold text-[#324354]">
                                        {esq.puestos.length ? 'El Excel trae puestos o turnos que el esquema no tiene:' : 'Esta planta aún no tiene estructura. Se puede crear con lo pegado:'}
                                    </p>
                                    {turnosPorCrear.length > 0 && <p className="mt-1 text-slate-600"><b>{turnosPorCrear.length} turnos:</b> {turnosPorCrear.join(' · ')}</p>}
                                    {pegado.faltantes.length > 0 && <p className="mt-1 text-slate-600"><b>{pegado.faltantes.length} puestos:</b> {pegado.faltantes.map(p => p.nombre).join(', ')}</p>}
                                    <button type="button" onClick={crearEstructura} disabled={creando || aplicando}
                                        className="mt-2 px-3 py-1.5 rounded-lg bg-[#324354] text-white font-black flex items-center gap-1.5 disabled:opacity-40">
                                        {creando && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Crear {turnosPorCrear.length ? `${turnosPorCrear.length} turnos` : ''}{turnosPorCrear.length && pegado.faltantes.length ? ' y ' : ''}{pegado.faltantes.length ? `${pegado.faltantes.length} puestos` : ''}
                                    </button>
                                    <p className="mt-1 text-[11px] text-slate-500">Si no los crea, esas filas se omiten. Las secciones (Óvalo 1, Óvalo 2…) se agregan en “Editar estructura”.</p>
                                </div>
                            )}

                            {/* Cambios */}
                            <div>
                                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                                    Cambios en el esquema: {cambios.length} · sin cambio: {iguales}{pendientes ? ` · sin persona elegida: ${pendientes}` : ''}
                                </h4>
                                {cambios.length === 0 ? <p className="text-xs text-slate-500">El esquema ya está igual al Excel.</p> : (
                                    <div className="border border-[#e2ded5] rounded-xl max-h-64 overflow-y-auto divide-y divide-[#e2ded5]">
                                        {cambios.map((c, i) => (
                                            <div key={i} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 px-3 py-1 text-xs">
                                                <span className="font-bold text-slate-700 truncate">{c.puesto.nombre} · Turno {esq.turnos.indexOf(c.turno) + 1}</span>
                                                <span className="text-slate-400 line-through truncate">{contenidoDe(null, c.actual)}</span>
                                                <span className="font-bold text-[#324354] truncate">{contenidoDe(c.nuevo)}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {cambioNov && (
                                <div>
                                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Personal con novedades: {totalNov ? `${cambioNov.agregar.length} nuevas, ${cambioNov.editar.length} cambian, ${cambioNov.quitar.length} salen` : 'sin cambios'}</h4>
                                    {totalNov > 0 && (
                                        <div className="border border-[#e2ded5] rounded-xl divide-y divide-[#e2ded5] text-xs">
                                            {cambioNov.agregar.map(a => <div key={`a${a.empleadoId}`} className="px-3 py-1"><b className="text-[#324354]">+ {nombreDe(a.empleadoId)}</b> · {a.observacion || 'sin observación'}</div>)}
                                            {cambioNov.editar.map(e => <div key={`e${e.n.id}`} className="px-3 py-1"><b className="text-[#324354]">✎ {nombreDe(e.n.empleado_id)}</b> · {e.n.observacion || '—'} → {e.observacion || '—'}</div>)}
                                            {cambioNov.quitar.map(n => <div key={`q${n.id}`} className="px-3 py-1 text-slate-500">− {nombreDe(n.empleado_id)} · {n.observacion || ''}</div>)}
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#F6F3EE] border-t border-[#e2ded5]">
                    <span className="text-[11px] text-slate-500">Nada se borra: lo que cambia queda en el historial.</span>
                    <div className="flex gap-2">
                        {pegado ? (
                            <button type="button" disabled={aplicando} onClick={() => { setPegado(null); setTexto(''); }} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700">Pegar otro</button>
                        ) : (
                            <button type="button" onClick={onCerrar} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700">Cancelar</button>
                        )}
                        {pegado ? (
                            <button type="button" onClick={aplicar} disabled={aplicando || turnoRepetido || (!cambios.length && !totalNov)}
                                className="px-4 py-2 rounded-lg bg-[#324354] hover:bg-[#254153] text-white text-sm font-black flex items-center gap-1.5 disabled:opacity-40">
                                {aplicando ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Aplicar cambios
                            </button>
                        ) : (
                            <button type="button" onClick={() => revisar(texto)} disabled={!texto.trim()} className="px-4 py-2 rounded-lg bg-[#324354] text-white text-sm font-black disabled:opacity-40">Revisar</button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
