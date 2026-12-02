'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BarChart3, CheckCircle2, Info, Loader2, Plus, Settings2, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
    CAUSAS_PARO_BASE, FAMILIAS_PARO, META_NS, META_PRODUCTIVIDAD, MINUTOS_POR_MOLDE, MetaPersonas, NOMBRE_FAMILIA, ParoRmold, RegistroRmold,
    META_RMOLD_DEFECTO, PERSONAS_PROGRAMADAS_RMOLD, TURNO_RMOLD, calcularDia, turnoRmoldPara, cargarRmold, guardarCierreRmold, guardarMetasPersonas,
    metaParaPersonas, minutosEntre
} from '@/lib/informe-turno/rmold';
import InputNumero from '@/components/ui/InputNumero'

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const etiqueta = 'text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1';
const campo = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold text-[#324354] outline-none focus:border-[#324354] bg-white';
const dec = (n: number, d = 1) => n.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
// Semáforo de indicadores con meta: verde ≥ meta, amarillo hasta 10 puntos por debajo, rojo
const semaforo = (v: number | null, meta: number) => (v == null ? 'text-slate-400' : v >= meta ? 'text-[#3b8f50]' : v >= meta - 10 ? 'text-[#b8961f]' : 'text-[#d14747]');

// personas = personas programadas del turno; las presentes (FTE) = programadas − ausentes
type Campos = Record<'ms' | 'fv' | 'rtm' | 'brillados' | 'desmanchados' | 'contramoldes' | 'esperados' | 'entregados' | 'personas' | 'ausentes' | 'meta'
    | 'horaInicio' | 'horaFin' | 'inicioFinTurno' | 'alimentacion1' | 'alimentacion2', string>;
const VACIO: Campos = {
    ms: '', fv: '', rtm: '', brillados: '', desmanchados: '', contramoldes: '', esperados: '', entregados: '', personas: '', ausentes: '', meta: '',
    horaInicio: TURNO_RMOLD.horaInicio, horaFin: TURNO_RMOLD.horaFin, inicioFinTurno: String(TURNO_RMOLD.inicioFinTurno),
    alimentacion1: String(TURNO_RMOLD.alimentacion1), alimentacion2: String(TURNO_RMOLD.alimentacion2)
};
const txt = (v: number | null | undefined) => (v == null ? '' : String(v));
const valor = (s: string) => (s.trim() === '' ? 0 : Math.max(0, Number(s.replace(',', '.')) || 0));
const valorONulo = (s: string) => (s.trim() === '' ? null : Math.max(0, Number(s.replace(',', '.')) || 0));

interface ParoForm { familia: string; causa: string; minutos: string; observacion: string; tipo: 'REFLEJADO' | 'REAL' }
const paroNuevo = (): ParoForm => ({ familia: FAMILIAS_PARO[0], causa: '', minutos: '', observacion: '', tipo: 'REFLEJADO' });

// Informe de Turno → Reparación de Moldes: cierre del día (reemplaza la hoja del mes del Excel "Productividad Moldes")
export default function FormularioRmold() {
    const [registros, setRegistros] = useState<RegistroRmold[]>([]);
    const [paros, setParos] = useState<ParoRmold[]>([]);
    const [metas, setMetas] = useState<MetaPersonas[]>([]);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState<string | null>(null);
    const [recarga, setRecarga] = useState(0);

    const [fecha, setFecha] = useState(hoyBogota());
    const [c, setC] = useState<Campos>(VACIO);
    const [metaManual, setMetaManual] = useState(false);
    const [parosForm, setParosForm] = useState<ParoForm[]>([]);
    const [observaciones, setObservaciones] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
    const [configurando, setConfigurando] = useState(false);

    useEffect(() => {
        let vivo = true;
        setCargando(true);
        cargarRmold(supabase)
            .then(d => { if (vivo) { setRegistros(d.registros); setParos(d.paros); setMetas(d.metas); setErrorCarga(null); } })
            .catch(e => { if (vivo) setErrorCarga(e?.message || 'No se pudieron cargar los datos'); })
            .finally(() => { if (vivo) setCargando(false); });
        return () => { vivo = false; };
    }, [recarga]);

    const existente = useMemo(() => registros.find(r => r.fecha === fecha) || null, [registros, fecha]);
    const ultimo = useMemo(() => [...registros].filter(r => r.fecha < fecha).sort((a, b) => b.fecha.localeCompare(a.fecha))[0] || null, [registros, fecha]);

    // Al cambiar la fecha (o al terminar de cargar): si ya hay cierre se carga para editar; si no, formulario nuevo
    // con 6 personas programadas, meta 24 y el turno por defecto (6:00 a 15:12 → 484 min)
    useEffect(() => {
        if (cargando) return;
        if (existente) {
            const ausentes = existente.ausentes || 0;
            // Días anteriores sin el detalle del turno: 6:00–15:12 y todo el descuento en "inicio y fin de turno" para conservar su tiempo
            const sinDetalle = existente.hora_inicio == null;
            const turnoBase = minutosEntre(TURNO_RMOLD.horaInicio, TURNO_RMOLD.horaFin) || 552;
            setC({
                ms: txt(existente.moldes_ms), fv: txt(existente.moldes_fv), rtm: txt(existente.moldes_rtm),
                brillados: txt(existente.moldes_brillados), desmanchados: txt(existente.moldes_desmanchados), contramoldes: txt(existente.contramoldes_reparados),
                esperados: txt(existente.moldes_esperados), entregados: txt(existente.moldes_entregados),
                personas: txt((existente.personas || 0) + ausentes), ausentes: txt(ausentes), meta: txt(existente.meta),
                horaInicio: existente.hora_inicio || TURNO_RMOLD.horaInicio,
                horaFin: existente.hora_fin || TURNO_RMOLD.horaFin,
                inicioFinTurno: sinDetalle ? txt(Math.max(0, turnoBase - (existente.tiempo_operacion_min || turnoBase))) : txt(existente.min_inicio_fin_turno ?? 0),
                alimentacion1: sinDetalle ? '0' : txt(existente.min_alimentacion_1 ?? 0),
                alimentacion2: sinDetalle ? '0' : txt(existente.min_alimentacion_2 ?? 0)
            });
            setMetaManual(true);
            setObservaciones(existente.observaciones || '');
            setParosForm(paros.filter(p => p.fecha === fecha).map(p => ({ familia: p.familia, causa: p.causa, minutos: txt(p.minutos), observacion: p.observacion || '', tipo: p.tipo })));
        } else {
            // Lunes a viernes 6:00–15:12 (484 min); sábado 6:00–13:20 con una sola alimentación (400 min)
            const t = turnoRmoldPara(fecha);
            setC({
                ...VACIO, personas: String(PERSONAS_PROGRAMADAS_RMOLD), ausentes: '0', meta: String(META_RMOLD_DEFECTO),
                horaInicio: t.horaInicio, horaFin: t.horaFin, inicioFinTurno: String(t.inicioFinTurno),
                alimentacion1: String(t.alimentacion1), alimentacion2: String(t.alimentacion2)
            });
            setMetaManual(false);
            setObservaciones('');
            setParosForm([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fecha, cargando, existente]);

    useEffect(() => { setMensaje(null); }, [fecha]);

    // Presentes (FTE) = programadas − ausentes; presentismo = presentes ÷ programadas
    const presentesDe = (x: Campos) => Math.max(0, valor(x.personas) - valor(x.ausentes));
    const presentes = presentesDe(c);
    const presentismo = valor(c.personas) > 0 ? (presentes / valor(c.personas)) * 100 : null;
    // Tiempo disponible del turno = (fin − inicio) − inicio/fin de turno − alimentación 1 − alimentación 2
    const minutosTurno = minutosEntre(c.horaInicio, c.horaFin);
    const descuentos = valor(c.inicioFinTurno) + valor(c.alimentacion1) + valor(c.alimentacion2);
    const tiempoDisponible = minutosTurno == null ? null : Math.max(0, minutosTurno - descuentos);

    const metaSugerida = metaParaPersonas(metas, presentes);
    const cambiar = (k: keyof Campos, v: string) => {
        setC(prev => {
            const nuevo = { ...prev, [k]: v };
            // La meta sigue a las personas presentes mientras no se haya escrito a mano
            if ((k === 'personas' || k === 'ausentes') && !metaManual) {
                const sugerida = metaParaPersonas(metas, presentesDe(nuevo));
                if (sugerida != null) nuevo.meta = txt(sugerida);
            }
            return nuevo;
        });
        if (k === 'meta') setMetaManual(true);
    };

    const calculo = calcularDia({
        moldes_ms: valor(c.ms), moldes_fv: valor(c.fv), moldes_rtm: valor(c.rtm), moldes_brillados: valor(c.brillados), moldes_desmanchados: valor(c.desmanchados),
        moldes_esperados: valorONulo(c.esperados), moldes_entregados: valorONulo(c.entregados), nivel_servicio: null,
        personas: presentes, meta: valor(c.meta)
    });
    const minutosRegistrados = parosForm.reduce((a, p) => a + valor(p.minutos), 0);
    const porExplicar = Math.max(0, calculo.parosReflejados) - minutosRegistrados;

    const causasConocidas = useMemo(() => [...new Set([...CAUSAS_PARO_BASE, ...paros.map(p => p.causa)])].sort(), [paros]);
    // Paros sugeridos: las causas más frecuentes de la base (último año; si hay pocas, toda la historia) con su familia más usada.
    // Se agregan sin minutos: el tiempo lo escribe quien cierra el día.
    const sugeridos = useMemo(() => {
        const desde = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
        const recientes = paros.filter(p => p.fecha >= desde);
        const base = recientes.length >= 10 ? recientes : paros;
        const porCausa = new Map<string, { n: number; familias: Map<string, number> }>();
        base.forEach(p => {
            const causa = p.causa.trim().toUpperCase();
            if (!causa) return;
            const x = porCausa.get(causa) || { n: 0, familias: new Map() };
            x.n++;
            if (p.familia !== 'SIN CLASIFICAR') x.familias.set(p.familia, (x.familias.get(p.familia) || 0) + 1);
            porCausa.set(causa, x);
        });
        return [...porCausa.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10).map(([causa, x]) => ({
            causa, veces: x.n,
            familia: [...x.familias.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || FAMILIAS_PARO[0]
        }));
    }, [paros]);
    const yaAgregada = (causa: string) => parosForm.some(p => p.causa.trim().toUpperCase() === causa);

    const faltantes = [
        !fecha && 'fecha',
        !(valor(c.personas) > 0) && 'personas programadas',
        valor(c.personas) > 0 && !(presentes > 0) && 'ausentes menor que las personas programadas',
        !(tiempoDisponible != null && tiempoDisponible > 0) && 'horario del turno',
        !(valor(c.meta) > 0) && 'meta',
        c.esperados.trim() === '' && 'moldes esperados',
        c.entregados.trim() === '' && 'moldes entregados',
        parosForm.some(p => !p.causa.trim() || !(valor(p.minutos) > 0)) && 'causa y minutos de cada paro'
    ].filter(Boolean) as string[];

    const guardar = async () => {
        if (faltantes.length) return;
        setGuardando(true);
        setMensaje(null);
        try {
            const { data } = await supabase.auth.getUser();
            const usuario = data?.user?.email || '';
            await guardarCierreRmold(supabase, {
                id: existente?.id,
                fecha,
                moldes_ms: valor(c.ms), moldes_fv: valor(c.fv), moldes_rtm: valor(c.rtm),
                moldes_brillados: valor(c.brillados), moldes_desmanchados: valor(c.desmanchados),
                contramoldes_reparados: valorONulo(c.contramoldes),
                moldes_esperados: valorONulo(c.esperados), moldes_entregados: valorONulo(c.entregados),
                // Con esperados y entregados el NS se calcula; el valor digitado del histórico ya no aplica
                nivel_servicio: null,
                personas: presentes, ausentes: valor(c.ausentes), meta: valor(c.meta),
                tiempo_operacion_min: tiempoDisponible || 0,
                hora_inicio: c.horaInicio || null, hora_fin: c.horaFin || null,
                min_inicio_fin_turno: valor(c.inicioFinTurno), min_alimentacion_1: valor(c.alimentacion1), min_alimentacion_2: valor(c.alimentacion2),
                observaciones: observaciones.trim() || null
            }, parosForm.map(p => ({
                fecha, familia: p.familia, causa: p.causa.trim().toUpperCase(), minutos: valor(p.minutos), observacion: p.observacion.trim() || null, tipo: p.tipo
            })), usuario);
            setMensaje({ ok: true, texto: `Cierre del ${fechaLarga(fecha)} guardado.` });
            setRecarga(n => n + 1);
        } catch (e: any) {
            setMensaje({ ok: false, texto: e?.message || 'No se pudo guardar el cierre' });
        } finally {
            setGuardando(false);
        }
    };

    const recientes = useMemo(() => [...registros].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 12), [registros]);
    const numero = (k: keyof Campos, label: string, ayuda?: string) => (
        <div>
            <label className={`${etiqueta} truncate`} title={ayuda || label}>{label}</label>
            <InputNumero type="number" inputMode="decimal" min={0} step="any" value={c[k]} onChange={e => cambiar(k, e.target.value)} placeholder="0" className={campo} />
        </div>
    );

    if (cargando && !registros.length) {
        return <div className="flex items-center justify-center py-24"><Loader2 className="w-7 h-7 animate-spin text-slate-400" /></div>;
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Formulario */}
            <section className={`lg:col-span-8 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border ${existente ? 'border-amber-400 ring-4 ring-amber-100' : 'border-[#e2ded5]'} space-y-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">RMOLD · Reparación de Moldes</span>
                            <Link href="/indicadores-productividad?vista=rmold" title="Ver las gráficas de Reparación de Moldes en el Tablero de Control"
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#324354] hover:bg-[#254153] text-white text-xs font-bold shadow-sm">
                                <BarChart3 size={14} /> Ver gráficas
                            </Link>
                        </div>
                        <h2 className="text-lg font-black text-[#324354] mt-1.5">Cierre del día</h2>
                        <p className="text-xs text-slate-500 capitalize">{fechaLarga(fecha)}</p>
                    </div>
                    <div className="flex items-end gap-2">
                        {existente && (
                            <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded-md px-2 py-1" title={existente.origen === 'excel' ? 'Dato cargado del Excel' : `Registrado por ${existente.actualizado_por || existente.creado_por || '—'}`}>
                                Modo edición{existente.origen === 'excel' ? ' · Excel' : ''}
                            </span>
                        )}
                        <div>
                            <label className={etiqueta}>Fecha</label>
                            <input type="date" value={fecha} max={hoyBogota()} onChange={e => setFecha(e.target.value)} className={`${campo} w-40`} />
                        </div>
                    </div>
                </div>

                {errorCarga && (
                    <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {errorCarga}</p>
                )}

                {/* 1. Moldes reparados */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">1. Moldes reparados</h3>
                    {/* Ya no hay moldes RTM: la casilla solo aparece al abrir un día viejo que tenga RTM */}
                    <div className={`grid grid-cols-2 ${valor(c.rtm) > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-2.5`}>
                        {numero('ms', 'Mármol (MS)')}
                        {numero('fv', 'Fibra (FV)')}
                        {valor(c.rtm) > 0 && numero('rtm', 'RTM')}
                        {numero('brillados', 'Brillados', 'Cada molde brillado cuenta como ½ molde reparado')}
                        {numero('desmanchados', 'Desmanchados', 'Cada molde desmanchado cuenta como ⅓ de molde reparado')}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">Total = MS + FV + Brillados ÷ 2 + Desmanchados ÷ 3{valor(c.rtm) > 0 ? ' + RTM' : ''}</p>
                    {/* Contramoldes: dato aparte para estadística, no suma al total de moldes reparados */}
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                        {numero('contramoldes', 'Contramoldes reparados (C.M.)', 'Contramoldes reparados en el día: no suman al total de moldes reparados')}
                        <p className="col-span-1 sm:col-span-3 flex items-start gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                            <Info size={14} className="shrink-0 mt-px" />
                            Los contramoldes no suman al total de moldes reparados ni a la productividad del día; se registran para llevar su estadística.
                        </p>
                    </div>
                </div>

                {/* 2. Nivel de servicio */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">2. Nivel de servicio</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {numero('esperados', 'Moldes esperados', 'Moldes que producción esperaba recibir hoy')}
                        {numero('entregados', 'Moldes entregados', 'Moldes que se entregaron a producción hoy')}
                    </div>
                </div>

                {/* 3. Tiempo laborado del turno */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">3. Tiempo laborado total turno</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div>
                            <label className={etiqueta}>Hora inicio</label>
                            <input type="time" value={c.horaInicio} onChange={e => cambiar('horaInicio', e.target.value)} className={campo} />
                        </div>
                        <div>
                            <label className={etiqueta}>Hora fin</label>
                            <input type="time" value={c.horaFin} onChange={e => cambiar('horaFin', e.target.value)} className={campo} />
                        </div>
                        {numero('inicioFinTurno', '5 min y cierre turno', 'Minutos de los 5 min de inicio y del cierre de turno que se descuentan')}
                        {numero('alimentacion1', 'Alimentación 1 (min)')}
                        {numero('alimentacion2', 'Alimentación 2 (min)')}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                        {minutosTurno == null ? 'Escriba la hora de inicio y de fin.' : <>
                            Turno {minutosTurno} min − {dec(descuentos, 0)} min de descuentos = <b className="text-[#324354]">Tiempo disponible turno {tiempoDisponible == null ? '—' : dec(tiempoDisponible, 0)} min</b>
                        </>}
                    </p>
                </div>

                {/* 4. Personal y meta */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2 flex items-center gap-2">
                        4. Personal y meta
                        <button type="button" onClick={() => setConfigurando(true)} className="ml-1 px-2 py-0.5 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1">
                            <Settings2 className="w-3.5 h-3.5" /> Configurar meta
                        </button>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {numero('personas', 'Personas programadas', 'Personas del equipo para el turno')}
                        {numero('ausentes', 'Ausentismo (personas)', 'Personas que faltaron: EPS, incapacidad, préstamo a otra planta, etc.')}
                        <div>
                            <label className={etiqueta}>Presentes · presentismo</label>
                            <div className={`${campo} bg-slate-50 flex items-baseline justify-between`} title="Presentes = programadas − ausentes; presentismo = presentes ÷ programadas">
                                <span>{dec(presentes, presentes % 1 ? 1 : 0)}</span>
                                <span className={`text-xs font-black ${presentismo == null ? 'text-slate-400' : presentismo >= 100 ? 'text-[#3b8f50]' : presentismo >= 90 ? 'text-[#b8961f]' : 'text-[#d14747]'}`}>
                                    {presentismo == null ? '—' : `${dec(presentismo, 0)} %`}
                                </span>
                            </div>
                        </div>
                        <div>
                            <label className={etiqueta}>Meta (moldes/día)</label>
                            <InputNumero type="number" inputMode="decimal" min={0} step="any" value={c.meta} onChange={e => cambiar('meta', e.target.value)} placeholder="0" className={campo} />
                            {metaSugerida != null && valor(c.meta) !== metaSugerida && (
                                <button type="button" onClick={() => { setC(p => ({ ...p, meta: String(metaSugerida) })); setMetaManual(false); }} className="text-[10px] font-bold text-sky-700 hover:underline mt-0.5">
                                    Usar la de la tabla: {metaSugerida}
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* 5. Paros */}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <h3 className="text-sm font-black text-[#324354]">5. Paros</h3>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${porExplicar > 0.5 ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}
                            title={`Paros reflejados = (Meta − Total) × ${MINUTOS_POR_MOLDE} min`}>
                            Reflejados {dec(Math.max(0, calculo.parosReflejados), 0)} min · registrados {dec(minutosRegistrados, 0)} min
                            {porExplicar > 0.5 ? ` · faltan ${dec(porExplicar, 0)} min por explicar` : ''}
                        </span>
                    </div>
                    <datalist id="causas-rmold">{causasConocidas.map(x => <option key={x} value={x} />)}</datalist>
                    {sugeridos.length > 0 && (
                        <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mr-0.5">Paros frecuentes:</span>
                            {sugeridos.map(x => {
                                const usado = yaAgregada(x.causa);
                                return (
                                    <button key={x.causa} type="button" disabled={usado}
                                        onClick={() => setParosForm(prev => [...prev, { ...paroNuevo(), causa: x.causa, familia: x.familia }])}
                                        title={`${NOMBRE_FAMILIA[x.familia] || x.familia} · registrado ${x.veces} vez/veces. Se agrega sin minutos.`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:border-[#324354] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-default">
                                        <Plus className="w-3 h-3" />
                                        <span className="capitalize">{x.causa.toLowerCase()}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <div className="space-y-2">
                        {parosForm.map((p, i) => {
                            const set = (k: keyof ParoForm, v: string) => setParosForm(prev => prev.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
                            return (
                                <div key={i} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end bg-slate-50 border border-slate-200 rounded-xl p-2">
                                    <div className="col-span-2 sm:col-span-3">
                                        <label className={etiqueta}>Causa</label>
                                        <input list="causas-rmold" value={p.causa} onChange={e => set('causa', e.target.value)} placeholder="Ej. Ausentismos" className={campo} />
                                    </div>
                                    <div className="sm:col-span-3">
                                        <label className={etiqueta}>Familia</label>
                                        <select value={p.familia} onChange={e => set('familia', e.target.value)} className={campo}>
                                            {FAMILIAS_PARO.filter(f => f !== 'SIN CLASIFICAR').map(f => <option key={f} value={f}>{NOMBRE_FAMILIA[f]}</option>)}
                                        </select>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className={etiqueta}>Minutos</label>
                                        <InputNumero type="number" inputMode="decimal" min={0} step="any" value={p.minutos} onChange={e => set('minutos', e.target.value)} placeholder="0" className={campo} />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className={etiqueta}>Tipo</label>
                                        <select value={p.tipo} onChange={e => set('tipo', e.target.value)} className={campo} title="Reflejado: explica la diferencia contra la meta. Real: tiempo medido.">
                                            <option value="REFLEJADO">Reflejado</option>
                                            <option value="REAL">Real</option>
                                        </select>
                                    </div>
                                    <div className="col-span-2 sm:col-span-11 sm:order-last">
                                        <input value={p.observacion} onChange={e => set('observacion', e.target.value)} placeholder="Observación (ej. 2 personas en CEFI)" className={`${campo} font-medium`} />
                                    </div>
                                    <button type="button" onClick={() => setParosForm(prev => prev.filter((_, j) => j !== i))} className="sm:col-span-2 h-9 flex items-center justify-center gap-1 rounded-lg border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50" title="Quitar paro">
                                        <Trash2 className="w-3.5 h-3.5" /> Quitar
                                    </button>
                                </div>
                            );
                        })}
                        <button type="button" onClick={() => setParosForm(prev => [...prev, paroNuevo()])} className="w-full py-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-bold text-slate-500 hover:border-[#324354] hover:text-[#324354] flex items-center justify-center gap-1.5">
                            <Plus className="w-4 h-4" /> Agregar paro
                        </button>
                    </div>
                </div>

                {/* 6. Observaciones */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">6. Observaciones <span className="text-[10px] font-bold text-slate-400">(opcional)</span></h3>
                    <textarea value={observaciones} onChange={e => setObservaciones(e.target.value)} rows={2} className={`${campo} font-medium`} placeholder="Novedades del turno" />
                </div>

                <div className="-mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex flex-wrap items-center justify-end gap-2">
                    {mensaje && (
                        <span className={`mr-auto text-xs font-bold flex items-center gap-1.5 ${mensaje.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {mensaje.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {mensaje.texto}
                        </span>
                    )}
                    {!mensaje && faltantes.length > 0 && <span className="mr-auto text-[11px] font-bold text-slate-500">Falta: {faltantes.join(', ')}</span>}
                    <button onClick={guardar} disabled={guardando || faltantes.length > 0} className="px-5 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} {existente ? 'Guardar cambios' : 'Guardar cierre'}
                    </button>
                </div>
            </section>

            {/* Resultado en vivo y últimos cierres */}
            {/* Toda la columna queda fija al desplazarse; la tabla de últimos cierres se desplaza por dentro (antes pasaba por debajo del resultado) */}
            <aside className="lg:col-span-4 flex flex-col gap-3 lg:sticky lg:top-[100px] lg:self-start lg:max-h-[calc(100dvh-112px)]">
                <section className="bg-[#324354] text-white rounded-2xl p-4 shadow-sm space-y-3 shrink-0">
                    <h3 className="text-[10px] font-black uppercase tracking-wider text-white/70">Resultado del día</h3>
                    <div className="grid grid-cols-2 gap-2">
                        {[
                            { t: 'Moldes reparados', v: dec(calculo.total), d: `meta ${dec(valor(c.meta), 0)}` },
                            { t: 'Productividad', v: calculo.productividad == null ? '—' : `${dec(calculo.productividad)} %`, d: `meta ${META_PRODUCTIVIDAD} %`, cls: semaforo(calculo.productividad, META_PRODUCTIVIDAD) },
                            { t: 'Piezas / persona', v: calculo.pzsPersona == null ? '—' : dec(calculo.pzsPersona), d: `meta ${dec(calculo.metaPzsPersona)}` },
                            { t: 'Productividad / persona', v: calculo.productividadPersona == null ? '—' : `${dec(calculo.productividadPersona)} %`, d: 'meta 100 %', cls: semaforo(calculo.productividadPersona, 100) },
                            { t: 'Nivel de servicio', v: calculo.ns == null ? '—' : `${dec(calculo.ns)} %`, d: `meta ${META_NS} %`, cls: semaforo(calculo.ns, META_NS) },
                            { t: 'Paros reflejados', v: `${dec(calculo.parosReflejados, 0)} min`, d: calculo.total >= valor(c.meta) && valor(c.meta) > 0 ? 'meta cumplida' : `${MINUTOS_POR_MOLDE} min por molde` },
                            { t: 'Presentismo', v: presentismo == null ? '—' : `${dec(presentismo, 0)} %`, d: `${dec(presentes, presentes % 1 ? 1 : 0)} de ${dec(valor(c.personas), 0)} personas · ${dec(valor(c.ausentes), 0)} ausente(s)` },
                            { t: 'Tiempo disponible', v: tiempoDisponible == null ? '—' : `${dec(tiempoDisponible, 0)} min`, d: minutosTurno == null ? 'sin horario' : `turno ${minutosTurno} − ${dec(descuentos, 0)} min` }
                        ].map(k => (
                            <div key={k.t} className="bg-white rounded-xl px-2.5 py-1.5">
                                <span className="text-[9px] font-black uppercase text-slate-500 block truncate">{k.t}</span>
                                <span className={`text-lg font-black leading-tight ${k.cls || 'text-[#324354]'}`}>{k.v}</span>
                                <span className="block text-[9px] font-bold text-slate-400">{k.d}</span>
                            </div>
                        ))}
                    </div>
                    <p className="text-[10px] text-white/60 flex items-start gap-1"><Info className="w-3 h-3 shrink-0 mt-px" /> Mismas fórmulas del Excel Productividad Moldes. Los indicadores se ven en Tablero de Control → RMOLD.</p>
                </section>

                <section className="bg-white rounded-2xl p-3 shadow-sm border border-[#e2ded5] lg:min-h-0 lg:flex lg:flex-col">
                    <h3 className="text-xs font-black text-[#324354] mb-1.5 shrink-0">Últimos cierres</h3>
                    <div className="lg:min-h-0 lg:overflow-y-auto">
                    <table className="w-full text-[11px]">
                        <thead className="text-[9px] uppercase text-slate-500 border-b border-slate-200 sticky top-0 bg-white">
                            <tr><th className="text-left py-1">Fecha</th><th className="text-right">Moldes</th><th className="text-right">Prod.</th><th className="text-right">NS</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {recientes.map(r => {
                                const k = calcularDia(r);
                                return (
                                    <tr key={r.fecha} onClick={() => setFecha(r.fecha)} className={`cursor-pointer hover:bg-slate-50 ${r.fecha === fecha ? 'bg-amber-50' : ''}`} title="Abrir para editar">
                                        <td className="py-1 font-bold text-slate-700">{r.fecha.split('-').reverse().join('/')}</td>
                                        <td className="text-right font-bold">{dec(k.total)}</td>
                                        <td className={`text-right font-black ${semaforo(k.productividad, META_PRODUCTIVIDAD)}`}>{k.productividad == null ? '—' : `${dec(k.productividad, 0)}%`}</td>
                                        <td className={`text-right font-black ${semaforo(k.ns, META_NS)}`}>{k.ns == null ? '—' : `${dec(k.ns, 0)}%`}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {!recientes.length && <p className="text-xs text-slate-400 text-center py-4">Aún no hay cierres registrados.</p>}
                    </div>
                </section>
            </aside>

            {configurando && (
                <ConfigurarMetaModal
                    metas={metas}
                    onCerrar={() => setConfigurando(false)}
                    onGuardado={nuevas => { setMetas(nuevas); setConfigurando(false); if (!metaManual) setC(p => ({ ...p, meta: txt(metaParaPersonas(nuevas, valor(p.personas))) })); }}
                />
            )}
        </div>
    );
}

// Tabla personas → meta (moldes por día) que propone el formulario
function ConfigurarMetaModal({ metas, onCerrar, onGuardado }: { metas: MetaPersonas[]; onCerrar: () => void; onGuardado: (m: MetaPersonas[]) => void }) {
    const [filas, setFilas] = useState(metas.map(m => ({ personas: String(m.personas), meta: String(m.meta) })));
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onCerrar(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [guardando, onCerrar]);

    const limpias = filas.map(f => ({ personas: Math.round(Number(f.personas)), meta: Number(f.meta) })).filter(f => f.personas > 0 && f.meta >= 0);
    const repetidas = limpias.length !== new Set(limpias.map(f => f.personas)).size;

    const guardar = async () => {
        if (repetidas) return;
        setGuardando(true);
        setError(null);
        try {
            const orden = [...limpias].sort((a, b) => a.personas - b.personas);
            await guardarMetasPersonas(supabase, orden);
            onGuardado(orden);
        } catch (e: any) {
            setError(e?.message || 'No se pudo guardar');
            setGuardando(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto" onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-md overflow-hidden">
                <div className="px-5 py-4 border-b border-[#e2ded5] flex items-start justify-between">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">RMOLD</span>
                        <h3 className="text-xl font-black text-[#324354] mt-1.5">Meta según personas</h3>
                        <p className="text-[11px] text-slate-500">El formulario propone esta meta (moldes por día) según las personas del turno.</p>
                    </div>
                    <button onClick={onCerrar} disabled={guardando} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full" title="Cerrar"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-5 space-y-2 max-h-[60vh] overflow-y-auto">
                    <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                        <span>Personas</span><span>Meta (moldes/día)</span><span className="w-8" />
                    </div>
                    {filas.map((f, i) => (
                        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                            <InputNumero type="number" min={1} step={1} value={f.personas} onChange={e => setFilas(p => p.map((x, j) => (j === i ? { ...x, personas: e.target.value } : x)))} className={campo} />
                            <InputNumero type="number" min={0} step="any" value={f.meta} onChange={e => setFilas(p => p.map((x, j) => (j === i ? { ...x, meta: e.target.value } : x)))} className={campo} />
                            <button type="button" onClick={() => setFilas(p => p.filter((_, j) => j !== i))} className="w-8 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
                        </div>
                    ))}
                    <button type="button" onClick={() => setFilas(p => [...p, { personas: '', meta: '' }])} className="w-full py-1.5 rounded-lg border-2 border-dashed border-slate-300 text-xs font-bold text-slate-500 hover:border-[#324354] hover:text-[#324354] flex items-center justify-center gap-1">
                        <Plus className="w-3.5 h-3.5" /> Agregar fila
                    </button>
                    {repetidas && <p className="text-xs font-bold text-amber-700">Hay un número de personas repetido.</p>}
                    {error && <p className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}
                </div>
                <div className="px-5 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] flex justify-end gap-2">
                    <button onClick={onCerrar} disabled={guardando} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-600 hover:bg-slate-100">Cancelar</button>
                    <button onClick={guardar} disabled={guardando || repetidas} className="px-4 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} Guardar
                    </button>
                </div>
            </div>
        </div>
    );
}
