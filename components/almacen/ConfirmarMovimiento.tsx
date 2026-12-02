'use client'

// Confirmación rápida de un cambio de stock de repuesto (02/12/2026): muestra antes → después, el tipo de movimiento
// queda como consumo si baja y entrada si sube. Enter confirma, Escape cancela.

import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export type TipoMovimiento = 'consumo' | 'entrada' | 'ajuste' | 'devolucion'
export const TIPOS_MOVIMIENTO: { id: TipoMovimiento; t: string }[] = [
    { id: 'consumo', t: 'Consumo (uso en mantenimiento)' },
    { id: 'entrada', t: 'Entrada (compra / recibo)' },
    { id: 'devolucion', t: 'Devolución al almacén' },
    { id: 'ajuste', t: 'Ajuste de inventario (conteo)' },
]

export default function ConfirmarMovimiento({ descripcion, anterior, nuevo, onConfirmar, onCancelar }: {
    descripcion: string; anterior: number; nuevo: number
    onConfirmar: (tipo: TipoMovimiento, referencia: string) => void
    onCancelar: () => void
}) {
    const sube = nuevo > anterior
    const btn = useRef<HTMLButtonElement>(null)
    useEffect(() => { btn.current?.focus() }, [])
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancelar() }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
    }, [onCancelar])
    if (typeof document === 'undefined') return null
    const dif = nuevo - anterior

    return createPortal(
        <div data-confirmar-mov className="fixed inset-0 z-[10050] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3"
            onMouseDown={e => { if (e.target === e.currentTarget) onCancelar() }}>
            <form className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-md p-5 space-y-4"
                onSubmit={e => { e.preventDefault(); onConfirmar(sube ? 'entrada' : 'consumo', '') }}>
                <p className="text-base text-slate-700 leading-snug">
                    Confirma que estás <b className={sube ? 'text-emerald-700' : 'text-rose-700'}>{sube ? 'sumando' : 'descontando'} {Math.abs(dif)} {Math.abs(dif) === 1 ? 'unidad' : 'unidades'}</b> de la referencia <b className="text-[#324354]">{descripcion}</b>.
                </p>
                <p className="text-xs font-bold text-slate-500">Stock: {anterior} → {nuevo}</p>
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onCancelar} className="h-9 px-4 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-xs font-bold">Cancelar</button>
                    <button ref={btn} type="submit" className="h-9 px-4 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-bold">Confirmar</button>
                </div>
            </form>
        </div>,
        document.body
    )
}
