'use client'

// Lista desplegable de selección múltiple estilo Excel (03/12/2026): buscar, "(Seleccionar todo)" y casillas.
// Sin nada marcado = todos. Para barras de filtros con fondo claro (ej. Novedades de mantenimiento → técnicos).

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Filter, X } from 'lucide-react'
import { NINGUNO } from './FiltroColumnaExcel'

export default function SelectorMultipleExcel({ opciones, seleccion, onSeleccion, todos = 'Todos', plural = 'seleccionados', icono, ancho = 'w-[230px]' }: {
    opciones: string[]
    /** Vacío = todos */
    seleccion: string[]
    onSeleccion: (v: string[]) => void
    /** Texto cuando no hay nada marcado (ej. "Todos los técnicos") */
    todos?: string
    /** Ej. "técnicos" → "3 técnicos" */
    plural?: string
    icono?: React.ReactNode
    ancho?: string
}) {
    const [abierto, setAbierto] = useState(false)
    const [q, setQ] = useState('')
    const [pos, setPos] = useState({ x: 0, y: 0 })
    const btn = useRef<HTMLButtonElement>(null)
    const caja = useRef<HTMLDivElement>(null)
    const activo = seleccion.length > 0

    useEffect(() => {
        if (!abierto) return
        const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setAbierto(false) }
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
        document.addEventListener('mousedown', fuera); document.addEventListener('keydown', esc)
        return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
    }, [abierto])

    const visibles = useMemo(() => opciones.filter(o => o.toLowerCase().includes(q.trim().toLowerCase())), [opciones, q])
    const marcado = (v: string) => !activo || seleccion.includes(v)
    const alternar = (v: string) => {
        const base = activo ? seleccion.filter(x => x !== NINGUNO) : opciones
        const next = base.includes(v) ? base.filter(x => x !== v) : [...base, v]
        onSeleccion(next.length === opciones.length ? [] : next.length ? next : [NINGUNO])
    }
    const ninguno = activo && seleccion.every(x => x === NINGUNO)
    const abrir = () => {
        const r = btn.current?.getBoundingClientRect()
        if (r) setPos({ x: Math.min(r.left, window.innerWidth - 270), y: r.bottom + 4 })
        setQ(''); setAbierto(a => !a)
    }
    const texto = !activo ? todos : ninguno ? 'Ninguno' : seleccion.length === 1 ? seleccion[0] : `${seleccion.length} ${plural}`

    return (
        <>
            <button ref={btn} type="button" onClick={abrir} title={ninguno ? 'Ninguno' : activo ? seleccion.join('\n') : todos}
                className={`h-8 flex items-center gap-1.5 rounded-lg px-2 border text-xs font-bold ${ancho} ${activo ? 'bg-[#324354] text-white border-[#324354]' : 'bg-white text-[#324354] border-[#e2ded5] hover:bg-[#F6F3EE]'}`}>
                {icono}
                <span className="flex-1 min-w-0 truncate text-left">{texto}</span>
                {activo
                    ? <span role="button" title="Quitar filtro" onClick={e => { e.stopPropagation(); onSeleccion([]) }} className="w-4 h-4 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"><X size={11} /></span>
                    : <ChevronDown size={14} className="shrink-0" />}
            </button>
            {abierto && typeof document !== 'undefined' && createPortal(
                <div ref={caja} style={{ position: 'fixed', left: Math.max(8, pos.x), top: pos.y, zIndex: 300 }}
                    className="w-64 bg-white border border-[#e2ded5] rounded-xl shadow-2xl p-2 text-xs text-slate-700">
                    <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar…" className="w-full h-7 px-2 mb-1.5 rounded-lg border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                    {q.trim() && visibles.length > 0 ? (
                        <button type="button" onClick={() => onSeleccion(visibles.length === opciones.length ? [] : visibles)}
                            className="w-full text-left flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 font-bold text-[#324354]">
                            <Filter size={12} /> Ver solo los {visibles.length} resultados
                        </button>
                    ) : (
                        <label className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 cursor-pointer font-bold">
                            <input type="checkbox" className="accent-[#324354]" checked={!activo} ref={el => { if (el) el.indeterminate = activo && !ninguno }}
                                onChange={() => onSeleccion(activo ? [] : [NINGUNO])} /> (Seleccionar todo)
                        </label>
                    )}
                    <div className="max-h-64 overflow-y-auto">
                        {visibles.map(o => (
                            <label key={o} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 cursor-pointer">
                                <input type="checkbox" className="accent-[#324354]" checked={marcado(o)} onChange={() => alternar(o)} />
                                <span className="flex-1 truncate" title={o}>{o}</span>
                                {/* Solo esta: como el clic derecho "filtrar por este valor" de Excel */}
                                <button type="button" onClick={e => { e.preventDefault(); onSeleccion([o]) }} className="text-[10px] font-bold text-[#7B8E90] hover:text-[#324354] px-1">solo</button>
                            </label>
                        ))}
                        {!visibles.length && <p className="px-2 py-2 text-slate-400">Sin coincidencias</p>}
                    </div>
                    {activo && <button type="button" onClick={() => onSeleccion([])} className="w-full mt-1.5 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-[#324354]">Borrar filtro</button>}
                </div>,
                document.body
            )}
        </>
    )
}
