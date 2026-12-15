'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Lock, Pencil, Settings } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, LabelList, ReferenceLine } from 'recharts';
import { supabase } from '@/lib/supabase';
import FiltroPbi from '@/components/calidad/FiltroPbi';
import { NOMBRE_PLANTA_VAR, type PlantaVar } from '@/lib/variacion/reglas';
import { MESES, mesCorto, mesLargo } from '@/lib/variacion/formato';
import { Evaluacion, INDICADORES, META_NOTA, colorNota, defIndicador, pct, plantasDe, type Config, type Indicador, type Persona } from '@/lib/supervisores/calculo';
import { calcularApp, cargarConfig, cargarFuentes, guardarValores, puedeVerSupervisores, type Fuentes } from '@/lib/supervisores/datos';
import { VentanaCeldaSup, VentanaCerrar, VentanaConfigurar, aTexto, leerPct, type CeldaSup } from './SupervisoresVentanas';

// Tablero de Control → Indicadores Supervisores (15/12/2026). Reemplaza el Excel "RENDIMIENTO GLOBAL SUPERVISORES".
// Información reservada: solo la ven las personas de puede_ver_supervisores() (supervisores.sql).

const PRIMER_ANIO = 2026;
const COLOR_META = '#3b8f50';
const ALTO = 'h-[max(190px,calc(100dvh-470px))]';
const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
const mesesDe = (anio: string, mesHoy: string) => Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`).filter(m => m <= mesHoy);
/** Fondo suave del mapa de calor y su letra oscura del mismo color. */
const fondo = (v: number | null, meta: number) => (v == null ? undefined : `${colorNota(v, meta)}2e`);
const tinta = (v: number | null, meta: number) => (v == null ? undefined : v >= meta - 1e-9 ? '#23632f' : v >= meta - 0.1 ? '#735a00' : '#a12c2c');

const DetalleMes = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
        <div className="bg-white border border-slate-200 rounded-lg shadow-md p-2.5 text-[11px] min-w-[170px] space-y-0.5">
            <p className="font-black text-slate-800 first-letter:uppercase">{d.titulo}</p>
            <p className="flex justify-between gap-3"><span>Nota</span><b style={{ color: colorNota(d.valor, META_NOTA) }}>{pct(d.valor, 1)}</b></p>
            <p className="flex justify-between gap-3"><span>Meta</span><b>{pct(META_NOTA)}</b></p>
            {d.cubierto < 0.999 && <p className="text-amber-700">Con datos del {pct(d.cubierto)} del peso</p>}
        </div>
    );
};

export default function SupervisoresDashboard() {
    const hoy = hoyBogota(), mesHoy = hoy.slice(0, 7);
    const [correo, setCorreo] = useState<string | null>(null);
    const [autorizado, setAutorizado] = useState<boolean | null>(null);
    const [config, setConfig] = useState<Config | null>(null);
    const [fuentes, setFuentes] = useState<{ anio: string; datos: Fuentes | null } | null>(null);
    const [avisos, setAvisos] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [anio, setAnio] = useState(hoy.slice(0, 4));
    const [mesesSel, setMesesSel] = useState<string[]>([]);
    const [elegida, setElegida] = useState<string | null>(null);
    const [anteriores, setAnteriores] = useState(false);
    const [celda, setCelda] = useState<CeldaSup | null>(null);
    const [ventana, setVentana] = useState<'cerrar' | 'configurar' | null>(null);

    const recargar = async () => setConfig(await cargarConfig());
    useEffect(() => {
        let vivo = true;
        (async () => {
            const { data } = await supabase.auth.getUser();
            if (!vivo) return;
            const c = data.user?.email ?? null, ok = puedeVerSupervisores(c);
            setCorreo(c);
            setAutorizado(ok);
            if (!ok) return;
            try { const x = await cargarConfig(); if (vivo) setConfig(x); } catch (e) { if (vivo) setError((e as Error).message); }
        })();
        return () => { vivo = false; };
    }, []);

    // Los datos de la app se leen una vez por año (guardar o cerrar solo recarga lo registrado)
    const listo = config !== null;
    useEffect(() => {
        if (!config) return;
        let vivo = true;
        // El nivel de servicio se consulta fuera de la app: solo los meses donde hace falta
        const previa = new Evaluacion(config, new Map());
        const mesesNS = mesesDe(anio, mesHoy).filter(m => config.personas.some(p => { const c = previa.celda(p, m, 'ns'); return c.peso > 0 && c.valor == null; }));
        cargarFuentes(hoy, Number(anio), mesesNS)
            .then(r => { if (vivo) { setFuentes({ anio, datos: r.fuentes }); setAvisos(r.avisos); } })
            .catch(e => { if (vivo) { setFuentes({ anio, datos: null }); setAvisos([(e as Error).message]); } });
        return () => { vivo = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listo, anio]);

    const meses = useMemo(() => mesesDe(anio, mesHoy), [anio, mesHoy]);
    const cargandoApp = fuentes?.anio !== anio;
    const ev = useMemo(() => (config ? new Evaluacion(config, fuentes?.anio === anio && fuentes.datos ? calcularApp(config, fuentes.datos, meses) : new Map()) : null), [config, fuentes, anio, meses]);
    // Sin mes elegido, los promedios son de los meses cerrados: el que está en curso los cambiaría
    const periodo = useMemo(() => {
        const s = meses.filter(m => (mesesSel.length ? mesesSel.includes(m.slice(5, 7)) : m < mesHoy));
        return s.length ? s : meses;
    }, [meses, mesesSel, mesHoy]);

    if (autorizado === false) return (
        <div className="bg-white rounded-2xl p-10 border border-[#e2ded5] flex flex-col items-center gap-2 text-center text-sm text-slate-600"><Lock className="w-6 h-6 text-[#324354]" /> Esta pestaña es reservada. Su usuario no tiene acceso.</div>
    );
    if (error) return <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>;
    if (!ev || !config) return <div className="bg-white rounded-2xl p-10 border border-[#e2ded5] flex items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Cargando indicadores…</div>;
    if (!config.personas.length) return <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Todavía no hay supervisores cargados. Falta ejecutar 1_supervisores_historico.sql en Supabase.</p>;

    const personas = config.personas.filter(p => (p.activo || anteriores) && meses.some(m => ev.evaluada(p, m)));
    const hayAnteriores = config.personas.some(p => !p.activo && meses.some(m => ev.evaluada(p, m)));
    const persona = personas.find(p => p.id === elegida) ?? personas[0];
    const aniosDisponibles = Array.from({ length: Number(mesHoy.slice(0, 4)) - PRIMER_ANIO + 1 }, (_, i) => String(PRIMER_ANIO + i)).reverse();
    const planta = (p: Persona) => {
        const x = plantasDe(config.asignaciones, p.id, periodo[periodo.length - 1]) ?? plantasDe(config.asignaciones, p.id, [...meses].reverse().find(m => ev.evaluada(p, m)) || '');
        return !x ? '' : x.length > 1 ? 'Todas las plantas' : NOMBRE_PLANTA_VAR[x[0] as PlantaVar] ?? x[0];
    };
    const elegirMes = (m?: string) => { if (m) setMesesSel(s => (s.length === 1 && s[0] === m.slice(5, 7) ? [] : [m.slice(5, 7)])); };
    const cerrados = meses.filter(m => m < mesHoy);

    const serie = persona ? meses.filter(m => ev.evaluada(persona, m)).map(m => {
        const n = ev.nota(persona, m);
        return { mes: m, label: mesCorto(m, false) + (m === mesHoy ? '*' : ''), titulo: mesLargo(m) + (m === mesHoy ? ' (en curso)' : ''), valor: n.nota, cubierto: n.cubierto };
    }) : [];
    const perdidas = persona ? INDICADORES.map(i => ({ id: i.id, nombre: i.nombre, puntos: ev.puntosPerdidos(persona, periodo, i.id) ?? 0, cumpl: ev.indicadorPeriodo(persona, periodo, i.id) }))
        .filter(x => x.puntos > 0.0005).sort((a, b) => b.puntos - a.puntos) : [];
    const mayor = perdidas[0]?.puntos || 1;

    return (
        <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-slate-100 text-xs">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base sm:text-lg font-black text-[#324354]">Indicadores Supervisores</h2>
                        <button onClick={() => setVentana('cerrar')} disabled={cargandoApp} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold bg-[#324354] hover:bg-[#25323f] text-white cursor-pointer disabled:opacity-50"><Lock className="w-3.5 h-3.5" /> Cerrar mes</button>
                        <button onClick={() => setVentana('configurar')} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"><Settings className="w-3.5 h-3.5" /> Configurar</button>
                        {hayAnteriores && <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer"><input type="checkbox" checked={anteriores} onChange={e => setAnteriores(e.target.checked)} /> Ver supervisores anteriores</label>}
                        {cargandoApp && <span className="flex items-center gap-1 text-[11px] text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculando con los datos de la app…</span>}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 first-letter:uppercase">{periodo.length === 1 ? mesLargo(periodo[0]) : `promedio de ${periodo.length} meses`}, meta {pct(META_NOTA)}</p>
                </div>
                <div className="flex items-start gap-2">
                    <FiltroPbi titulo="Año" seleccion={[anio]} opciones={aniosDisponibles.map(a => ({ value: a, label: a }))} onChange={a => { const n = a.filter(x => x !== anio).pop(); if (n) { setAnio(n); setMesesSel([]); } }} onBorrar={() => {}} puedeBorrar={false} />
                    <FiltroPbi titulo="Mes" seleccion={mesesSel} opciones={meses.map(m => ({ value: m.slice(5, 7), label: MESES[Number(m.slice(5, 7)) - 1] }))} onChange={setMesesSel} onBorrar={() => setMesesSel([])} puedeBorrar={mesesSel.length > 0} />
                </div>
            </div>

            {avisos.length > 0 && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">No se pudo leer todo lo de la app. {avisos.join('. ')}</p>}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 lg:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ '--n': Math.max(personas.length, 4) } as React.CSSProperties}>
                {personas.map(p => {
                    const n = ev.periodo(p, periodo);
                    return (
                        <button key={p.id} onClick={() => setElegida(p.id)} title={`${p.nombre}, ${planta(p)}`}
                            className={`text-left px-2 py-1.5 rounded-xl border shadow-2xs cursor-pointer transition min-w-0 ${p.id === persona?.id ? 'border-[#324354] ring-2 ring-[#324354] bg-white' : 'border-slate-200 bg-slate-50 hover:bg-white'}`}>
                            <p className="text-[10px] font-black text-[#324354] truncate">{p.nombre}</p>
                            <p className="flex items-baseline justify-between gap-1"><span className="text-lg font-black leading-tight whitespace-nowrap" style={{ color: colorNota(n, META_NOTA) }}>{pct(n, 1)}</span><span className="text-[9px] text-slate-500 truncate">{planta(p)}</span></p>
                        </button>
                    );
                })}
            </div>

            {persona && <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                    <div className="lg:col-span-4 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200 min-w-0">
                        <h3 className="text-xs sm:text-sm font-black text-[#324354] truncate">Nota de {persona.nombre} por mes</h3>
                        <div className={ALTO}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={serie} margin={{ top: 18, right: 8, left: 0, bottom: 0 }} onClick={(e: any) => elegirMes(serie[Number(e?.activeIndex ?? NaN)]?.mes)} style={{ cursor: 'pointer' }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} />
                                    <YAxis tick={{ fontSize: 10 }} width={46} domain={[0, 1]} tickFormatter={n => pct(n)} />
                                    <Tooltip content={<DetalleMes />} />
                                    <Bar dataKey="valor" isAnimationActive={false} maxBarSize={56}>
                                        {serie.map(s => <Cell key={s.mes} fill={colorNota(s.valor, META_NOTA)} fillOpacity={mesesSel.length && !periodo.includes(s.mes) ? 0.3 : 1} />)}
                                        <LabelList dataKey="valor" position="top" formatter={(n: any) => (n == null ? '' : (n * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 }))} style={{ fontSize: 10, fontWeight: 800, fill: '#334155' }} />
                                    </Bar>
                                    <ReferenceLine y={META_NOTA} stroke={COLOR_META} strokeDasharray="4 4" strokeWidth={1.5} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    <div className="lg:col-span-3 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200 min-w-0">
                        <h3 className="text-xs sm:text-sm font-black text-[#324354] truncate" title="Puntos de la nota que se pierden en promedio: peso × lo que faltó para el 100 %">Qué le baja la nota <span className="text-[10px] font-medium text-slate-500">(puntos)</span></h3>
                        <div className={`${ALTO} overflow-y-auto space-y-2 pt-1.5 pr-1`}>
                            {!perdidas.length && <p className="text-[11px] text-slate-500 pt-6 text-center">Sin puntos perdidos en el periodo.</p>}
                            {perdidas.map(x => (
                                <div key={x.id} title={defIndicador(x.id).ayuda}>
                                    <p className="flex justify-between gap-2 text-[11px] leading-tight"><span className="truncate text-slate-700">{x.nombre} <span className="text-slate-500">al {pct(x.cumpl)}</span></span><b className="tabular-nums text-[#324354]">−{(x.puntos * 100).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b></p>
                                    <div className="h-1.5 rounded bg-slate-100 mt-0.5"><div className="h-1.5 rounded bg-[#7B8E90]" style={{ width: `${(x.puntos / mayor) * 100}%` }} /></div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="lg:col-span-5 bg-white rounded-xl p-2.5 shadow-xs border border-slate-200 min-w-0">
                        <h3 className="text-xs sm:text-sm font-black text-[#324354] truncate">Todos, mes a mes</h3>
                        <div className={`${ALTO} overflow-auto`}>
                            <table className="w-full text-[10px] border-separate border-spacing-[2px]">
                                <thead><tr className="text-[9px] uppercase text-slate-500"><th className="sticky left-0 bg-white text-left font-black">Supervisor</th>{meses.map(m => <th key={m} className="font-black px-0.5">{mesCorto(m, false)}{m === mesHoy && '*'}</th>)}</tr></thead>
                                <tbody>{personas.map(p => (
                                    <tr key={p.id} onClick={() => setElegida(p.id)} className="cursor-pointer">
                                        <td className={`sticky left-0 bg-white whitespace-nowrap pr-1 ${p.id === persona.id ? 'font-black text-[#324354]' : 'text-slate-700'}`}>{p.nombre}</td>
                                        {meses.map(m => { const n = ev.nota(p, m).nota; return <td key={m} className="text-center font-bold tabular-nums rounded px-0.5 py-1" style={{ backgroundColor: fondo(n, META_NOTA), color: tinta(n, META_NOTA) }}>{n == null ? '' : Math.round(n * 100)}</td>; })}
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <Tabla key={persona.id + anio} ev={ev} persona={persona} meses={meses} periodo={periodo} mesHoy={mesHoy} correo={correo} onCelda={setCelda} onGuardado={recargar} />
            </>}

            {celda && <VentanaCeldaSup celda={celda} ev={ev} correo={correo} onClose={() => setCelda(null)} onGuardado={async () => { await recargar(); setCelda(null); }} />}
            {ventana === 'cerrar' && <VentanaCerrar meses={(cerrados.length ? cerrados : meses).slice().reverse()} ev={ev} correo={correo} onClose={() => setVentana(null)} onGuardado={async () => { await recargar(); setVentana(null); }} />}
            {ventana === 'configurar' && <VentanaConfigurar ev={ev} mesHoy={mesHoy} correo={correo} onClose={() => setVentana(null)} onGuardado={recargar} />}
        </section>
    );
}

// Mes × indicador del supervisor elegido. Clic en un valor: de dónde sale. "Editar valores": todas las casillas editables.
function Tabla({ ev, persona, meses, periodo, mesHoy, correo, onCelda, onGuardado }: { ev: Evaluacion; persona: Persona; meses: string[]; periodo: string[]; mesHoy: string; correo: string | null; onCelda: (c: CeldaSup) => void; onGuardado: () => Promise<void> }) {
    const [editando, setEditando] = useState(false);
    const [cambios, setCambios] = useState<Map<string, string>>(new Map()); // mes|indicador → lo escrito
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const suyos = meses.filter(m => ev.evaluada(persona, m));
    const filas = INDICADORES.filter(i => suyos.some(m => ev.celda(persona, m, i.id).peso > 0));
    const escribir = (k: string, t: string, original: string) => setCambios(m => { const n = new Map(m); if (t === original) n.delete(k); else n.set(k, t); return n; });
    const salir = () => { setEditando(false); setCambios(new Map()); setError(null); };
    const guardar = async () => {
        const lista = [...cambios].map(([k, t]) => {
            const [mes, indicador] = k.split('|') as [string, Indicador];
            return { persona: persona.id, mes, indicador, valor_manual: leerPct(t), nota: ev.celda(persona, mes, indicador).fila?.nota ?? null };
        });
        if (lista.some(c => c.valor_manual != null && !(c.valor_manual >= 0 && c.valor_manual <= 2))) { setError('Cada valor debe ser un porcentaje entre 0 y 200.'); return; }
        setGuardando(true);
        setError(null);
        try { await guardarValores(lista, correo); await onGuardado(); salir(); } catch (e) { setError((e as Error).message); }
        setGuardando(false);
    };
    const promedioNota = ev.periodo(persona, periodo);
    return (
        <div className={`bg-white rounded-xl p-2.5 shadow-xs border ${editando ? 'border-amber-500 ring-4 ring-amber-100' : 'border-slate-200'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h3 className="text-xs sm:text-sm font-black text-[#324354]">Detalle de {persona.nombre} <span className="text-[10px] font-medium text-slate-500 ml-1">{editando ? 'Escriba el cumplimiento en %. Una casilla vacía vuelve al valor automático.' : 'Toque un valor para ver de dónde sale.'}</span></h3>
                {!editando ? <button onClick={() => setEditando(true)} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#324354] hover:bg-[#25323f] text-white cursor-pointer"><Pencil className="w-3.5 h-3.5" /> Editar valores</button> : (
                    <div className="flex items-center gap-2 text-xs">
                        <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">Modo edición</span>
                        <button onClick={salir} disabled={guardando} className="px-2.5 py-1 rounded-lg font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer disabled:opacity-50">Cancelar</button>
                        <button onClick={guardar} disabled={guardando || !cambios.size} className="px-2.5 py-1 rounded-lg font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer disabled:opacity-50 disabled:cursor-default">{guardando ? 'Guardando…' : `Guardar${cambios.size ? ` (${cambios.size})` : ''}`}</button>
                    </div>
                )}
            </div>
            {error && <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-1">{error}</p>}
            <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-separate border-spacing-[2px]">
                    <thead><tr className="text-[9.5px] uppercase text-slate-500">
                        <th className="sticky left-0 z-10 bg-white text-left font-black pr-2 min-w-[150px]">Indicador</th>
                        <th className="font-black px-1.5" title="Peso vigente en el último mes">Peso</th><th className="font-black px-1.5">Meta</th>
                        {suyos.map(m => <th key={m} className="font-black px-1.5">{mesCorto(m, false)}{m === mesHoy && '*'}</th>)}
                        <th className="font-black px-1.5 bg-[#F6F3EE]">Prom.</th>
                    </tr></thead>
                    <tbody>
                        {filas.map(i => {
                            const prom = ev.indicadorPeriodo(persona, periodo, i.id), pesoHoy = ev.celda(persona, suyos[suyos.length - 1], i.id).peso;
                            return (
                                <tr key={i.id}>
                                    <td className="sticky left-0 z-10 bg-white whitespace-nowrap pr-2 text-slate-700 font-bold" title={i.ayuda}>{i.nombre}</td>
                                    <td className="text-center tabular-nums text-slate-500 whitespace-nowrap">{pesoHoy ? pct(pesoHoy) : '—'}</td><td className="text-center tabular-nums text-slate-500 whitespace-nowrap">{pct(i.meta)}</td>
                                    {suyos.map(m => {
                                        const c = ev.celda(persona, m, i.id);
                                        if (!c.peso) return <td key={m} className="text-center text-slate-300" title="Este mes no se midió">·</td>;
                                        if (editando) {
                                            const k = `${m}|${i.id}`, original = aTexto(c.valor), escrito = cambios.get(k);
                                            return (
                                                <td key={m} className="text-center">
                                                    <input type="number" step="any" min={0} value={escrito ?? original} disabled={guardando} aria-label={`${i.nombre} ${mesLargo(m)}`} onChange={e => escribir(k, e.target.value, original)}
                                                        className={`w-[58px] text-right tabular-nums rounded border px-1 py-0.5 outline-none focus:ring-2 focus:ring-amber-200 ${escrito != null ? 'border-amber-500 bg-amber-50 font-bold' : 'border-slate-300'}`} />
                                                </td>
                                            );
                                        }
                                        return (
                                            <td key={m} onClick={() => onCelda({ persona, mes: m, indicador: i.id })} title={[`Peso ${pct(c.peso)}`, c.detalle, c.fila?.nota !== c.detalle && c.fila?.nota].filter(Boolean).join('. ')}
                                                className={`text-center tabular-nums whitespace-nowrap rounded px-1 py-1 font-bold cursor-pointer hover:ring-2 hover:ring-[#324354]/40 ${c.valor == null ? 'border border-dashed border-slate-300 text-slate-400' : ''}`} style={{ backgroundColor: fondo(c.valor, i.meta), color: tinta(c.valor, i.meta) }}>
                                                {c.origen === 'manual' ? <span className="text-amber-600">• </span> : c.fila?.nota ? <span className="text-sky-600">• </span> : null}{c.valor == null ? '—' : pct(c.valor, i.meta === 1 ? 0 : 1)}
                                            </td>
                                        );
                                    })}
                                    <td className="text-center tabular-nums whitespace-nowrap bg-[#F6F3EE] font-bold px-1 rounded" style={{ color: tinta(prom, i.meta) }}>{pct(prom, 1)}</td>
                                </tr>
                            );
                        })}
                        <tr className="font-black">
                            <td className="sticky left-0 z-10 bg-[#324354] text-white px-2 py-1 rounded">Nota del mes</td><td className="text-center bg-[#324354] text-white rounded whitespace-nowrap">100 %</td><td className="text-center bg-[#324354] text-white rounded whitespace-nowrap">{pct(META_NOTA)}</td>
                            {suyos.map(m => {
                                const { nota, cubierto } = ev.nota(persona, m), excel = ev.totalExcel(persona, m), difiere = excel != null && nota != null && Math.abs(excel - nota) >= 0.0005;
                                return (
                                    <td key={m} title={[cubierto < 0.999 && nota != null ? `Con datos del ${pct(cubierto)} del peso` : '', difiere ? `El Excel decía ${pct(excel, 1)}` : ''].filter(Boolean).join('. ') || undefined}
                                        className="text-center tabular-nums whitespace-nowrap rounded px-1" style={{ backgroundColor: fondo(nota, META_NOTA), color: tinta(nota, META_NOTA) }}>{pct(nota, 1)}{difiere && <sup className="text-slate-500">e</sup>}</td>
                                );
                            })}
                            <td className="text-center tabular-nums whitespace-nowrap bg-[#F6F3EE] rounded" style={{ color: tinta(promedioNota, META_NOTA) }}>{pct(promedioNota, 1)}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p className="text-[9.5px] text-slate-500 mt-1"><span className="text-amber-600">•</span> escrito a mano <span className="text-sky-600 ml-2">•</span> con nota <span className="ml-2"><sup>e</sup> la nota del Excel era distinta (pase el mouse para verla)</span>{suyos.includes(mesHoy) && <span className="ml-2">* mes en curso: no entra en los promedios</span>}</p>
        </div>
    );
}
