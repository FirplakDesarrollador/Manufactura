'use client';

import React, { useMemo, useState } from 'react';
import { PROCESOS_CONSUMO, ProcesoConsumoKey, RegistroConsumo } from '@/lib/calidad/consumos';
import FiltroPbi, { semanaIso } from '@/components/calidad/FiltroPbi';
import {
    AlertTriangle,
    BarChart3,
    CheckCircle2,
    Flame,
    Search,
    TrendingUp,
    X,
    Award
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    Cell,
    ReferenceLine,
    LabelList
} from 'recharts';

interface IndicadoresConsumosViewProps {
    registros: RegistroConsumo[];
}

const MESES = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

const fechaCorta = (f: string) => (f ? f.split('-').reverse().join('/') : '—');

type EstadoConsumo = 'ok' | 'alerta' | 'sobreconsumo' | 'bajo';

function clasificarDesviacion(pct: number): EstadoConsumo {
    if (pct > 10) return 'sobreconsumo';
    if (pct > 5) return 'alerta';
    if (pct < -5) return 'bajo';
    return 'ok';
}

const COLOR_ESTADO: Record<EstadoConsumo, string> = {
    ok: '#59a96a',           // Verde FIRPLAK
    alerta: '#deb841',       // Amarillo FIRPLAK
    sobreconsumo: '#d14747', // Rojo FIRPLAK
    bajo: '#0099e5'          // Azul FIRPLAK (por debajo de SAP)
};

/**
 * En Vaciado (MS y FV), el peso no cambia según el color ni el acabado:
 * conserva únicamente la referencia y el tamaño (ej. "LAVAMANOS OSLO 63X48" o "HIDROMASAJE SANTORINI 180X180").
 */
function normalizarReferenciaVaciado(refRaw: string): string {
    const limpia = String(refRaw || '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!limpia) return limpia;

    // 1. Si tiene dimensión AxB (o AxBxC), conservar todo hasta el final del tamaño
    const dimMatch = limpia.match(/\b\d+(?:[.,]\d+)?\s*[X×]\s*\d+(?:[.,]\d+)?(?:\s*[X×]\s*\d+(?:[.,]\d+)?)?\b/);
    if (dimMatch && dimMatch.index != null) {
        const hastaTamano = limpia
            .slice(0, dimMatch.index + dimMatch[0].length)
            .replace(/\s*[X×]\s*/g, 'X')
            .replace(/[-\s]+$/g, '')
            .trim();
        if (hastaTamano) return hastaTamano;
    }

    // 2. Si no tiene AxB (ej. "HIDROMASAJE NORUEGA ISLA 156 BLANCO-PANEL DIGITAL"), cortar antes de acabado/color/accesorios
    const corte = limpia.search(
        /\b(BRILLANTE|MATE|SATINADO|BLANCO|MARFIL|NEGRO|GRIS|GRANITO|NATURAL|PERLA|CHAMPANA|CHAMPAÑA|GALAXIA|ARENA|BEIGE|HUESO|CREMA|OCRE|CAFE|CAFÉ|VERDE|AZUL|ROJO|TERRACOTA|FORT|BASICA|BÁSICA|NUEVA|FULL|PERF|PERFORACION|PERFORACIÓN|SIN\s+PERF|CON\s+FLAUTA)\b/
    );
    if (corte > 0) {
        return limpia.slice(0, corte).replace(/[-\s]+$/g, '').trim();
    }

    return limpia;
}

interface ResumenPieza {
    key: string;
    referencia: string;
    proceso: ProcesoConsumoKey;
    procesoNombre: string;
    planta: 'MS' | 'FV';
    tomas: number;
    promSap: number;
    promReal: number;
    promDif: number;
    difAcumulada: number;
    pctDesviacion: number;
    estado: EstadoConsumo;
}

export default function IndicadoresConsumosView({ registros }: IndicadoresConsumosViewProps) {
    const [procesoFiltro, setProcesoFiltro] = useState<ProcesoConsumoKey | 'todos'>('todos');
    const [soloSobreconsumo, setSoloSobreconsumo] = useState<boolean>(false);
    const [selectedPiezaKey, setSelectedPiezaKey] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [metricaTop, setMetricaTop] = useState<'pct' | 'kg'>('pct');

    // Filtros de calendario estilo Power BI (Año, Mes, Semana, Día)
    const [anios, setAnios] = useState<number[]>([]);
    const [meses, setMeses] = useState<number[]>([]);
    const [semanas, setSemanas] = useState<string[]>([]);
    const [diasSel, setDiasSel] = useState<string[]>([]);

    const nombreProceso = (key: ProcesoConsumoKey) =>
        PROCESOS_CONSUMO.find((p) => p.key === key)?.nombre || key;

    // Fechas disponibles para FiltroPbi
    const todasFechas = useMemo(() => {
        const set = new Set<string>();
        registros.forEach((r) => {
            if (procesoFiltro !== 'todos' && r.proceso !== procesoFiltro) return;
            if (r.fecha && r.fecha.length >= 10) set.add(r.fecha);
        });
        return Array.from(set).sort();
    }, [registros, procesoFiltro]);

    const aniosDisp = useMemo(() => {
        const set = new Set<number>();
        todasFechas.forEach((f) => set.add(Number(f.slice(0, 4))));
        return Array.from(set).sort((a, b) => b - a);
    }, [todasFechas]);

    const fechasAnioMes = useMemo(
        () =>
            todasFechas.filter((f) => {
                if (anios.length && !anios.includes(Number(f.slice(0, 4)))) return false;
                if (meses.length && !meses.includes(Number(f.slice(5, 7)))) return false;
                return true;
            }),
        [todasFechas, anios, meses]
    );

    const variosAnios = anios.length !== 1 && aniosDisp.length > 1;
    const unSoloMes = meses.length === 1 && !variosAnios;

    const opcionesMes = useMemo(() => {
        const set = new Set<number>();
        todasFechas.forEach((f) => {
            if (!anios.length || anios.includes(Number(f.slice(0, 4)))) set.add(Number(f.slice(5, 7)));
        });
        return MESES.map((m, i) => ({ value: String(i + 1), label: m })).filter(
            (o) => set.size === 0 || set.has(Number(o.value))
        );
    }, [todasFechas, anios]);

    const opcionesSemana = useMemo(() => {
        const mapa = new Map<string, { anio: number; semana: number }>();
        fechasAnioMes.forEach((f) => {
            const s = semanaIso(f);
            mapa.set(s.clave, s);
        });
        return Array.from(mapa.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, s]) => ({
                value: k,
                label: `Semana ${s.semana}${variosAnios ? ` · ${s.anio}` : ''}`
            }));
    }, [fechasAnioMes, variosAnios]);

    const opcionesDia = useMemo(
        () =>
            fechasAnioMes
                .filter((f) => !semanas.length || semanas.includes(semanaIso(f).clave))
                .map((f) => ({
                    value: f,
                    label: unSoloMes ? String(Number(f.slice(8, 10))) : fechaCorta(f).slice(0, variosAnios ? 10 : 5)
                })),
        [fechasAnioMes, semanas, unSoloMes, variosAnios]
    );

    // Registros filtrados por calendario
    const registrosPorFecha = useMemo(() => {
        return registros.filter((r) => {
            if (anios.length && !anios.includes(Number(r.fecha.slice(0, 4)))) return false;
            if (meses.length && !meses.includes(Number(r.fecha.slice(5, 7)))) return false;
            if (semanas.length && !semanas.includes(semanaIso(r.fecha).clave)) return false;
            if (diasSel.length && !diasSel.includes(r.fecha)) return false;
            return true;
        });
    }, [registros, anios, meses, semanas, diasSel]);

    // Registros filtrados por proceso activo
    const registrosActivos = useMemo(() => {
        if (procesoFiltro === 'todos') return registrosPorFecha;
        return registrosPorFecha.filter((r) => r.proceso === procesoFiltro);
    }, [registrosPorFecha, procesoFiltro]);

    // Agrupación por Pieza (Referencia + Proceso) para identificar qué piezas consumen más de lo establecido
    const resumenPorPieza = useMemo<ResumenPieza[]>(() => {
        const map = new Map<
            string,
            {
                referencia: string;
                proceso: ProcesoConsumoKey;
                planta: 'MS' | 'FV';
                tomas: number;
                sumSap: number;
                sumReal: number;
                sumDif: number;
            }
        >();

        for (const r of registrosActivos) {
            const esVaciado = r.proceso === 'vaciado_ms' || r.proceso === 'vaciado_fv';
            const ref1 = esVaciado ? normalizarReferenciaVaciado(r.referencia) : r.referencia;
            const ref2 = r.referencia_2
                ? esVaciado
                    ? normalizarReferenciaVaciado(r.referencia_2)
                    : r.referencia_2
                : null;
            const refLabel = ref2 ? `${ref1} + ${ref2}` : ref1;
            const key = `${r.proceso}::${refLabel}`;
            const cur = map.get(key) || {
                referencia: refLabel,
                proceso: r.proceso,
                planta: r.planta,
                tomas: 0,
                sumSap: 0,
                sumReal: 0,
                sumDif: 0
            };
            cur.tomas += 1;
            cur.sumSap += Number(r.peso_sap_total || 0);
            cur.sumReal += Number(r.peso_real || 0);
            cur.sumDif += Number(r.diferencia || 0);
            map.set(key, cur);
        }

        return Array.from(map.entries())
            .map(([key, v]) => {
                const promSap = v.tomas > 0 ? v.sumSap / v.tomas : 0;
                const promReal = v.tomas > 0 ? v.sumReal / v.tomas : 0;
                const promDif = v.tomas > 0 ? v.sumDif / v.tomas : 0;
                const pctDesviacion = v.sumSap > 0 ? ((v.sumReal - v.sumSap) / v.sumSap) * 100 : 0;
                return {
                    key,
                    referencia: v.referencia,
                    proceso: v.proceso,
                    procesoNombre: nombreProceso(v.proceso),
                    planta: v.planta,
                    tomas: v.tomas,
                    promSap: Number(promSap.toFixed(2)),
                    promReal: Number(promReal.toFixed(2)),
                    promDif: Number(promDif.toFixed(2)),
                    difAcumulada: Number(v.sumDif.toFixed(2)),
                    pctDesviacion: Number(pctDesviacion.toFixed(1)),
                    estado: clasificarDesviacion(pctDesviacion)
                };
            })
            .sort((a, b) => b.pctDesviacion - a.pctDesviacion);
    }, [registrosActivos]);

    // KPIs principales
    const kpis = useMemo(() => {
        const totalTomas = registrosActivos.length;
        const sumSap = registrosActivos.reduce((a, r) => a + Number(r.peso_sap_total || 0), 0);
        const sumReal = registrosActivos.reduce((a, r) => a + Number(r.peso_real || 0), 0);
        const sobreconsumoKg = registrosActivos.reduce(
            (a, r) => a + Math.max(0, Number(r.diferencia || 0)),
            0
        );
        const pctGlobal = sumSap > 0 ? ((sumReal - sumSap) / sumSap) * 100 : 0;
        const tomasOk = registrosActivos.filter(
            (r) => Math.abs(Number(r.porcentaje_variacion || 0)) <= 5
        ).length;
        const pctCumplimiento = totalTomas > 0 ? (tomasOk / totalTomas) * 100 : 0;
        const piezasSobreconsumo = resumenPorPieza.filter((p) => p.pctDesviacion > 5).length;

        return {
            totalTomas,
            pctCumplimiento: Number(pctCumplimiento.toFixed(1)),
            sobreconsumoKg: Number(sobreconsumoKg.toFixed(2)),
            pctGlobal: Number(pctGlobal.toFixed(1)),
            piezasSobreconsumo
        };
    }, [registrosActivos, resumenPorPieza]);

    // Gráfica 1: Desviación promedio (%) por Proceso (interactiva)
    const chartProcesos = useMemo(() => {
        return PROCESOS_CONSUMO.map((proc) => {
            const rows = registrosPorFecha.filter((r) => r.proceso === proc.key);
            const sumSap = rows.reduce((a, r) => a + Number(r.peso_sap_total || 0), 0);
            const sumReal = rows.reduce((a, r) => a + Number(r.peso_real || 0), 0);
            const pct = sumSap > 0 ? Number((((sumReal - sumSap) / sumSap) * 100).toFixed(1)) : 0;
            const difKg = Number((sumReal - sumSap).toFixed(2));
            const estado = rows.length === 0 ? 'ok' : clasificarDesviacion(pct);
            return {
                key: proc.key,
                name: proc.nombre,
                tomas: rows.length,
                desviacionPct: pct,
                difKg,
                fill: rows.length === 0 ? '#cbd5e1' : COLOR_ESTADO[estado]
            };
        });
    }, [registrosPorFecha]);

    // Gráfica 2: Top piezas con mayor consumo vs SAP (interactiva)
    const chartTopPiezas = useMemo(() => {
        let pool = soloSobreconsumo
            ? resumenPorPieza.filter((p) => p.difAcumulada > 0)
            : resumenPorPieza;

        const sorted = [...pool].sort((a, b) =>
            metricaTop === 'pct' ? b.pctDesviacion - a.pctDesviacion : b.difAcumulada - a.difAcumulada
        );

        return sorted.slice(0, 8).map((p) => ({
            key: p.key,
            name: p.referencia.length > 22 ? p.referencia.substring(0, 21) + '…' : p.referencia,
            fullName: `${p.referencia} (${p.procesoNombre})`,
            valor: metricaTop === 'pct' ? p.pctDesviacion : p.difAcumulada,
            pctDesviacion: p.pctDesviacion,
            difAcumulada: p.difAcumulada,
            tomas: p.tomas,
            promSap: p.promSap,
            promReal: p.promReal,
            fill: COLOR_ESTADO[p.estado]
        }));
    }, [resumenPorPieza, soloSobreconsumo, metricaTop]);

    // Tabla filtrada de piezas
    const piezasTabla = useMemo(() => {
        return resumenPorPieza.filter((p) => {
            if (selectedPiezaKey && p.key !== selectedPiezaKey) return false;
            if (soloSobreconsumo && p.difAcumulada <= 0) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                if (
                    !p.referencia.toLowerCase().includes(q) &&
                    !p.procesoNombre.toLowerCase().includes(q)
                ) {
                    return false;
                }
            }
            return true;
        });
    }, [resumenPorPieza, selectedPiezaKey, soloSobreconsumo, searchQuery]);

    const hasFilters =
        procesoFiltro !== 'todos' ||
        soloSobreconsumo ||
        selectedPiezaKey !== null ||
        searchQuery.trim() !== '' ||
        anios.length > 0 ||
        meses.length > 0 ||
        semanas.length > 0 ||
        diasSel.length > 0;

    const limpiarFiltros = () => {
        setProcesoFiltro('todos');
        setSoloSobreconsumo(false);
        setSelectedPiezaKey(null);
        setSearchQuery('');
        setAnios([]);
        setMeses([]);
        setSemanas([]);
        setDiasSel([]);
    };

    const getBadgeEstado = (estado: EstadoConsumo) => {
        if (estado === 'sobreconsumo') return 'bg-red-100 text-red-800 border-red-300';
        if (estado === 'alerta') return 'bg-amber-100 text-amber-800 border-amber-300';
        if (estado === 'bajo') return 'bg-sky-100 text-sky-800 border-sky-300';
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    };

    const getLabelEstado = (estado: EstadoConsumo) => {
        if (estado === 'sobreconsumo') return 'Sobreconsumo (>+10%)';
        if (estado === 'alerta') return 'Exceso (+5% a +10%)';
        if (estado === 'bajo') return 'Bajo consumo (<-5%)';
        return 'En estándar (±5%)';
    };

    return (
        <div className="space-y-4">
            {/* Barra de filtros: Procesos + Año/Mes/Semana/Día */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => {
                                setProcesoFiltro('todos');
                                setSelectedPiezaKey(null);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                                procesoFiltro === 'todos'
                                    ? 'bg-[#324354] text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                        >
                            Todos ({registrosPorFecha.length})
                        </button>
                        {PROCESOS_CONSUMO.map((p) => (
                            <button
                                key={p.key}
                                type="button"
                                onClick={() => {
                                    setProcesoFiltro((prev) => (prev === p.key ? 'todos' : p.key));
                                    setSelectedPiezaKey(null);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                                    procesoFiltro === p.key
                                        ? 'bg-[#324354] text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                            >
                                {p.nombre}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                        <FiltroPbi
                            titulo="Año"
                            seleccion={anios.map(String)}
                            opciones={aniosDisp.map((a) => ({ value: String(a), label: String(a) }))}
                            onChange={(v) => {
                                setAnios(v.map(Number));
                                setSemanas([]);
                                setDiasSel([]);
                            }}
                            onBorrar={() => {
                                setAnios([]);
                                setSemanas([]);
                                setDiasSel([]);
                            }}
                            puedeBorrar={anios.length > 0}
                        />
                        <FiltroPbi
                            titulo="Mes"
                            seleccion={meses.map(String)}
                            opciones={opcionesMes}
                            onChange={(v) => {
                                setMeses(v.map(Number));
                                setSemanas([]);
                                setDiasSel([]);
                            }}
                            onBorrar={() => {
                                setMeses([]);
                                setSemanas([]);
                                setDiasSel([]);
                            }}
                            puedeBorrar={meses.length > 0}
                        />
                        <FiltroPbi
                            titulo="Semana"
                            seleccion={semanas}
                            opciones={opcionesSemana}
                            onChange={(v) => {
                                setSemanas(v);
                                setDiasSel([]);
                            }}
                            onBorrar={() => {
                                setSemanas([]);
                                setDiasSel([]);
                            }}
                            puedeBorrar={semanas.length > 0}
                        />
                        <FiltroPbi
                            titulo="Día"
                            seleccion={diasSel}
                            opciones={opcionesDia}
                            onChange={setDiasSel}
                            onBorrar={() => setDiasSel([])}
                            puedeBorrar={diasSel.length > 0}
                        />

                        {hasFilters && (
                            <button
                                type="button"
                                onClick={limpiarFiltros}
                                className="h-6 px-2.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                                <X size={12} /> Limpiar
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* 4 Tarjetas KPI Interactivas */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                    type="button"
                    onClick={() => {
                        setSoloSobreconsumo(false);
                        setSelectedPiezaKey(null);
                    }}
                    className="text-left bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs hover:shadow-md transition cursor-pointer"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-slate-500">En Estándar (±5%)</span>
                        <CheckCircle2 className="w-4 h-4 text-[#59a96a]" />
                    </div>
                    <p
                        className="text-2xl sm:text-3xl font-black mt-1"
                        style={{
                            color:
                                kpis.totalTomas === 0
                                    ? '#94a3b8'
                                    : kpis.pctCumplimiento >= 90
                                    ? '#59a96a'
                                    : kpis.pctCumplimiento >= 85
                                    ? '#deb841'
                                    : '#d14747'
                        }}
                    >
                        {kpis.totalTomas > 0 ? `${kpis.pctCumplimiento}%` : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{kpis.totalTomas} tomas evaluadas</p>
                </button>

                <button
                    type="button"
                    onClick={() => {
                        setSelectedPiezaKey(null);
                        setSoloSobreconsumo((prev) => !prev);
                    }}
                    className={`text-left bg-white rounded-2xl p-4 border transition cursor-pointer hover:shadow-md ${
                        soloSobreconsumo
                            ? 'border-[#d14747] ring-2 ring-red-200 bg-red-50/30'
                            : 'border-slate-200/90 shadow-xs'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-slate-500">Sobreconsumo Acum.</span>
                        <Flame className="w-4 h-4 text-[#d14747]" />
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-[#d14747] mt-1">
                        +{kpis.sobreconsumoKg} kg
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                        {soloSobreconsumo ? '✓ Filtrando sobreconsumo' : 'Exceso real sobre SAP'}
                    </p>
                </button>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-slate-500">Desviación Global</span>
                        <TrendingUp className="w-4 h-4 text-[#0099e5]" />
                    </div>
                    <p
                        className="text-2xl sm:text-3xl font-black mt-1"
                        style={{
                            color: kpis.totalTomas === 0 ? '#94a3b8' : COLOR_ESTADO[clasificarDesviacion(kpis.pctGlobal)]
                        }}
                    >
                        {kpis.totalTomas > 0 ? `${kpis.pctGlobal > 0 ? '+' : ''}${kpis.pctGlobal}%` : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Real total vs SAP total</p>
                </div>

                <button
                    type="button"
                    onClick={() => {
                        setSelectedPiezaKey(null);
                        setSoloSobreconsumo((prev) => !prev);
                    }}
                    className="text-left bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs hover:shadow-md transition cursor-pointer"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-slate-500">Piezas con Exceso</span>
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                    </div>
                    <p
                        className={`text-2xl sm:text-3xl font-black mt-1 ${
                            kpis.piezasSobreconsumo > 0 ? 'text-[#d14747]' : 'text-[#59a96a]'
                        }`}
                    >
                        {kpis.piezasSobreconsumo}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Referencias &gt; +5% sobre SAP</p>
                </button>
            </div>

            {/* 2 Gráficas Analíticas (Dell Pro 14: h-[290px], etiquetas en negrita) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Gráfica 1: Desviación % por Proceso */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div>
                            <h3 className="text-sm sm:text-base font-bold text-[#324354]">
                                Desviación vs SAP por Proceso (%)
                            </h3>
                            <p className="text-xs text-slate-500">
                                Clic en una barra para filtrar las piezas de ese proceso
                            </p>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md">
                            Meta: ±5%
                        </span>
                    </div>

                    <div className="mt-4 h-[290px] w-full">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                            <BarChart data={chartProcesos} margin={{ top: 26, right: 15, left: -10, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} interval={0} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                                <Tooltip
                                    cursor={{ fill: 'rgba(0, 153, 229, 0.08)' }}
                                    content={({ active, payload }) => {
                                        if (active && payload && payload.length) {
                                            const p = payload[0].payload;
                                            return (
                                                <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg space-y-1">
                                                    <p className="font-bold">{p.name}</p>
                                                    <p className="font-extrabold text-sm" style={{ color: p.fill }}>
                                                        Desviación: {p.desviacionPct > 0 ? '+' : ''}
                                                        {p.desviacionPct}%
                                                    </p>
                                                    <p className="text-slate-300 text-[11px]">
                                                        Dif. acumulada: {p.difKg > 0 ? '+' : ''}
                                                        {p.difKg} kg · {p.tomas} tomas
                                                    </p>
                                                </div>
                                            );
                                        }
                                        return null;
                                    }}
                                />
                                <ReferenceLine y={0} stroke="#324354" strokeWidth={1} />
                                <ReferenceLine y={5} stroke="#d14747" strokeDasharray="4 4" strokeWidth={1.5} />
                                <Bar
                                    dataKey="desviacionPct"
                                    radius={[6, 6, 0, 0]}
                                    maxBarSize={46}
                                    className="cursor-pointer"
                                    onClick={(barData: any) => {
                                        const k = (barData?.payload?.key || barData?.key) as ProcesoConsumoKey | undefined;
                                        if (!k) return;
                                        setSelectedPiezaKey(null);
                                        setProcesoFiltro((prev) => (prev === k ? 'todos' : k));
                                    }}
                                >
                                    {chartProcesos.map((entry) => {
                                        const dimmed = procesoFiltro !== 'todos' && procesoFiltro !== entry.key;
                                        return (
                                            <Cell
                                                key={entry.key}
                                                fill={entry.fill}
                                                fillOpacity={dimmed ? 0.3 : 1}
                                                stroke={procesoFiltro === entry.key ? '#324354' : 'none'}
                                                strokeWidth={procesoFiltro === entry.key ? 2 : 0}
                                            />
                                        );
                                    })}
                                    <LabelList
                                        dataKey="desviacionPct"
                                        position="top"
                                        offset={6}
                                        formatter={(val: any) =>
                                            typeof val === 'number'
                                                ? `${val > 0 ? '+' : ''}${val.toFixed(1)}%`
                                                : ''
                                        }
                                        style={{ fill: '#324354', fontSize: 12, fontWeight: 800 }}
                                    />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Gráfica 2: Top Piezas con Mayor Consumo vs SAP */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div>
                            <h3 className="text-sm sm:text-base font-bold text-[#324354]">
                                Piezas con Mayor Consumo vs SAP
                            </h3>
                            <p className="text-xs text-slate-500">
                                Ordenadas de mayor sobreconsumo a menor · clic para enfocar en tabla
                            </p>
                        </div>
                        <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
                            <button
                                type="button"
                                onClick={() => setMetricaTop('pct')}
                                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                    metricaTop === 'pct' ? 'bg-[#324354] text-white' : 'text-slate-600'
                                }`}
                            >
                                % Desv.
                            </button>
                            <button
                                type="button"
                                onClick={() => setMetricaTop('kg')}
                                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                                    metricaTop === 'kg' ? 'bg-[#324354] text-white' : 'text-slate-600'
                                }`}
                            >
                                + Kg
                            </button>
                        </div>
                    </div>

                    <div className="mt-4 h-[290px] w-full">
                        {chartTopPiezas.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                <BarChart
                                    layout="vertical"
                                    data={chartTopPiezas}
                                    margin={{ top: 10, right: 64, left: 10, bottom: 10 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                    <XAxis
                                        type="number"
                                        tick={{ fontSize: 11, fill: '#64748b' }}
                                        tickFormatter={(v) => (metricaTop === 'pct' ? `${v}%` : `${v}kg`)}
                                    />
                                    <YAxis
                                        type="category"
                                        dataKey="name"
                                        tick={{ fontSize: 11, fill: '#475569' }}
                                        width={145}
                                    />
                                    <Tooltip
                                        cursor={{ fill: 'rgba(0, 153, 229, 0.08)' }}
                                        content={({ active, payload }) => {
                                            if (active && payload && payload.length) {
                                                const p = payload[0].payload;
                                                return (
                                                    <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg space-y-1">
                                                        <p className="font-bold">{p.fullName}</p>
                                                        <p className="font-extrabold text-sm" style={{ color: p.fill }}>
                                                            Desviación: {p.pctDesviacion > 0 ? '+' : ''}
                                                            {p.pctDesviacion}% ({p.difAcumulada > 0 ? '+' : ''}
                                                            {p.difAcumulada} kg)
                                                        </p>
                                                        <p className="text-slate-300 text-[11px]">
                                                            Prom. Real {p.promReal} kg vs SAP {p.promSap} kg ({p.tomas}{' '}
                                                            tomas)
                                                        </p>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <ReferenceLine x={0} stroke="#324354" strokeWidth={1} />
                                    {metricaTop === 'pct' && (
                                        <ReferenceLine x={5} stroke="#d14747" strokeDasharray="4 4" strokeWidth={1.5} />
                                    )}
                                    <Bar
                                        dataKey="valor"
                                        radius={[0, 6, 6, 0]}
                                        maxBarSize={22}
                                        className="cursor-pointer"
                                        onClick={(barData: any) => {
                                            const k = barData?.payload?.key || barData?.key;
                                            if (!k) return;
                                            setSelectedPiezaKey((prev) => (prev === k ? null : k));
                                        }}
                                    >
                                        {chartTopPiezas.map((entry) => {
                                            const dimmed = selectedPiezaKey !== null && selectedPiezaKey !== entry.key;
                                            return (
                                                <Cell
                                                    key={entry.key}
                                                    fill={entry.fill}
                                                    fillOpacity={dimmed ? 0.3 : 1}
                                                    stroke={selectedPiezaKey === entry.key ? '#324354' : 'none'}
                                                    strokeWidth={selectedPiezaKey === entry.key ? 2 : 0}
                                                />
                                            );
                                        })}
                                        <LabelList
                                            dataKey="valor"
                                            position="right"
                                            offset={8}
                                            formatter={(val: any) => {
                                                if (typeof val !== 'number') return '';
                                                const sign = val > 0 ? '+' : '';
                                                return metricaTop === 'pct'
                                                    ? `${sign}${val.toFixed(1)}%`
                                                    : `${sign}${val.toFixed(2)} kg`;
                                            }}
                                            style={{ fill: '#324354', fontSize: 12, fontWeight: 800 }}
                                        />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center text-center p-4">
                                <Award className="w-11 h-11 text-emerald-500 mb-2" />
                                <p className="text-sm font-bold text-slate-700">Sin datos de consumo para mostrar</p>
                                <p className="text-xs text-slate-500 mt-1">
                                    Registra tomas o ajusta los filtros de fecha/proceso.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Tabla Ranking de Piezas (Identificación de Sobreconsumo) */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-[#0099e5]" />
                        <div>
                            <h3 className="text-base font-bold text-[#324354]">
                                Ranking de Piezas · Consumo Real vs Establecido (SAP)
                            </h3>
                            <p className="text-xs text-slate-500">
                                Ordenado de mayor sobreconsumo a menor para priorizar ajustes en planta
                            </p>
                        </div>
                    </div>

                    <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar referencia o proceso..."
                            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0099e5]/30"
                        />
                    </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                                <th className="p-3">Pieza / Referencia</th>
                                <th className="p-3">Proceso</th>
                                <th className="p-3 text-center">Tomas</th>
                                <th className="p-3 text-center">Prom. SAP</th>
                                <th className="p-3 text-center">Prom. Real</th>
                                <th className="p-3 text-center">Dif. Prom.</th>
                                <th className="p-3 text-center">Dif. Acum.</th>
                                <th className="p-3 text-center">Desviación %</th>
                                <th className="p-3 text-center">Estado</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {piezasTabla.length > 0 ? (
                                piezasTabla.map((p) => {
                                    const active = selectedPiezaKey === p.key;
                                    return (
                                        <tr
                                            key={p.key}
                                            onClick={() =>
                                                setSelectedPiezaKey((prev) => (prev === p.key ? null : p.key))
                                            }
                                            className={`transition-colors cursor-pointer ${
                                                active ? 'bg-sky-50' : 'hover:bg-slate-50/80'
                                            }`}
                                        >
                                            <td className="p-3 font-bold text-slate-800">{p.referencia}</td>
                                            <td className="p-3 whitespace-nowrap">
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                                                    {p.procesoNombre}
                                                </span>
                                            </td>
                                            <td className="p-3 text-center font-bold text-slate-700">{p.tomas}</td>
                                            <td className="p-3 text-center font-semibold text-slate-600">
                                                {p.promSap} kg
                                            </td>
                                            <td className="p-3 text-center font-bold text-[#324354]">
                                                {p.promReal} kg
                                            </td>
                                            <td
                                                className="p-3 text-center font-black"
                                                style={{ color: COLOR_ESTADO[p.estado] }}
                                            >
                                                {p.promDif > 0 ? '+' : ''}
                                                {p.promDif} kg
                                            </td>
                                            <td
                                                className="p-3 text-center font-black"
                                                style={{ color: COLOR_ESTADO[p.estado] }}
                                            >
                                                {p.difAcumulada > 0 ? '+' : ''}
                                                {p.difAcumulada} kg
                                            </td>
                                            <td
                                                className="p-3 text-center font-black"
                                                style={{ color: COLOR_ESTADO[p.estado] }}
                                            >
                                                {p.pctDesviacion > 0 ? '+' : ''}
                                                {p.pctDesviacion}%
                                            </td>
                                            <td className="p-3 text-center whitespace-nowrap">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getBadgeEstado(
                                                        p.estado
                                                    )}`}
                                                >
                                                    {getLabelEstado(p.estado)}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={9} className="p-8 text-center text-slate-400 font-medium">
                                        No hay piezas registradas con estos filtros.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
