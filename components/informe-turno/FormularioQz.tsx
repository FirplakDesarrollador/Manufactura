'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Plus, Send, Trash2 } from 'lucide-react';
import { AgregarParo, ConSugerencias, Dato, campo, etiqueta, fechaLarga, hoyBogota } from './controles';
import { AvisoCopia, BotonCopiarGuardar, type ResultadoGuardar, useCopiarGuardar } from './CopiarGuardar';
import AusentismoFila from './AusentismoFila';
import InputNumero from '@/components/ui/InputNumero';
import { supabase } from '@/lib/supabase';
import { sincronizarAusentismosTH } from '@/lib/informe-turno/ausentismosTH';
import {
    CAUSAS_REFLEJADO_QZ, MOTIVOS_AUSENTISMO_QZ, SIN_PROGRAMACION, TOLERANCIA_REFLEJADOS_QZ_MIN, aNum, acabadoQz, cargarInformesQz, cargarPersonasQz,
    construirTextoQz, guardarInformeQz, manualVacioQz, tiempoAReflejarQz, type CampoQz, type InformeQzGuardado, type ManualQz
} from '@/lib/informe-turno/qz';
import { registrarProductividadDesdeInformeQz, valoresBaseQz } from '@/lib/productividad/desdeInformeQz';

type ListaParos = 'parosReales' | 'reflejados';
const clave = (c: string) => c.trim().toLowerCase().replace(/\s+/g, ' ');
const mensajeDe = (e: unknown, defecto: string) => (e as { message?: string })?.message || defecto;

// Informe de Turno → QZ (Quarzstone y RTM). Al guardar también queda en Productividad como RTM / Quarzstone.
export default function FormularioQz() {
    const [fecha, setFecha] = useState(hoyBogota());
    const [informes, setInformes] = useState<InformeQzGuardado[]>([]);
    const [errorInformes, setErrorInformes] = useState<string | null>(null);
    const [listaLeida, setListaLeida] = useState(false);
    const [recarga, setRecarga] = useState(0);
    const [personas, setPersonas] = useState<string[]>([]);
    const [m, setM] = useState<ManualQz>(manualVacioQz());
    const [cargandoBase, setCargandoBase] = useState(true);
    const [errorBase, setErrorBase] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState<ResultadoGuardar | null>(null);

    // Mismo atajo de MS y FV: la app de Talento Humano recibe el correo del usuario
    const abrirTalentoHumano = async () => {
        const ventana = window.open('', '_blank');
        const { data } = await supabase.auth.getUser();
        const url = `https://talentohumano.vercel.app?email=${encodeURIComponent(data.user?.email || '')}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    useEffect(() => {
        let vivo = true;
        cargarPersonasQz().then(d => { if (vivo) setPersonas(d); }).catch(() => { /* si falla, el nombre se escribe a mano */ });
        return () => { vivo = false; };
    }, []);

    useEffect(() => {
        let vivo = true;
        cargarInformesQz(supabase)
            .then(d => { if (vivo) { setInformes(d); setErrorInformes(null); } })
            .catch(e => { if (vivo) setErrorInformes(mensajeDe(e, 'No se pudieron cargar los informes')); })
            .finally(() => { if (vivo) setListaLeida(true); });
        return () => { vivo = false; };
    }, [recarga]);

    const existente = useMemo(() => informes.find(i => i.fecha === fecha) || null, [informes, fecha]);
    const cargando = !listaLeida || cargandoBase;

    // Al cambiar de fecha: el informe guardado, o uno nuevo con la meta, el tiempo y las personas del último día.
    // El aviso de guardado se quita al cambiar la fecha, no al recargar la lista después de guardar.
    useEffect(() => { setMensaje(null); }, [fecha]);
    useEffect(() => {
        if (!listaLeida) return;
        let vivo = true;
        const g = existente?.datos?.manual;
        setM({ ...manualVacioQz(), ...g });
        setErrorBase(null);
        if (g) { setCargandoBase(false); return; }
        setCargandoBase(true);
        valoresBaseQz(fecha)
            .then(b => { if (vivo) setM(p => ({ ...p, meta: p.meta || b.meta, tiempo: p.tiempo || b.tiempo, moTeorica: p.moTeorica || b.moTeorica })); })
            .catch(e => { if (vivo) setErrorBase(mensajeDe(e, 'No se pudo leer Productividad')); })
            .finally(() => { if (vivo) setCargandoBase(false); });
        return () => { vivo = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fecha, existente?.id, listaLeida]);

    const texto = useMemo(() => construirTextoQz(fecha, m), [fecha, m]);
    const ausentes = m.ausentismos.filter(x => x.nombre.trim()).length;
    const total = acabadoQz(m), meta = aNum(m.meta);
    const prod = total == null || !meta ? null : (total / meta) * 100;
    const reflejar = tiempoAReflejarQz(m);
    const reflejado = m.reflejados.reduce((s, p) => s + (aNum(p.minutos) ?? 0), 0);
    const excedido = reflejar != null && reflejado > reflejar + TOLERANCIA_REFLEJADOS_QZ_MIN;

    const usadas = (l: ListaParos, excepto = -1) => new Set(m[l].filter((p, j) => j !== excepto && p.causa.trim()).map(p => clave(p.causa)));
    const repetidos = (['parosReales', 'reflejados'] as ListaParos[]).some(l => m[l].some((p, i) => p.causa.trim() !== '' && usadas(l, i).has(clave(p.causa))));
    const setParo = (l: ListaParos, i: number, c: Partial<{ minutos: string; causa: string }>) => setM(p => ({ ...p, [l]: p[l].map((x, j) => (j === i ? { ...x, ...c } : x)) }));
    // Un paro reflejado nuevo propone los minutos que faltan por reflejar
    const agregar = (l: ListaParos, causa: string) => {
        const resta = l === 'reflejados' && reflejar != null ? Math.max(0, reflejar - reflejado) : 0;
        setM(p => ({ ...p, [l]: [...p[l], { causa, minutos: resta ? String(resta) : '' }] }));
    };

    // Lo que impide guardar (null = todo bien)
    const validar = (): ResultadoGuardar | null => {
        if (cargando) return { ok: false, texto: 'Se están leyendo los datos. Intente de nuevo en unos segundos.' };
        if (!(Number(aNum(m.meta)) > 0) || !(Number(aNum(m.tiempo)) > 0)) return { ok: false, texto: 'Escriba la meta de piezas y el tiempo laborado.' };
        if (total == null) return { ok: false, texto: 'Falta el acabado de Quarzstone o RTM. Si no hubo piezas, escriba 0.' };
        if (repetidos) return { ok: false, texto: 'Hay paros repetidos con la misma descripción. Sume los minutos en una sola fila y quite la repetida.' };
        if (excedido) return { ok: false, texto: `Los paros reflejados suman ${reflejado} min y el tiempo a reflejar es ${reflejar} min. Ajuste los minutos.` };
        return null;
    };
    const avisar = (r: ResultadoGuardar) => { setMensaje(r); return r; };
    const guardar = async (): Promise<ResultadoGuardar> => {
        const falta = validar();
        if (falta) return avisar(falta);
        setGuardando(true);
        setMensaje(null);
        try {
            // Si Talento Humano o Productividad fallan, el informe se guarda igual y se avisa
            const th = await sincronizarAusentismosTH(m.ausentismos, fecha, 'Marmol sintetico', 'Informe de Turno QZ');
            const manual = { ...m, ausentismos: th.filas };
            setM(p => ({ ...p, ausentismos: th.filas }));
            await guardarInformeQz(supabase, { id: existente?.id, fecha, manual, texto });
            let ok = true, enProd = ' También quedó registrado en Productividad.';
            try {
                const { data } = await supabase.auth.getUser();
                await registrarProductividadDesdeInformeQz(fecha, manual, data.user?.email ?? null);
            } catch (e) {
                ok = false;
                enProd = ` No se pudo registrar en Productividad: ${mensajeDe(e, String(e))}`;
            }
            setListaLeida(false);
            setRecarga(n => n + 1);
            return avisar({ ok, texto: `Informe del ${fechaLarga(fecha)} guardado.${enProd}${th.resumen}` });
        } catch (e) {
            return avisar({ ok: false, texto: mensajeDe(e, 'No se pudo guardar el informe') });
        } finally {
            setGuardando(false);
        }
    };

    const { estado, aviso, copiarGuardar } = useCopiarGuardar({ clave: fecha, fecha, texto, manual: m, existente, guardar, validar, cargando });
    const enviarWhatsapp = async () => {
        if (validar()) return guardar();
        const ventana = window.open('', '_blank');
        await guardar();
        const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    const numero = (k: CampoQz, label: string) => (
        <div className="min-w-0">
            <label className={`${etiqueta} truncate`} title={label}>{label}</label>
            <InputNumero type="number" inputMode="numeric" min={0} step="any" value={m[k]} onChange={e => setM(p => ({ ...p, [k]: e.target.value }))} placeholder="0" className={campo} />
        </div>
    );
    const paros = (l: ListaParos, opciones: string[]) => (
        <div className="space-y-1.5">
            {m[l].map((p, i) => {
                const repetido = p.causa.trim() !== '' && usadas(l, i).has(clave(p.causa));
                return (
                    <div key={i} className="grid grid-cols-[80px_1fr_auto] gap-2 items-start">
                        <InputNumero type="number" inputMode="decimal" min={0} step="any" value={p.minutos} onChange={e => setParo(l, i, { minutos: e.target.value })} placeholder="min" className={campo} title="Minutos" />
                        <div>
                            <ConSugerencias value={p.causa} onChange={v => setParo(l, i, { causa: v })} placeholder="Causa" opciones={opciones.filter(c => !usadas(l, i).has(clave(c)))} invalido={repetido} />
                            {repetido && <span className="text-[10px] font-bold text-rose-700">Paro repetido: sume los minutos en una sola fila.</span>}
                        </div>
                        <button type="button" onClick={() => setM(x => ({ ...x, [l]: x[l].filter((_, j) => j !== i) }))} className="w-9 h-9 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
                    </div>
                );
            })}
            <AgregarParo opciones={opciones.filter(c => !usadas(l).has(clave(c)))} onAgregar={c => agregar(l, c)} bloqueado={false} />
        </div>
    );
    const titulo = 'text-sm font-black text-[#324354] mb-2';
    const colorProd = prod == null ? '#7B8E90' : prod >= 90 ? '#59a96a' : prod >= 80 ? '#deb841' : '#d14747';
    const textoReflejar = reflejar == null ? null
        : reflejar === 0 && !reflejado ? 'Se cumplió la meta: no hay tiempo para reflejar.'
            : `Tiempo a reflejar: ${reflejar} min · Reflejado: ${reflejado} min · ${excedido ? `Se pasa por ${reflejado - reflejar} min` : reflejado >= reflejar ? 'Completo' : `Faltan ${reflejar - reflejado} min`}`;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <section className={`lg:col-span-7 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border ${existente ? 'border-amber-400 ring-4 ring-amber-100' : 'border-[#e2ded5]'} space-y-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">QZ · Quarzstone y RTM</span>
                        <h2 className="text-lg font-black text-[#324354] mt-1.5">Informe final de turno</h2>
                        <p className="text-xs text-slate-500 capitalize">{fechaLarga(fecha)}</p>
                    </div>
                    <div className="flex items-end gap-2">
                        {existente && <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded-md px-2 py-1" title={`Guardado por ${existente.usuario_email || '—'}`}>Modo edición</span>}
                        <div>
                            <label className={etiqueta}>Fecha</label>
                            <input type="date" value={fecha} max={hoyBogota()} onChange={e => e.target.value && setFecha(e.target.value)} className={`${campo} w-40`} />
                        </div>
                    </div>
                </div>

                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <h3 className="text-sm font-black text-[#324354]">1. Ausentismo <span className="text-xs font-bold text-slate-400">({ausentes})</span></h3>
                        <button type="button" onClick={abrirTalentoHumano}
                            className="px-2.5 py-1 rounded-lg border border-[#324354] text-[#324354] text-[11px] font-black hover:bg-[#324354] hover:text-white flex items-center gap-1">
                            <ExternalLink className="w-3.5 h-3.5" /> Abrir Talento Humano
                        </button>
                    </div>
                    <div className="space-y-1.5">
                        {m.ausentismos.map((x, i) => (
                            <AusentismoFila key={i} fila={x} fecha={fecha} motivos={MOTIVOS_AUSENTISMO_QZ}
                                personas={personas.filter(n => n === x.nombre || !m.ausentismos.some(o => o.nombre === n))}
                                onCambio={c => setM(p => ({ ...p, ausentismos: p.ausentismos.map((y, j) => (j === i ? { ...y, ...c } : y)) }))}
                                onQuitar={() => setM(p => ({ ...p, ausentismos: p.ausentismos.filter((_, j) => j !== i) }))} />
                        ))}
                        <button type="button" onClick={() => setM(p => ({ ...p, ausentismos: [...p.ausentismos, { nombre: '', motivo: '' }] }))} className="w-full py-1.5 rounded-lg border-2 border-dashed border-slate-300 text-xs font-bold text-slate-500 hover:border-[#324354] hover:text-[#324354] flex items-center justify-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> Agregar persona
                        </button>
                    </div>
                </div>

                <div>
                    <h3 className={titulo}>2. Producción {cargando && <Loader2 className="w-3.5 h-3.5 animate-spin inline text-slate-400" />}</h3>
                    {errorBase && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">{errorBase} Escriba la meta, el tiempo y las personas.</p>}
                    <div className="grid grid-cols-3 gap-2.5 mb-3">
                        {numero('meta', 'Meta piezas')}
                        {numero('tiempo', 'Tiempo laborado (min)')}
                        {numero('moTeorica', 'Personas')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-slate-200 p-3">
                            <span className="block text-[11px] font-black uppercase text-slate-600 mb-2">Quarzstone</span>
                            <div className="grid grid-cols-2 gap-2">{numero('qzPerforadas', 'Perforadas')}{numero('qzAcabado', 'Acabado')}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 p-3">
                            <span className="block text-[11px] font-black uppercase text-slate-600 mb-2">RTM</span>
                            <div className="grid grid-cols-2 gap-2">{numero('rtmInyeccion', 'Inyección')}{numero('rtmAcabado', 'Acabado')}</div>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-3">
                        <Dato t="Total acabado / meta" v={`${total ?? '—'} / ${meta ?? '—'}`} />
                        <Dato t="Productividad (objetivo 90 %)" v={<span style={{ color: colorProd }}>{prod == null ? '—' : `${prod.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`}</span>} />
                    </div>
                </div>

                <div>
                    <h3 className={titulo}>3. Paros reales</h3>
                    {paros('parosReales', [])}
                </div>

                <div>
                    <h3 className={titulo}>4. Paros reflejados</h3>
                    <div className="rounded-xl border border-slate-200 bg-[#F6F3EE] px-3 py-2 mb-2" title="(Meta − total acabado) × tiempo laborado ÷ meta">
                        {textoReflejar == null || reflejar == null
                            ? <p className="text-[11px] text-slate-600">Escriba el acabado (0 si no hubo piezas) para calcular el tiempo a reflejar.</p>
                            : <p className={`text-sm font-black ${excedido ? 'text-rose-700' : reflejado >= reflejar ? 'text-emerald-700' : 'text-[#324354]'}`}>{textoReflejar}</p>}
                    </div>
                    {reflejar != null && reflejar > reflejado && !usadas('reflejados').has(clave(SIN_PROGRAMACION)) && (
                        <button type="button" onClick={() => agregar('reflejados', SIN_PROGRAMACION)} className="mb-2 px-3 py-1.5 rounded-lg border border-[#324354] text-[#324354] text-xs font-black hover:bg-[#324354] hover:text-white flex items-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> Sin programación · {reflejar - reflejado} min
                        </button>
                    )}
                    {paros('reflejados', [...new Set([...(ausentes ? [`Ausentismo de ${ausentes} ${ausentes === 1 ? 'persona' : 'personas'}`] : []), ...CAUSAS_REFLEJADO_QZ, ...m.parosReales.map(p => p.causa.trim()).filter(Boolean)])])}
                </div>

                <div className="-mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex flex-wrap items-center justify-end gap-2">
                    {mensaje && (
                        <span className={`mr-auto text-xs font-bold flex items-center gap-1.5 ${mensaje.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {mensaje.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {mensaje.texto}
                        </span>
                    )}
                    <button type="button" onClick={guardar} disabled={guardando || cargando} className="px-5 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} {existente ? 'Guardar cambios' : 'Guardar informe'}
                    </button>
                </div>
            </section>

            <aside className="lg:col-span-5 space-y-3">
                <section className="bg-[#324354] text-white rounded-2xl p-3 shadow-sm space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[10px] font-black uppercase tracking-wider text-white/70">Mensaje para WhatsApp</h3>
                        <div className="flex gap-1.5">
                            <BotonCopiarGuardar estado={estado} onClick={copiarGuardar} disabled={guardando} />
                            <button type="button" onClick={enviarWhatsapp} disabled={guardando || cargando} className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb757] text-[#0b3d1f] text-xs font-black flex items-center gap-1 disabled:opacity-50" title="Guarda el informe y abre WhatsApp para elegir el grupo">
                                <Send className="w-3.5 h-3.5" /> Guardar y enviar
                            </button>
                        </div>
                    </div>
                    <AvisoCopia texto={aviso} />
                    <pre className="bg-white text-[#1f2c36] rounded-xl p-3 text-[11.5px] leading-snug whitespace-pre-wrap font-sans">{texto}</pre>
                </section>

                <section className="bg-white rounded-2xl p-3 shadow-sm border border-[#e2ded5]">
                    <h3 className="text-xs font-black text-[#324354] mb-1.5">Últimos informes</h3>
                    {errorInformes ? <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">{errorInformes}</p>
                        : !informes.length ? <p className="text-xs text-slate-400 text-center py-4">Aún no hay informes guardados.</p>
                            : informes.slice(0, 12).map(r => (
                                <button key={r.id} type="button" onClick={() => setFecha(r.fecha)} title="Abrir para editar" className={`w-full flex justify-between gap-2 px-1 py-1 text-[11px] border-b border-slate-100 last:border-0 hover:bg-slate-50 ${r.fecha === fecha ? 'bg-amber-50' : ''}`}>
                                    <span className="font-bold text-slate-700">{r.fecha.split('-').reverse().join('/')}</span>
                                    <span className="text-slate-500 truncate">{r.usuario_email || '—'}</span>
                                </button>
                            ))}
                </section>
            </aside>
        </div>
    );
}
