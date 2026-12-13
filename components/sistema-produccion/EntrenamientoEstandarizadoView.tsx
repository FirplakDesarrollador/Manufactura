"use client";

// Entrenamiento Estandarizado (EE): % de operarios en L/U de la HILU, por planta / supervisor / jefe / persona.
// Lee en vivo de la HILU de Talento Humano (vista query_hilu + empleados). Pantalla de consulta tipo tablero.
import { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ReferenceLine, LabelList } from 'recharts';
import { RefreshCw, ExternalLink, Search } from 'lucide-react';
import {
    detalleEntrenamientoEstandarizado, plantasEE, supervisoresEE, jefesEE, directorEE,
    type PersonaEE, type EstadoHilu,
} from '@/lib/sistema-produccion/entrenamientoEstandarizado';
import { META_SP, nombrePlanta } from '@/lib/sistema-produccion/cumplimiento';

const LIM_INF = META_SP - 10; // 80: amarillo hasta 10 puntos bajo la meta
// Semáforo del estándar (firplak-ui §6/7.1)
const VERDE = '#3b8f50', AMBAR = '#deb841', ROJO = '#d14747';
const colorPct = (v: number | null) => (v == null ? '#cbd5e1' : v >= META_SP ? VERDE : v >= LIM_INF ? AMBAR : ROJO);
const textoPct = (v: number | null) => (v == null ? '#64748b' : v >= META_SP ? '#2f7a42' : v >= LIM_INF ? '#a8841c' : '#b23b3b');
const f1 = (v: number | null) => (v == null ? '—' : `${v.toFixed(0)}%`);

const ESTADO_COLOR: Record<EstadoHilu, string> = {
    U: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    L: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    I: 'bg-amber-50 text-amber-700 border-amber-200',
    H: 'bg-orange-50 text-orange-700 border-orange-200',
    Pendiente: 'bg-rose-50 text-rose-700 border-rose-200',
};
const ESTADO_TXT: Record<EstadoHilu, string> = { U: 'U', L: 'L', I: 'I', H: 'H', Pendiente: 'Pendiente' };

type Vista = 'planta' | 'supervisor' | 'jefe' | 'persona';
const VISTAS: { k: Vista; label: string }[] = [
    { k: 'planta', label: 'Por planta' },
    { k: 'supervisor', label: 'Por supervisor' },
    { k: 'jefe', label: 'Por jefe' },
    { k: 'persona', label: 'Por persona' },
];

const HILU_URL = 'https://talentohumano.vercel.app';

export default function EntrenamientoEstandarizadoView() {
    const [personas, setPersonas] = useState<PersonaEE[]>([]);
    const [loading, setLoading] = useState(true);
    const [errores, setErrores] = useState<string[]>([]);
    const [vista, setVista] = useState<Vista>('planta');
    const [busca, setBusca] = useState('');

    const cargar = async () => {
        setLoading(true);
        try {
            const { personas, errores } = await detalleEntrenamientoEstandarizado();
            setPersonas(personas);
            setErrores(errores);
        } catch (e: any) {
            setErrores([`Entrenamiento Estandarizado: ${e?.message || e}`]);
        }
        setLoading(false);
    };
    useEffect(() => { cargar(); }, []);

    const porPlanta = useMemo(() => plantasEE(personas), [personas]);
    const supervisores = useMemo(() => supervisoresEE(personas), [personas]);
    const jefes = useMemo(() => jefesEE(porPlanta), [porPlanta]);
    const director = useMemo(() => directorEE(porPlanta), [porPlanta]);
    const totOper = personas.length;
    const totL = personas.filter(p => p.cumple).length;

    // Datos de la tabla según la vista
    const filas = useMemo(() => {
        if (vista === 'planta') return porPlanta.map(x => ({ nombre: `${x.planta} · ${nombrePlanta(x.planta)}`, detalle: '', operarios: x.operarios, enL: x.enL, ee: x.ee }));
        if (vista === 'supervisor') return supervisores.map(x => ({ nombre: x.nombre, detalle: x.detalle || '', operarios: x.operarios, enL: x.enL, ee: x.ee }));
        if (vista === 'jefe') return jefes.map(x => ({ nombre: x.nombre, detalle: x.detalle || '', operarios: x.operarios, enL: x.enL, ee: x.ee }));
        return []; // persona: tabla propia
    }, [vista, porPlanta, supervisores, jefes]);

    const personasFiltradas = useMemo(() => {
        const q = busca.trim().toLowerCase();
        const base = [...personas].sort((a, b) => a.planta.localeCompare(b.planta) || a.nombre.localeCompare(b.nombre));
        if (!q) return base;
        return base.filter(p => [p.nombre, p.cargo, p.jefe, p.planta, nombrePlanta(p.planta)].some(v => (v || '').toLowerCase().includes(q)));
    }, [personas, busca]);

    // Gráfica: siempre por planta (la foto del tablero), ordenada de mayor a menor
    const datosGrafica = useMemo(() => [...porPlanta].filter(x => x.ee != null).sort((a, b) => (b.ee ?? 0) - (a.ee ?? 0))
        .map(x => ({ planta: x.planta, ee: Math.round(x.ee!), label: `${x.enL}/${x.operarios}` })), [porPlanta]);

    return (
        <section className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-[#e2ded5] space-y-3">
            {/* Encabezado */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                    <h2 className="text-base sm:text-lg font-black text-[#324354]">Entrenamiento Estandarizado</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">% de operarios en nivel <b>L</b> o <b>U</b> de la HILU · mínimo exigido: L · meta {META_SP}%</p>
                    <div className="flex items-center gap-2 mt-2">
                        <button onClick={cargar} disabled={loading}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-[11px] bg-[#324354] text-white disabled:opacity-50">
                            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Actualizar
                        </button>
                        <a href={HILU_URL} target="_blank" rel="noopener noreferrer"
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-[11px] bg-white border border-slate-300 text-[#254153] hover:bg-slate-50">
                            <ExternalLink size={13} /> Validar en HILU
                        </a>
                    </div>
                </div>
                {/* Tarjeta total + director */}
                <div className="flex items-center gap-2">
                    <div className="px-3 py-1.5 rounded-xl border shadow-2xs bg-[#324354] text-white">
                        <div className="text-[10px] font-black uppercase tracking-wider text-white/70">Total FIRPLAK (director)</div>
                        <div className="flex items-baseline justify-between gap-3">
                            <span className="text-2xl font-black leading-tight">{f1(director)}</span>
                            <span className="text-[10px] text-white/70">{totL} de {totOper} en L/U · {porPlanta.length} plantas</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tarjetas por planta */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
                {porPlanta.map(x => (
                    <button key={x.planta} onClick={() => setVista('persona')} title="Ver personas"
                        className="px-2 py-1.5 rounded-xl border shadow-2xs text-left bg-white border-slate-200 hover:border-slate-300">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-slate-500">{x.planta}</span>
                            <span className="w-2 h-2 rounded-full" style={{ background: colorPct(x.ee) }} />
                        </div>
                        <div className="flex items-baseline justify-between">
                            <span className="text-lg font-black leading-tight" style={{ color: textoPct(x.ee) }}>{f1(x.ee)}</span>
                            <span className="text-[9px] text-slate-500">{x.enL}/{x.operarios}</span>
                        </div>
                    </button>
                ))}
            </div>

            {errores.length > 0 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] px-3 py-2">
                    {errores.map((e, i) => <div key={i}>{e}</div>)}
                </div>
            )}

            {/* Gráfica por planta */}
            <div className="bg-white rounded-xl p-3 shadow-xs border border-slate-200">
                <div className="text-xs sm:text-sm font-black text-[#324354] mb-1">Cumplimiento por planta</div>
                <div style={{ height: 'max(220px, calc(100dvh - 470px))' }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={datosGrafica} margin={{ top: 16, right: 16, left: 0, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef0ee" vertical={false} />
                            <XAxis dataKey="planta" tick={{ fontSize: 11 }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                            <Tooltip formatter={((v: any, _n: any, p: any) => [`${v}%  (${p?.payload?.label} en L/U)`, 'EE']) as any} />
                            <ReferenceLine y={META_SP} stroke={VERDE} strokeDasharray="4 4" strokeWidth={1.5}
                                label={{ value: `Meta ${META_SP}%`, position: 'right', fill: '#2f7a42', fontSize: 10 }} />
                            <Bar dataKey="ee" radius={[4, 4, 0, 0]} maxBarSize={48}>
                                {datosGrafica.map((d, i) => <Cell key={i} fill={colorPct(d.ee)} />)}
                                <LabelList dataKey="ee" position="top" formatter={((v: any) => `${v}%`) as any} style={{ fontSize: 10, fontWeight: 700, fill: '#324354' }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Selector de vista + tabla */}
            <div className="flex flex-wrap items-center gap-2">
                {VISTAS.map(v => (
                    <button key={v.k} onClick={() => setVista(v.k)}
                        className={`h-7 px-3 rounded-lg font-bold text-[11px] ${vista === v.k ? 'bg-[#324354] text-white shadow-md' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>
                        {v.label}
                    </button>
                ))}
                {vista === 'persona' && (
                    <div className="flex items-center gap-1 h-7 bg-white border border-slate-300 rounded px-2 ml-auto">
                        <Search size={13} className="text-slate-400" />
                        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar persona, cargo, planta…"
                            className="bg-transparent text-[11px] outline-none w-48 sm:w-64" />
                    </div>
                )}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
                {vista === 'persona' ? (
                    <table className="w-full text-[11px]">
                        <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                            <tr>
                                <th className="text-left px-2 py-1.5 font-black">#</th>
                                <th className="text-left px-2 py-1.5 font-black">Operario</th>
                                <th className="text-left px-2 py-1.5 font-black">Cargo</th>
                                <th className="text-left px-2 py-1.5 font-black">Planta</th>
                                <th className="text-left px-2 py-1.5 font-black">Supervisor</th>
                                <th className="text-center px-2 py-1.5 font-black">HILU</th>
                                <th className="text-center px-2 py-1.5 font-black">Cumple</th>
                            </tr>
                        </thead>
                        <tbody>
                            {personasFiltradas.map((p, i) => (
                                <tr key={p.cedula + '|' + i} className="border-t border-slate-100">
                                    <td className="px-2 py-1 text-slate-400">{i + 1}</td>
                                    <td className="px-2 py-1 font-semibold text-[#324354]">{p.nombre}</td>
                                    <td className="px-2 py-1 text-slate-600">{p.cargo || '—'}</td>
                                    <td className="px-2 py-1 text-slate-600">{p.planta}</td>
                                    <td className="px-2 py-1 text-slate-600">{p.jefe || '—'}</td>
                                    <td className="px-2 py-1 text-center">
                                        <span className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-black ${ESTADO_COLOR[p.estado]}`}>{ESTADO_TXT[p.estado]}</span>
                                    </td>
                                    <td className="px-2 py-1 text-center font-black" style={{ color: p.cumple ? '#2f7a42' : '#b23b3b' }}>{p.cumple ? '100%' : '0%'}</td>
                                </tr>
                            ))}
                            {!loading && !personasFiltradas.length && <tr><td colSpan={7} className="px-2 py-4 text-center text-slate-400">Sin resultados.</td></tr>}
                        </tbody>
                    </table>
                ) : (
                    <table className="w-full text-[11px]">
                        <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                            <tr>
                                <th className="text-left px-2 py-1.5 font-black">{vista === 'planta' ? 'Planta' : vista === 'supervisor' ? 'Supervisor' : 'Jefe / Coordinador'}</th>
                                {vista !== 'planta' && <th className="text-left px-2 py-1.5 font-black">Plantas</th>}
                                <th className="text-center px-2 py-1.5 font-black">Operarios</th>
                                <th className="text-center px-2 py-1.5 font-black">En L/U</th>
                                <th className="text-right px-2 py-1.5 font-black">EE %</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filas.map((x, i) => (
                                <tr key={x.nombre + i} className="border-t border-slate-100">
                                    <td className="px-2 py-1 font-semibold text-[#324354]">{x.nombre}</td>
                                    {vista !== 'planta' && <td className="px-2 py-1 text-slate-500">{x.detalle}</td>}
                                    <td className="px-2 py-1 text-center text-slate-600">{x.operarios}</td>
                                    <td className="px-2 py-1 text-center text-slate-600">{x.enL}</td>
                                    <td className="px-2 py-1 text-right font-black" style={{ color: textoPct(x.ee) }}>{f1(x.ee)}</td>
                                </tr>
                            ))}
                            {!loading && !filas.length && <tr><td colSpan={5} className="px-2 py-4 text-center text-slate-400">Sin datos.</td></tr>}
                        </tbody>
                    </table>
                )}
            </div>
            {loading && <div className="text-center text-slate-400 text-[11px] py-2">Cargando desde la HILU de Talento Humano…</div>}
        </section>
    );
}
