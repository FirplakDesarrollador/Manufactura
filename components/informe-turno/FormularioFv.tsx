'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Info, Loader2, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { AgregarParo, Auto, ConSugerencias, Dato, campo, etiqueta, fechaLarga, hoyBogota } from './controles';
import { AvisoCopia, BotonCopiarGuardar, type ResultadoGuardar, useCopiarGuardar } from './CopiarGuardar';
import { supabase } from '@/lib/supabase';
import AusentismoFila from './AusentismoFila';
import { sincronizarAusentismosTH } from '@/lib/informe-turno/ausentismosTH';
import {
    CalidadDiaFv, FilaAusentismo, FilaParo, InformeFvGuardado, ManualFv, MOTIVOS_AUSENTISMO_FV, PESO_CONVERSION, ProcesoFv, RRC_FV,
    aNumero, cargarCalidadDiaFv, cargarInformesFv, cargarPersonasFv, causasReflejadoFv, construirTextoFv, guardarInformeFv,
    manualVacioFv, metaConversion, metaConversionPorDefecto, totalesProceso,
    TIEMPO_LABORADO_FV, TOLERANCIA_REFLEJADOS_FV_MIN, tiempoAReportarFv
} from '@/lib/informe-turno/fv';
import { cargarDotacionFv, minutosLaboradosFv } from '@/lib/informe-turno/dotacionFv';
import InputNumero from '@/components/ui/InputNumero'
import { registrarProductividadDesdeInformeFv } from '@/lib/productividad/desdeInformeFv'

type ListaParos = 'parosReales' | 'reflejados';
type CampoProceso = keyof ProcesoFv;

// Un mismo paro no se puede repetir en la lista (no calidad cuenta como uno aunque cambie el detalle)
const claveParo = (c: string) => {
    const t = c.trim().toLowerCase().replace(/\s+/g, ' ');
    return t.startsWith('no calidad por') ? 'no calidad por' : t;
};

// Informe de Turno → Fibra de Vidrio: informe final del turno que antes se escribía a mano en WhatsApp.
// Todo se diligencia a mano (Control de Piso FV aún no se usa al 100 %); el personal viene de Talento Humano
// y la calidad del día de Calidad FV.
export default function FormularioFv() {
    const [fecha, setFecha] = useState(hoyBogota());
    const [informes, setInformes] = useState<InformeFvGuardado[]>([]);
    const [errorInformes, setErrorInformes] = useState<string | null>(null);
    const [recarga, setRecarga] = useState(0);
    const [personas, setPersonas] = useState<string[]>([]);

    const [calidad, setCalidad] = useState<CalidadDiaFv | null>(null);
    const [cargandoCalidad, setCargandoCalidad] = useState(true);
    const [errorCalidad, setErrorCalidad] = useState<string | null>(null);

    const [m, setM] = useState<ManualFv>(manualVacioFv());
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
    const [listaLeida, setListaLeida] = useState(false);

    // Mismo atajo del Home: la app de Talento Humano recibe el correo del usuario
    const abrirTalentoHumano = async () => {
        const ventana = window.open('', '_blank');
        const { data } = await supabase.auth.getUser();
        const url = `https://talentohumano.vercel.app?email=${encodeURIComponent(data.user?.email || '')}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    // Personal activo de Fibra de Vidrio para elegir los ausentes
    useEffect(() => {
        let vivo = true;
        cargarPersonasFv().then(d => { if (vivo) setPersonas(d); }).catch(() => { /* si falla, el nombre se escribe a mano */ });
        return () => { vivo = false; };
    }, []);

    useEffect(() => {
        let vivo = true;
        cargarInformesFv(supabase)
            .then(d => { if (vivo) { setInformes(d); setErrorInformes(null); setListaLeida(true); } })
            .catch(e => { if (vivo) { setErrorInformes(e?.message || 'No se pudieron cargar los informes'); setListaLeida(true); } });
        return () => { vivo = false; };
    }, [recarga]);

    const leerCalidad = useCallback(async (f: string) => {
        setCargandoCalidad(true);
        setErrorCalidad(null);
        try {
            setCalidad(await cargarCalidadDiaFv(supabase, f));
        } catch (e: any) {
            setCalidad(null);
            setErrorCalidad(e?.message || 'No se pudo leer Calidad FV');
        } finally {
            setCargandoCalidad(false);
        }
    }, []);
    // Nivel de servicio FV automático (29/12/2026): el mismo indicador de Tablero de Control → Nivel de Servicio
    // (API de informes, planta FIBRA, órdenes con fecha ideal ese día). Si se escribe otro valor, queda el escrito.
    const [nsAuto, setNsAuto] = useState<{ valor: number; aTiempo: number; medidas: number } | null>(null);
    const [estadoNs, setEstadoNs] = useState<'cargando' | 'sin-datos' | 'error' | 'ok'>('cargando');
    const lecturaNs = useRef(0);
    const leerNs = useCallback(async (f: string) => {
        const n = ++lecturaNs.current;
        setEstadoNs('cargando');
        setNsAuto(null);
        try {
            const [anio, mes, dia] = f.split('-');
            const r = await fetch(`/api/indicadores/ns-plantas?anio=${anio}&mes=${Number(mes)}&dia=${Number(dia)}&page=1&pageSize=1`, { cache: 'no-store' });
            const j = await r.json();
            if (n !== lecturaNs.current) return;
            if (!r.ok) throw new Error(j?.error || 'Error');
            const p = (j?.summary?.plants || []).find((x: { name: string }) => /FIBRA/i.test(x.name));
            if (p && p.measured > 0 && typeof p.serviceLevel === 'number') {
                setNsAuto({ valor: Math.round(p.serviceLevel * 1000) / 10, aTiempo: p.onTime, medidas: p.measured });
                setEstadoNs('ok');
            } else setEstadoNs('sin-datos');
        } catch {
            if (n === lecturaNs.current) setEstadoNs('error');
        }
    }, []);
    useEffect(() => { leerCalidad(fecha); leerNs(fecha); }, [fecha, leerCalidad, leerNs]);

    const existente = useMemo(() => informes.find(i => i.fecha === fecha) || null, [informes, fecha]);

    // Personas del Esquema de Personal FV → meta de conversión del día (personas × 1,4)
    const [cargandoDotacion, setCargandoDotacion] = useState(false);
    const [errorDotacion, setErrorDotacion] = useState<string | null>(null);
    const lectura = useRef(0); // descarta lecturas de otra fecha o de otro informe
    const leerDotacion = async () => {
        const n = ++lectura.current;
        setCargandoDotacion(true);
        setErrorDotacion(null);
        try {
            const d = await cargarDotacionFv(fecha);
            if (n === lectura.current) setM(p => ({ ...p, dotacion: d, metaConversion: '' }));
        } catch (e: any) {
            if (n === lectura.current) setErrorDotacion(e?.message || 'No se pudo leer el Esquema de Personal');
        } finally {
            if (n === lectura.current) setCargandoDotacion(false);
        }
    };

    // Al cambiar de fecha: si ya hay informe se carga para editar; si no, formulario nuevo
    useEffect(() => {
        const g = existente?.datos?.manual;
        const v = manualVacioFv();
        setM(g ? { ...v, ...g, pintura: { ...v.pintura, ...g.pintura }, acabado: { ...v.acabado, ...g.acabado } } : v);
        setMensaje(null);
        lectura.current++;
        setCargandoDotacion(false);
        setErrorDotacion(null);
        // Un informe guardado de días anteriores conserva su meta; el de hoy y los nuevos la leen del esquema
        if (!g || (!g.dotacion && fecha === hoyBogota())) void leerDotacion();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fecha, existente?.id]);

    // Meta de conversión: la del Esquema de Personal; si no se pudo leer, la del último informe guardado
    const metaDefecto = useMemo(() => m.dotacion?.meta ?? metaConversionPorDefecto(informes, fecha), [m.dotacion, informes, fecha]);
    const mFinal = useMemo<ManualFv>(() => ({
        ...m,
        metaConversion: m.metaConversion.trim() !== '' ? m.metaConversion : String(metaDefecto),
        nivelServicio: m.nivelServicio.trim() !== '' ? m.nivelServicio : nsAuto ? String(nsAuto.valor) : '',
    }), [m, metaDefecto, nsAuto]);
    const texto = useMemo(() => construirTextoFv(fecha, mFinal, calidad), [fecha, mFinal, calidad]);

    const setProceso = (proceso: 'pintura' | 'acabado', k: CampoProceso, v: string) => setM(p => ({ ...p, [proceso]: { ...p[proceso], [k]: v } }));
    const setParo = (lista: ListaParos, i: number, k: keyof FilaParo, v: string) => setM(p => ({ ...p, [lista]: p[lista].map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
    const quitarParo = (lista: ListaParos, i: number) => setM(p => ({ ...p, [lista]: p[lista].filter((_, j) => j !== i) }));
    const agregarParo = (lista: ListaParos, causa = '', minutos = '') => {
        setM(p => ({ ...p, [lista]: [...p[lista], { minutos, causa }] }));
        // Con la causa ya puesta solo falta escribir los minutos
        setTimeout(() => {
            const filas = document.querySelectorAll<HTMLInputElement>(`[data-paros-fv="${lista}"] input[type="number"]`);
            filas[filas.length - 1]?.focus();
        }, 0);
    };

    const usadas = (lista: ListaParos, excepto = -1) => new Set(m[lista].filter((p, j) => j !== excepto && p.causa.trim()).map(p => claveParo(p.causa)));
    const hayRepetidos = (['parosReales', 'reflejados'] as ListaParos[])
        .some(l => m[l].some((p, i) => p.causa.trim() !== '' && usadas(l, i).has(claveParo(p.causa))));

    // Paros reales que aún no están en reflejados: salen como sugerencia de reflejados con sus minutos
    const sugeridosReales = useMemo(() => {
        const ya = usadas('reflejados');
        const porCausa = new Map<string, { causa: string; minutos: number }>();
        for (const p of m.parosReales) {
            const causa = p.causa.trim();
            if (!causa || ya.has(claveParo(causa))) continue;
            const k = claveParo(causa);
            const previo = porCausa.get(k);
            porCausa.set(k, { causa: previo?.causa || causa, minutos: (previo?.minutos || 0) + (aNumero(p.minutos) ?? 0) });
        }
        return [...porCausa.values()];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [m.parosReales, m.reflejados]);
    // Tiempo a reflejar (Ajuste de tiempo de BD_FV) con la conversión de acabado del día
    const totAcabado = totalesProceso(m.acabado);
    const objPiezas = metaConversion(mFinal);
    const tiempoReflejar = totAcabado.vacio ? null : tiempoAReportarFv(objPiezas, totAcabado.conversion, minutosLaboradosFv(fecha));
    const pctProductividad = totAcabado.vacio || objPiezas <= 0 ? null : Math.round((totAcabado.conversion / objPiezas) * 1000) / 10;
    const sumaReflejados = m.reflejados.reduce((s, p) => s + (aNumero(p.minutos) ?? 0), 0);
    const limiteReflejados = tiempoReflejar == null ? null : tiempoReflejar + TOLERANCIA_REFLEJADOS_FV_MIN;
    const excedido = limiteReflejados != null && sumaReflejados > limiteReflejados;

    // Un paro real que se pasa a reflejados propone sus minutos, sin pasarse de lo que falta por reflejar
    const minutosDeReal = (causa: string) => {
        const s = sugeridosReales.find(x => claveParo(x.causa) === claveParo(causa));
        if (!s) return '';
        const resta = tiempoReflejar == null ? null : Math.max(0, tiempoReflejar - sumaReflejados);
        const min = resta != null && resta > 0 ? Math.min(s.minutos || resta, resta) : s.minutos;
        return min ? String(min) : '';
    };

    const listaParos = (lista: ListaParos, opciones: string[]) => (
        <div className="space-y-1.5" data-paros-fv={lista}>
            {m[lista].map((p, i) => {
                const repetido = p.causa.trim() !== '' && usadas(lista, i).has(claveParo(p.causa));
                return (
                    <div key={i} className="grid grid-cols-[80px_1fr_auto] gap-2 items-start">
                        <InputNumero type="number" inputMode="decimal" min={0} step="any" value={p.minutos} onChange={e => setParo(lista, i, 'minutos', e.target.value)} placeholder="min" className={campo} title="Minutos" />
                        <div>
                            <ConSugerencias value={p.causa} onChange={v => setParo(lista, i, 'causa', v)} placeholder="Causa (ej. se reduce el flujo por contaminación en pintura)"
                                opciones={opciones.filter(c => !usadas(lista, i).has(claveParo(c)))} invalido={repetido} />
                            {repetido && <span className="text-[10px] font-bold text-rose-700">Paro repetido: sume los minutos en una sola fila.</span>}
                        </div>
                        <button type="button" onClick={() => quitarParo(lista, i)} className="w-9 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
                    </div>
                );
            })}
            <div className="flex flex-wrap items-center gap-2">
                <AgregarParo opciones={opciones.filter(c => !usadas(lista).has(claveParo(c)))} onAgregar={c => agregarParo(lista, c, lista === 'reflejados' ? minutosDeReal(c) : '')} bloqueado={false} />
            </div>
        </div>
    );

    // Pintura o acabado: sencillas, hidros y multis; total y conversión se calculan solos
    const meta = metaConversion(mFinal);
    const bloqueProceso = (proceso: 'pintura' | 'acabado', titulo: string) => {
        const t = totalesProceso(m[proceso]);
        const cumple = !t.vacio && t.conversion >= meta;
        return (
            <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-black uppercase text-slate-600">{titulo}</span>
                    <span className={`text-[11px] font-black px-2 py-0.5 rounded-md ${t.vacio ? 'bg-slate-100 text-slate-400' : cumple ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        Conversión {t.vacio ? '-' : t.conversion}/{meta}
                    </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                    {([['sencillas', 'Sencillas'], ['hidros', 'Hidros'], ['multis', 'Multis']] as [CampoProceso, string][]).map(([k, label]) => (
                        <div key={k}>
                            <label className={etiqueta} title={`Cada una cuenta ${PESO_CONVERSION[k]} en la conversión`}>{label} <span className="text-slate-400">×{PESO_CONVERSION[k]}</span></label>
                            <InputNumero type="number" inputMode="numeric" min={0} step={1} value={m[proceso][k]} onChange={e => setProceso(proceso, k, e.target.value)} placeholder="0" className={campo} />
                        </div>
                    ))}
                    <Dato t="Total" v={t.vacio ? '—' : t.total} />
                </div>
            </div>
        );
    };

    const avisar = (r: ResultadoGuardar) => { setMensaje(r); return r; };
    // Lo que impide guardar (null = todo bien)
    const validar = (): ResultadoGuardar | null => {
        if (cargandoDotacion) return { ok: false, texto: 'Se está leyendo la meta del Esquema de Personal. Intente de nuevo en unos segundos.' };
        if (hayRepetidos) return { ok: false, texto: 'Hay paros repetidos con la misma descripción. Sume los minutos en una sola fila y quite la repetida.' };
        if (excedido) return { ok: false, texto: `Los paros reflejados suman ${sumaReflejados} min y el tiempo a reflejar es ${tiempoReflejar} min (máximo ${limiteReflejados} min). Ajuste los minutos.` };
        return null;
    };
    const guardar = async (): Promise<ResultadoGuardar> => {
        const falta = validar();
        if (falta) return avisar(falta);
        setGuardando(true);
        setMensaje(null);
        try {
            // Ausentismos a Talento Humano (sin doble registro); si TH falla, el informe se guarda igual
            const th = await sincronizarAusentismosTH(mFinal.ausentismos, fecha, 'Fibra de vidrio', 'Informe de Turno FV');
            setM(p => ({ ...p, ausentismos: th.filas }));
            await guardarInformeFv(supabase, { id: existente?.id, fecha, manual: { ...mFinal, ausentismos: th.filas }, calidad, texto });
            // Productividad (BD_FV y BD_PAROS): si falla, el informe ya quedó guardado
            let prod = '';
            try {
                const { data } = await supabase.auth.getUser();
                await registrarProductividadDesdeInformeFv(fecha, { ...mFinal, ausentismos: th.filas }, calidad, data.user?.email ?? null);
                prod = ' También quedó registrado en Productividad.';
            } catch (e: any) {
                prod = ` No se pudo registrar en Productividad: ${e?.message || e}`;
            }
            setListaLeida(false);
            setRecarga(n => n + 1);
            return avisar({ ok: !prod.startsWith(' No'), texto: `Informe del ${fechaLarga(fecha)} guardado.${prod}${th.resumen}` });
        } catch (e: any) {
            return avisar({ ok: false, texto: e?.message || 'No se pudo guardar el informe' });
        } finally {
            setGuardando(false);
        }
    };

    const { estado: estadoCopia, aviso: avisoCopia, copiarGuardar } = useCopiarGuardar({
        clave: fecha, fecha, texto, manual: mFinal, existente, guardar, validar,
        cargando: !listaLeida || cargandoCalidad || cargandoDotacion
    });

    // Guarda y abre WhatsApp con el informe listo para elegir el grupo
    const enviarWhatsapp = async () => {
        if (hayRepetidos || cargandoDotacion) return guardar();
        const ventana = window.open('', '_blank');
        await guardar();
        const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
        if (ventana) ventana.location.href = url;
        else window.location.href = url;
    };

    const cargandoTxt = cargandoCalidad ? <Loader2 className="w-4 h-4 animate-spin text-slate-400 inline" /> : '—';
    const pctTxt = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 10) / 10}%`);
    const porcentaje = (k: 'nivelServicio' | 'nivelServicioHerrajes', label: string) => (
        <div>
            <label className={etiqueta}>{label} (%)</label>
            <InputNumero type="number" inputMode="decimal" min={0} max={100} step="any" value={m[k]} onChange={e => setM(p => ({ ...p, [k]: e.target.value }))} placeholder="0" className={campo} />
        </div>
    );

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">

            {/* Formulario */}
            <section className={`lg:col-span-7 bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border ${existente ? 'border-amber-400 ring-4 ring-amber-100' : 'border-[#e2ded5]'} space-y-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">FV · Fibra de Vidrio</span>
                        <h2 className="text-lg font-black text-[#324354] mt-1.5">Informe final de turno</h2>
                        <p className="text-xs text-slate-500 capitalize">{fechaLarga(fecha)}</p>
                    </div>
                    <div className="flex items-end gap-2">
                        {existente && (
                            <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded-md px-2 py-1" title={`Guardado por ${existente.usuario_email || '—'}`}>
                                Modo edición
                            </span>
                        )}
                        <button type="button" onClick={() => { leerCalidad(fecha); leerNs(fecha); }} disabled={cargandoCalidad} className="h-[34px] px-2.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1 disabled:opacity-50" title="Volver a leer Calidad FV">
                            <RefreshCw className={`w-3.5 h-3.5 ${cargandoCalidad ? 'animate-spin' : ''}`} /> Actualizar
                        </button>
                        <div>
                            <label className={etiqueta}>Fecha</label>
                            <input type="date" value={fecha} max={hoyBogota()} onChange={e => e.target.value && setFecha(e.target.value)} className={`${campo} w-40`} />
                        </div>
                    </div>
                </div>

                <p className="text-[11px] text-slate-500 flex items-start gap-1.5 -mt-2">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>Diligencie los campos a mano. El personal viene de <Auto fuente="Talento Humano" /> y la calidad del día de <Auto fuente="Calidad FV" />.</span>
                </p>

                {/* 1. Ausentismo */}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <h3 className="text-sm font-black text-[#324354]">1. Ausentismo <span className="text-xs font-bold text-slate-400">({m.ausentismos.filter(x => x.nombre.trim()).length})</span></h3>
                        <button type="button" onClick={abrirTalentoHumano}
                            className="px-2.5 py-1 rounded-lg border border-[#324354] text-[#324354] text-[11px] font-black hover:bg-[#324354] hover:text-white flex items-center gap-1">
                            <ExternalLink className="w-3.5 h-3.5" /> Abrir Talento Humano
                        </button>
                    </div>
                    <div className="space-y-1.5">
                        {m.ausentismos.map((x, i) => (
                            <AusentismoFila key={i} fila={x} fecha={fecha} motivos={MOTIVOS_AUSENTISMO_FV}
                                personas={personas.filter(n => n === x.nombre || !m.ausentismos.some(o => o.nombre === n))}
                                onCambio={c => setM(p => ({ ...p, ausentismos: p.ausentismos.map((y, j) => (j === i ? { ...y, ...c } : y)) }))}
                                onQuitar={() => setM(p => ({ ...p, ausentismos: p.ausentismos.filter((_, j) => j !== i) }))} />
                        ))}
                        <button type="button" onClick={() => setM(p => ({ ...p, ausentismos: [...p.ausentismos, { nombre: '', motivo: '' }] }))} className="w-full py-1.5 rounded-lg border-2 border-dashed border-slate-300 text-xs font-bold text-slate-500 hover:border-[#324354] hover:text-[#324354] flex items-center justify-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> Agregar persona
                        </button>
                    </div>
                </div>

                {/* 2. Producción */}
                <div>
                    <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
                        <h3 className="text-sm font-black text-[#324354]">2. Producción</h3>
                        <div className="w-44">
                            <div className="flex items-center justify-between gap-1">
                                <label className={etiqueta} title="Meta de piezas del día en conversión (sencilla = 1, hidro = 2, multi = 3) = personas del Esquema de Personal FV × 1,4">Meta pz (conversión)</label>
                                <button type="button" onClick={leerDotacion} disabled={cargandoDotacion} title="Traer la meta del Esquema de Personal" className="text-[#324354] hover:text-[#254153] disabled:opacity-50">
                                    <RefreshCw className={`w-3.5 h-3.5 ${cargandoDotacion ? 'animate-spin' : ''}`} />
                                </button>
                            </div>
                            <InputNumero type="number" inputMode="numeric" min={0} step={1} value={mFinal.metaConversion} onChange={e => setM(p => ({ ...p, metaConversion: e.target.value }))} className={campo} />
                        </div>
                    </div>
                    {errorDotacion ? (
                        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {errorDotacion}. Revise la meta: no se actualizó con el esquema.</p>
                    ) : (
                        <p className="text-[11px] text-slate-600 mb-2">
                            {cargandoDotacion ? 'Leyendo el Esquema de Personal…'
                                : m.dotacion ? <>Esquema de Personal: <b>{m.dotacion.personas} personas</b> × {m.dotacion.pzPersona.toLocaleString('es-CO')}{m.dotacion.minutos != null && m.dotacion.minutos !== TIEMPO_LABORADO_FV && <> × {m.dotacion.minutos}/{TIEMPO_LABORADO_FV} min (jornada corta)</>} = <b>{m.dotacion.meta} pz</b>{objPiezas !== m.dotacion.meta && <span className="font-bold text-amber-700"> · meta escrita a mano: {objPiezas}</span>}</>
                                    : 'Meta guardada con el informe. Use el botón de actualizar para traerla del Esquema de Personal.'}
                        </p>
                    )}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                        {bloqueProceso('pintura', 'Pintura')}
                        {bloqueProceso('acabado', 'Acabado')}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1.5">Conversión = sencillas × 1 + hidros × 2 + multis × 3.</p>
                </div>

                {/* 3. Calidad del día (de la app de Calidad FV) */}
                <div>
                    <div className="flex items-center gap-2 mb-2"><h3 className="text-sm font-black text-[#324354]">3. Calidad del día</h3><Auto fuente="Calidad FV" /></div>
                    {errorCalidad && (
                        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> Calidad FV: {errorCalidad}</p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                        <Dato t="IFI del día" v={calidad ? pctTxt(calidad.calidad) : cargandoTxt} />
                        <Dato t="IFI acumulado mes" v={calidad ? pctTxt(calidad.mes?.calidad) : cargandoTxt} />
                        <Dato t="Afectación moldes" v={calidad ? pctTxt(calidad.pctMoldes) : cargandoTxt} />
                        <Dato t="Revisadas / defectuosas" v={calidad ? `${calidad.revisadas} / ${calidad.defectuosas}` : cargandoTxt} />
                    </div>
                    <span className="text-[11px] font-black uppercase text-slate-600">RRC</span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 mt-1 mb-3">
                        {RRC_FV.map(r => {
                            const c = calidad?.rrc?.find(x => x.nombre === r.nombre)?.cantidad ?? 0;
                            return (
                                <div key={r.nombre} className="flex justify-between text-xs py-1 border-b border-slate-100">
                                    <span className="text-slate-600">{r.nombre}</span>
                                    <span className={`font-black ${c > 0 ? 'text-[#d14747]' : 'text-slate-400'}`}>{calidad ? c : '—'}</span>
                                </div>
                            );
                        })}
                    </div>
                    <span className="text-[11px] font-black uppercase text-slate-600">3 defectos más significativos del día</span>
                    {calidad && calidad.defectos.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4">
                            {calidad.defectos.slice(0, 3).map(d => (
                                <div key={d.nombre} className="flex justify-between text-xs py-1 border-b border-slate-100">
                                    <span className="font-bold text-slate-700">{d.nombre}</span>
                                    <span className="font-black text-[#d14747]">{d.cantidad}</span>
                                </div>
                            ))}
                        </div>
                    ) : calidad && <p className="text-[11px] text-slate-400">Sin defectos registrados ese día.</p>}
                    <p className="text-[10px] text-slate-500 mt-1.5">Los 3 defectos con más registros se proponen en el paro reflejado por no calidad.</p>
                </div>

                {/* 4. Paros reales */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">4. Paros reales</h3>
                    {listaParos('parosReales', [])}
                </div>

                {/* 5. Paros reflejados */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-1">5. Paros reflejados</h3>
                    {/* Tiempo a reflejar: columna Ajuste de tiempo de BD_FV (Excel Nivel de productividad) */}
                    <div className="rounded-xl border border-slate-200 bg-[#F6F3EE] p-3 mb-3 flow-root">
                        {/* % de productividad = % PROD. PIEZAS del Excel: conversión de acabado ÷ meta de conversión (objetivo 90 %) */}
                        {pctProductividad != null && (
                            <div className="float-right ml-3 mb-1 rounded-lg px-3 py-1.5 text-center text-white" style={{ background: pctProductividad >= 90 ? '#59a96a' : pctProductividad >= 80 ? '#deb841' : '#d14747' }}
                                title={`Conversión de acabado ${totAcabado.conversion} ÷ meta ${objPiezas} (objetivo 90 %)`}>
                                <span className="block text-[9px] font-black uppercase text-white/85">% Productividad</span>
                                <span className="text-xl font-black leading-tight">{pctProductividad.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %</span>
                            </div>
                        )}
                        <p className="text-[11px] text-slate-600">
                            {totAcabado.vacio
                                ? 'Escriba las sencillas, hidros y multis de acabado (sección 2) para calcular el tiempo a reflejar.'
                                : `(${objPiezas} meta de conversión − ${totAcabado.conversion} conversión de acabado) × (${minutosLaboradosFv(fecha)} min ÷ ${objPiezas}) = ${tiempoReflejar ?? '-'} min`}
                        </p>
                        {tiempoReflejar != null && (
                            tiempoReflejar === 0 ? (
                                <p className="text-[11px] font-bold text-emerald-700 mt-1">Se cumplió la meta de conversión: no hay tiempo para reflejar.</p>
                            ) : (
                                <p className={`text-sm font-black mt-1.5 flex items-center gap-1.5 ${excedido ? 'text-rose-700' : sumaReflejados >= tiempoReflejar ? 'text-emerald-700' : 'text-[#324354]'}`}>
                                    {excedido && <AlertTriangle className="w-4 h-4 shrink-0" />}
                                    Tiempo a reflejar: {tiempoReflejar} min · Reflejado: {sumaReflejados} min ·{' '}
                                    {excedido
                                        ? `Se pasa por ${sumaReflejados - tiempoReflejar} min (máximo ${TOLERANCIA_REFLEJADOS_FV_MIN} min). Ajuste los minutos para poder guardar.`
                                        : sumaReflejados >= tiempoReflejar ? 'Completo' : `Faltan ${tiempoReflejar - sumaReflejados} min`}
                                </p>
                            )
                        )}
                    </div>
                    <p className="text-[11px] text-slate-500 mb-2">Sugerencias: falta de componentes desde la estructura, falta de abastecimiento, no calidad (con los defectos del día) y los paros reales que aún no se han reflejado.</p>
                    {listaParos('reflejados', [...new Set([...causasReflejadoFv(calidad), ...sugeridosReales.map(s => s.causa)])])}
                </div>

                {/* 6. Nivel de servicio */}
                <div>
                    <h3 className="text-sm font-black text-[#324354] mb-2">6. Nivel de servicio</h3>
                    <div className="grid grid-cols-2 gap-2.5 max-w-md">
                        <div>
                            <label className={`${etiqueta} flex items-center gap-1.5 flex-wrap`}>Nivel de servicio (%) <Auto fuente="Indicador NS FV" /></label>
                            <InputNumero type="number" inputMode="decimal" min={0} max={100} step="any" value={mFinal.nivelServicio} onChange={e => setM(p => ({ ...p, nivelServicio: e.target.value }))} placeholder="0" className={campo} />
                            <p className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                                {m.nivelServicio.trim() !== '' && nsAuto && Number(m.nivelServicio) !== nsAuto.valor
                                    ? <>Escrito a mano · el indicador dice {nsAuto.valor}% <button type="button" className="underline font-bold" onClick={() => setM(p => ({ ...p, nivelServicio: '' }))}>usar el del indicador</button></>
                                    : estadoNs === 'cargando' ? 'Leyendo el indicador de nivel de servicio…'
                                    : estadoNs === 'ok' && nsAuto ? `${nsAuto.aTiempo} de ${nsAuto.medidas} órdenes a tiempo`
                                    : estadoNs === 'sin-datos' ? 'El indicador aún no tiene órdenes medidas de FV para este día: escríbelo a mano.'
                                    : 'No se pudo leer el indicador: escríbelo a mano.'}
                            </p>
                        </div>
                        {porcentaje('nivelServicioHerrajes', 'Nivel de servicio herrajes')}
                    </div>
                </div>

                <div className="-mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex flex-wrap items-center justify-end gap-2">
                    {mensaje && (
                        <span className={`mr-auto text-xs font-bold flex items-center gap-1.5 ${mensaje.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {mensaje.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {mensaje.texto}
                        </span>
                    )}
                    <button onClick={guardar} disabled={guardando} className="px-5 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-bold disabled:opacity-50 flex items-center gap-1.5">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} {existente ? 'Guardar cambios' : 'Guardar informe'}
                    </button>
                </div>
            </section>

            {/* Vista previa del mensaje y últimos informes */}
            <aside className="lg:col-span-5 space-y-3">
                <section className="bg-[#324354] text-white rounded-2xl p-3 shadow-sm space-y-2 lg:sticky lg:top-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[10px] font-black uppercase tracking-wider text-white/70">Mensaje para WhatsApp</h3>
                        <div className="flex gap-1.5">
                            <BotonCopiarGuardar estado={estadoCopia} onClick={copiarGuardar} disabled={guardando} />
                            <button onClick={enviarWhatsapp} disabled={guardando} className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1fb757] text-[#0b3d1f] text-xs font-black flex items-center gap-1 disabled:opacity-50" title="Guarda el informe y abre WhatsApp para elegir el grupo">
                                <Send className="w-3.5 h-3.5" /> Guardar y enviar
                            </button>
                        </div>
                    </div>
                    <AvisoCopia texto={avisoCopia} />
                    <pre className="bg-white text-[#1f2c36] rounded-xl p-3 text-[11.5px] leading-snug whitespace-pre-wrap font-sans max-h-[calc(100vh-190px)] overflow-y-auto">{texto}</pre>
                </section>

                <section className="bg-white rounded-2xl p-3 shadow-sm border border-[#e2ded5]">
                    <h3 className="text-xs font-black text-[#324354] mb-1.5">Últimos informes</h3>
                    {errorInformes ? (
                        <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">{errorInformes}</p>
                    ) : (
                        <>
                            <table className="w-full text-[11px]">
                                <thead className="text-[9px] uppercase text-slate-500 border-b border-slate-200">
                                    <tr><th className="text-left py-1">Fecha</th><th className="text-left">Supervisor</th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {informes.slice(0, 12).map(r => (
                                        <tr key={r.id} onClick={() => setFecha(r.fecha)} className={`cursor-pointer hover:bg-slate-50 ${r.fecha === fecha ? 'bg-amber-50' : ''}`} title="Abrir para editar">
                                            <td className="py-1 font-bold text-slate-700">{r.fecha.split('-').reverse().join('/')}</td>
                                            <td className="text-slate-500 truncate max-w-[200px]">{r.usuario_email || '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {!informes.length && <p className="text-xs text-slate-400 text-center py-4">Aún no hay informes guardados.</p>}
                        </>
                    )}
                </section>
            </aside>
        </div>
    );
}
