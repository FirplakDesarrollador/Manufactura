'use client'

// Confirmación antes de eliminar una foto de evidencia en Mantenimiento (30/11/2026), para no borrar por error al
// tocar la ✕ de la miniatura. Uso: const { pedirBorrarFoto, modalBorrarFoto } = useConfirmarBorrarFoto()
//   onClick={() => pedirBorrarFoto(foto, () => quitar(idx))}   y renderizar {modalBorrarFoto}

import React, { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Trash2 } from 'lucide-react'

export function useConfirmarBorrarFoto() {
    const [pendiente, setPendiente] = useState<{ src?: string; borrar: () => void } | null>(null)

    const pedirBorrarFoto = useCallback((src: string | undefined, borrar: () => void) => setPendiente({ src, borrar }), [])

    useEffect(() => {
        if (!pendiente) return
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setPendiente(null) } }
        window.addEventListener('keydown', tecla, true)
        return () => window.removeEventListener('keydown', tecla, true)
    }, [pendiente])

    const modalBorrarFoto = pendiente && typeof document !== 'undefined' ? createPortal(
        <div className="fixed inset-0 z-[13000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onMouseDown={e => { if (e.target === e.currentTarget) setPendiente(null) }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-sm p-5">
                <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0"><Trash2 className="w-5 h-5" /></div>
                    <div className="min-w-0">
                        <h3 className="text-lg font-black text-[#324354]">¿Eliminar esta foto?</h3>
                        <p className="text-xs text-gray-500 mt-1">La foto se quitará de la evidencia.</p>
                    </div>
                </div>
                {pendiente.src && !pendiente.src.startsWith('data:application/pdf') && (
                    <img src={pendiente.src} alt="Foto a eliminar" className="mt-4 w-full max-h-48 object-contain rounded-xl border border-[#e2ded5] bg-[#F6F3EE]" />
                )}
                <div className="mt-5 flex justify-end gap-2">
                    <button type="button" autoFocus onClick={() => setPendiente(null)}
                        className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                    <button type="button" onClick={() => { pendiente.borrar(); setPendiente(null) }}
                        className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5">
                        <Trash2 className="w-3.5 h-3.5" /> Sí, eliminar
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    ) : null

    return { pedirBorrarFoto, modalBorrarFoto }
}
