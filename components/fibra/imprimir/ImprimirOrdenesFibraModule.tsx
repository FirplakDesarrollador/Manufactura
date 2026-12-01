'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, Printer, RefreshCw, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { esKitReparacion } from '@/lib/fibra/kitReparacion';
import { imprimirOrdenes } from '@/lib/imprimirOrdenes';

// Control de Piso FV → Imprimir órdenes: el supervisor imprime de una vez todas las órdenes de la liberación de un día
// (misma hoja de la OF de SAP con sus 3 etiquetas). La orden puntual se sigue imprimiendo desde SAP → Consulta de órdenes.
// La fecha de liberación es la de SAP (ReleaseDate de la orden de producción): api/sap/liberacion-fv.

interface OrdenLiberada {
    orden_fabricacion: string;
    numero_pedido: string | null;
    cliente: string | null;
    producto_descripcion: string | null;
    cantidad: number | null;
}

const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function ImprimirOrdenesFibraModule() {
    const [fecha, setFecha] = useState(hoyBogota());
    const [ordenes, setOrdenes] = useState<OrdenLiberada[]>([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
    const [busqueda, setBusqueda] = useState('');
    const [imprimiendo, setImprimiendo] = useState<{ cargadas: number; total: number } | null>(null);
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

    const cargar = useCallback(async (f: string) => {
        setCargando(true);
        setError(null);
        setMensaje(null);
        // Órdenes de FV liberadas ese día en SAP (ReleaseDate, la misma de la programación); el cliente se toma de
        // ordenes_fabricacion_fv cuando la orden ya está allí
        let lista: OrdenLiberada[] = [];
        let e: string | null = null;
        try {
            const r = await fetch(`/api/sap/liberacion-fv?fecha=${f}`, { cache: 'no-store' });
            const j = await r.json();
            if (!r.ok || j.error) throw new Error(j.error || `SAP respondió ${r.status}`);
            lista = (j.ordenes || []) as OrdenLiberada[];
            if (lista.length) {
                const { data } = await supabase
                    .from('ordenes_fabricacion_fv')
                    .select('orden_fabricacion, numero_pedido, cliente')
                    .in('orden_fabricacion', lista.map(o => o.orden_fabricacion));
                const app = new Map((data || []).map((x: { orden_fabricacion: string | number; numero_pedido: string | null; cliente: string | null }) => [String(x.orden_fabricacion), x]));
                lista = lista.map(o => ({ ...o, cliente: app.get(o.orden_fabricacion)?.cliente || null, numero_pedido: app.get(o.orden_fabricacion)?.numero_pedido || o.numero_pedido }));
            }
        } catch (x: any) {
            e = x?.message || 'Error consultando SAP';
        }
        if (e) {
            setError(`No se pudieron leer las órdenes: ${e}`);
            setOrdenes([]);
        } else {
            setOrdenes(lista);
            // Por defecto todas, menos los kits de reparación (no se pegan en una bañera)
            setMarcadas(new Set(lista.filter(o => !esKitReparacion(o.producto_descripcion)).map(o => o.orden_fabricacion)));
        }
        setCargando(false);
    }, []);

    useEffect(() => { cargar(fecha); }, [fecha, cargar]);

    const visibles = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        return !q ? ordenes : ordenes.filter(o => [o.orden_fabricacion, o.numero_pedido, o.cliente, o.producto_descripcion].some(v => String(v || '').toLowerCase().includes(q)));
    }, [ordenes, busqueda]);

    const alternar = (of: string) => setMarcadas(prev => {
        const s = new Set(prev);
        if (s.has(of)) s.delete(of); else s.add(of);
        return s;
    });
    const todasVisibles = visibles.length > 0 && visibles.every(o => marcadas.has(o.orden_fabricacion));
    const alternarTodas = () => setMarcadas(prev => {
        const s = new Set(prev);
        visibles.forEach(o => (todasVisibles ? s.delete(o.orden_fabricacion) : s.add(o.orden_fabricacion)));
        return s;
    });

    const imprimir = async () => {
        const ofs = ordenes.map(o => o.orden_fabricacion).filter(of => marcadas.has(of));
        if (!ofs.length) return;
        setMensaje(null);
        setImprimiendo({ cargadas: 0, total: ofs.length });
        try {
            const r = await imprimirOrdenes(ofs, (cargadas, total) => setImprimiendo({ cargadas, total }));
            setMensaje(r.errores.length
                ? { ok: false, texto: `Se prepararon ${r.total} de ${ofs.length} órdenes. No se pudieron traer de SAP: ${r.errores.join(' · ')}` }
                : { ok: true, texto: `${r.total} ${r.total === 1 ? 'orden lista' : 'órdenes listas'} para imprimir.` });
        } catch (e: unknown) {
            setMensaje({ ok: false, texto: (e as Error)?.message || 'No se pudieron imprimir las órdenes' });
        } finally {
            setImprimiendo(null);
        }
    };

    const nMarcadas = ordenes.filter(o => marcadas.has(o.orden_fabricacion)).length;

    return (
        <div className="p-3 sm:p-4 bg-[#F6F3EE] min-h-full">
            <div className="max-w-6xl mx-auto space-y-3">
                {/* Encabezado */}
                <div className="bg-white rounded-2xl border border-[#e2ded5] shadow-sm px-4 py-3 flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="p-2 bg-[#324354] rounded-lg text-white shadow"><Printer className="w-6 h-6" /></span>
                        <div>
                            <h2 className="text-lg font-black text-[#324354]">Imprimir órdenes</h2>
                            <p className="text-xs text-slate-500 capitalize">Liberación del {fechaLarga(fecha)}</p>
                        </div>
                    </div>
                    <div className="flex items-end gap-2">
                        <div>
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Fecha de liberación</label>
                            <input type="date" value={fecha} onChange={e => e.target.value && setFecha(e.target.value)}
                                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold text-[#324354] outline-none focus:border-[#324354] bg-white w-40" />
                        </div>
                        <button onClick={() => cargar(fecha)} disabled={cargando} title="Actualizar"
                            className="h-[34px] px-2.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 flex items-center disabled:opacity-50">
                            <RefreshCw className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`} />
                        </button>
                        <button onClick={imprimir} disabled={!nMarcadas || !!imprimiendo}
                            className="h-[34px] px-4 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-sm font-black flex items-center gap-1.5 disabled:opacity-40">
                            {imprimiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                            {imprimiendo ? `Consultando SAP ${imprimiendo.cargadas}/${imprimiendo.total}…` : `Imprimir ${nMarcadas} ${nMarcadas === 1 ? 'orden' : 'órdenes'}`}
                        </button>
                    </div>
                </div>

                <p className="text-[11px] text-slate-500 flex items-start gap-1.5 px-1">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>Cada orden sale en una hoja con sus 3 etiquetas. En el diálogo de imprimir elija la impresora, o <b>Guardar como PDF</b> para descargarlas todas en un solo PDF. Para una orden puntual use SAP → Consulta de órdenes → Imprimir OF.</span>
                </p>

                {(error || mensaje) && (
                    <p className={`text-xs font-bold rounded-lg px-3 py-2 flex items-start gap-2 border ${error || !mensaje?.ok ? 'text-rose-800 bg-rose-50 border-rose-200' : 'text-emerald-800 bg-emerald-50 border-emerald-200'}`}>
                        {error || !mensaje?.ok ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                        {error || mensaje?.texto}
                    </p>
                )}

                {/* Órdenes de la liberación */}
                <section className="bg-white rounded-2xl border border-[#e2ded5] shadow-sm overflow-hidden">
                    <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50">
                        <h3 className="text-sm font-black text-[#324354] mr-auto">
                            Órdenes liberadas <span className="text-xs font-bold text-slate-400">({nMarcadas} de {ordenes.length} seleccionadas)</span>
                        </h3>
                        <div className="relative">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar OF, pedido, cliente…"
                                className="pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-[#324354]/30" />
                        </div>
                    </div>
                    {cargando ? (
                        <div className="flex items-center justify-center gap-2 py-16 text-slate-500 text-sm"><Loader2 className="w-5 h-5 animate-spin" /> Cargando órdenes…</div>
                    ) : !ordenes.length ? (
                        <p className="text-center text-sm text-slate-400 py-16">No hay órdenes liberadas ese día.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-[#324354] text-white text-[11px] uppercase tracking-wider">
                                    <tr>
                                        <th className="px-3 py-2 w-10"><input type="checkbox" checked={todasVisibles} onChange={alternarTodas} aria-label="Seleccionar todas" className="w-4 h-4 accent-[#f4b000]" /></th>
                                        <th className="text-left px-3 py-2 font-black">OF</th>
                                        <th className="text-left px-3 py-2 font-black">Pedido</th>
                                        <th className="text-left px-3 py-2 font-black">Cliente</th>
                                        <th className="text-left px-3 py-2 font-black">Producto</th>
                                        <th className="text-right px-3 py-2 font-black">Cant.</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {visibles.map(o => {
                                        const kit = esKitReparacion(o.producto_descripcion);
                                        const sel = marcadas.has(o.orden_fabricacion);
                                        return (
                                            <tr key={o.orden_fabricacion} onClick={() => alternar(o.orden_fabricacion)} className={`cursor-pointer ${sel ? 'bg-amber-50/60' : 'hover:bg-slate-50'}`}>
                                                <td className="px-3 py-2 text-center"><input type="checkbox" checked={sel} onChange={() => alternar(o.orden_fabricacion)} onClick={e => e.stopPropagation()} className="w-4 h-4 accent-[#f4b000]" aria-label={`OF ${o.orden_fabricacion}`} /></td>
                                                <td className="px-3 py-2 font-black text-[#324354] whitespace-nowrap">{o.orden_fabricacion}</td>
                                                <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{o.numero_pedido || '—'}</td>
                                                <td className="px-3 py-2 text-slate-600">{o.cliente || '—'}</td>
                                                <td className="px-3 py-2 text-slate-700">
                                                    {o.producto_descripcion || '—'}
                                                    {kit && <span className="ml-1.5 text-[10px] font-black uppercase text-slate-500 bg-slate-100 border border-slate-200 rounded px-1.5 py-px">Kit</span>}
                                                </td>
                                                <td className="px-3 py-2 text-right font-bold">{o.cantidad ?? '—'}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
