'use client'

// Inventario de una bodega de SAP (30/11/2026), p. ej. MP-05 en Semielaborados: todos los artículos con stock en la
// bodega, en vivo desde SAP (solo consulta). Comprometido = lo reservado por órdenes; Disponible = stock − comprometido
// + pedido. Disponible negativo en rojo (falta material para lo comprometido).

import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Package, RefreshCw, Search, X } from 'lucide-react'

type Articulo = { sku: string; descripcion: string; unidad: string; enStock: number; comprometido: number; pedido: number; disponible: number; costo: number }

const num = (n: number, dec = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: dec })
const pesos = (n: number) => n.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

export default function InventarioBodega({ bodega }: { bodega: string }) {
    const [articulos, setArticulos] = useState<Articulo[]>([])
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [consultado, setConsultado] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [soloFaltantes, setSoloFaltantes] = useState(false)

    const cargar = async () => {
        setCargando(true); setError(null)
        try {
            const r = await fetch(`/api/sap/inventario-bodega?bodega=${encodeURIComponent(bodega)}`, { cache: 'no-store' })
            const j = await r.json()
            if (!r.ok || j.error) throw new Error(j.error || `Error ${r.status}`)
            setArticulos(j.articulos || [])
            setConsultado(j.consultado || new Date().toISOString())
        } catch (e: any) {
            setError(`No se pudo traer el inventario de ${bodega} desde SAP: ${e?.message || e}`)
        }
        setCargando(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { cargar() }, [bodega])

    const filtrados = useMemo(() => {
        const q = busqueda.trim().toUpperCase()
        return articulos
            .filter(a => !soloFaltantes || a.disponible < 0)
            .filter(a => !q || a.sku.toUpperCase().includes(q) || a.descripcion.toUpperCase().includes(q))
    }, [articulos, busqueda, soloFaltantes])
    const valorTotal = useMemo(() => filtrados.reduce((t, a) => t + a.enStock * a.costo, 0), [filtrados])
    const faltantes = useMemo(() => articulos.filter(a => a.disponible < 0).length, [articulos])

    return (
        <div className="h-full flex flex-col bg-slate-50/30 overflow-hidden">
            {/* Barra */}
            <div className="px-4 py-2 bg-white border-b border-[#e2ded5] flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 mr-2">
                    <Package size={18} className="text-[#324354]" />
                    <span className="text-sm font-black text-[#324354] uppercase tracking-wide whitespace-nowrap">Inventario {bodega}</span>
                </div>
                <div className="relative flex-1 min-w-[200px] max-w-[460px]">
                    <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar SKU o descripción"
                        className="w-full h-8 pl-8 pr-8 rounded-lg border border-slate-300 bg-[#F6F3EE] text-xs font-semibold text-[#324354] outline-none focus:ring-2 focus:ring-[#324354]/20" />
                    {busqueda && <button onClick={() => setBusqueda('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" title="Limpiar"><X size={14} /></button>}
                </div>
                <div className="flex items-center gap-1.5 ml-auto">
                    <span className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-[#324354] flex items-center whitespace-nowrap">
                        Artículos <b className="ml-1 font-black">{articulos.length}</b>
                    </span>
                    <button onClick={() => setSoloFaltantes(v => !v)} disabled={!faltantes}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap disabled:opacity-40 ${soloFaltantes ? 'bg-[#d14747] text-white border-[#d14747]' : 'bg-rose-50 text-rose-700 border-rose-200'}`}
                        title="Artículos con disponible negativo (lo comprometido supera el stock)">
                        Faltantes <b className="font-black">{faltantes}</b>
                    </button>
                    <span className="h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-800 flex items-center whitespace-nowrap" title="Stock × costo promedio">
                        Valor <b className="ml-1 font-black">{pesos(valorTotal)}</b>
                    </span>
                    <button onClick={cargar} disabled={cargando} title="Consultar de nuevo en SAP"
                        className="h-8 w-8 flex items-center justify-center bg-[#324354] text-white rounded-lg hover:bg-[#254153] disabled:opacity-50">
                        <RefreshCw size={15} className={cargando ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-auto p-4">
                <div className="text-cyan-600 text-xs font-bold mb-2 uppercase">
                    Artículos con stock: {filtrados.length}
                    {consultado && <span className="text-slate-400 normal-case font-semibold"> · en vivo desde SAP, consultado {new Date(consultado).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</span>}
                </div>
                {error ? (
                    <div className="p-4 bg-red-50 border border-red-400 text-red-800 rounded-xl font-bold text-sm flex items-center gap-2"><AlertTriangle size={18} /> {error}</div>
                ) : cargando ? (
                    <div className="text-center py-8 text-gray-500 flex items-center justify-center gap-2"><RefreshCw size={16} className="animate-spin" /> Consultando SAP...</div>
                ) : filtrados.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">{articulos.length ? 'Ningún artículo coincide con la búsqueda' : `La bodega ${bodega} no tiene artículos con stock`}</div>
                ) : (
                    <div className="bg-white rounded-xl border border-[#e2ded5] shadow-sm overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-[#F6F3EE] text-[10px] text-slate-500 uppercase sticky top-0 z-10">
                                <tr>
                                    <th className="px-2 py-2 text-left font-black">SKU</th>
                                    <th className="px-2 py-2 text-left font-black">Descripción</th>
                                    <th className="px-2 py-2 text-right font-black">En stock</th>
                                    <th className="px-2 py-2 text-left font-black">Und</th>
                                    <th className="px-2 py-2 text-right font-black" title="Reservado por órdenes de fabricación">Comprometido</th>
                                    <th className="px-2 py-2 text-right font-black" title="Pedido a proveedores / traslados">Pedido</th>
                                    <th className="px-2 py-2 text-right font-black" title="Stock − comprometido + pedido">Disponible</th>
                                    <th className="px-2 py-2 text-right font-black">Costo prom.</th>
                                    <th className="px-2 py-2 text-right font-black">Valor</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtrados.map(a => (
                                    <tr key={a.sku} className={`border-t border-slate-100 ${a.disponible < 0 ? 'bg-rose-50/40' : ''}`}>
                                        <td className="px-2 py-1.5 font-black text-[#324354] whitespace-nowrap">{a.sku}</td>
                                        <td className="px-2 py-1.5 text-slate-700 max-w-[380px] truncate" title={a.descripcion}>{a.descripcion}</td>
                                        <td className="px-2 py-1.5 text-right font-black text-[#324354]">{num(a.enStock)}</td>
                                        <td className="px-2 py-1.5 text-slate-500">{a.unidad}</td>
                                        <td className="px-2 py-1.5 text-right text-slate-600">{a.comprometido ? num(a.comprometido) : '—'}</td>
                                        <td className="px-2 py-1.5 text-right text-slate-600">{a.pedido ? num(a.pedido) : '—'}</td>
                                        <td className={`px-2 py-1.5 text-right font-black ${a.disponible < 0 ? 'text-[#d14747]' : 'text-emerald-700'}`}>{num(a.disponible)}</td>
                                        <td className="px-2 py-1.5 text-right text-slate-600 whitespace-nowrap">{pesos(a.costo)}</td>
                                        <td className="px-2 py-1.5 text-right text-slate-700 whitespace-nowrap">{pesos(a.enStock * a.costo)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    )
}
