'use client'

// Triple confirmación para borrar un defecto de la configuración de Calidad (30/11/2026): paso 1 "¿Borrar?", paso 2
// advertencia en ROJO (no se puede deshacer) y paso 3 escribir BORRAR para habilitar el botón. La usan Inspección
// (MS, FV, RMOLD) y Saldos y destrucciones.

import React, { useState } from 'react'
import { AlertTriangle, Trash2 } from 'lucide-react'

export default function ConfirmarBorradoDefecto({ paso, nombre, detalle, borrando, onCancelar, onSiguiente, onBorrar }: {
    paso: 1 | 2 | 3
    nombre: string
    /** p. ej. "Saldo", "Destrucción" o "Inspección" */
    detalle?: string
    borrando?: boolean
    onCancelar: () => void
    onSiguiente: () => void
    onBorrar: () => void
}) {
    const [texto, setTexto] = useState('')
    if (paso === 1) return (
        <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-md p-5">
                <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0"><Trash2 className="w-5 h-5" /></div>
                    <div>
                        <h3 className="text-lg font-black text-[#324354]">¿Borrar este defecto?</h3>
                        <p className="text-sm text-gray-600 mt-1"><b>{nombre}</b>{detalle ? ` · ${detalle}` : ''}</p>
                        <p className="text-xs text-gray-500 mt-2">Dejará de aparecer en la lista para registrar.</p>
                    </div>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                    <button onClick={onCancelar} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                    <button onClick={onSiguiente} className="px-4 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-bold">Sí, borrar</button>
                </div>
            </div>
        </div>
    )
    if (paso === 3) return (
        <div className="fixed inset-0 z-[220] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border-4 border-red-700 ring-4 ring-red-300 shadow-2xl w-full max-w-md overflow-hidden">
                <div className="bg-red-700 text-white px-5 py-3 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" />
                    <h3 className="text-base font-black uppercase tracking-wide">Último paso</h3>
                </div>
                <div className="p-5">
                    <p className="text-sm text-gray-700">Para borrar <b className="text-red-700">{nombre}</b>{detalle ? ` (${detalle})` : ''} escriba la palabra <b className="text-red-700">BORRAR</b>:</p>
                    <input autoFocus value={texto} onChange={e => setTexto(e.target.value)} placeholder="BORRAR"
                        onKeyDown={e => { if (e.key === 'Enter' && texto.trim().toUpperCase() === 'BORRAR' && !borrando) onBorrar() }}
                        className="mt-3 w-full h-10 px-3 rounded-lg border-2 border-red-300 text-sm font-black uppercase tracking-widest text-red-700 outline-none focus:ring-2 focus:ring-red-200" />
                </div>
                <div className="px-5 py-3 bg-red-50 border-t border-red-200 flex justify-end gap-2">
                    <button onClick={onCancelar} disabled={borrando} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                    <button onClick={onBorrar} disabled={borrando || texto.trim().toUpperCase() !== 'BORRAR'}
                        className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-black uppercase flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed">
                        {borrando ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        Borrar
                    </button>
                </div>
            </div>
        </div>
    )
    return (
        <div className="fixed inset-0 z-[210] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border-4 border-red-600 ring-4 ring-red-200 shadow-2xl w-full max-w-md overflow-hidden">
                <div className="bg-red-600 text-white px-5 py-3 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" />
                    <h3 className="text-base font-black uppercase tracking-wide">Confirmación final</h3>
                </div>
                <div className="p-5">
                    <p className="text-sm font-bold text-red-700">Está a punto de borrar definitivamente:</p>
                    <p className="mt-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm font-black text-red-800">{nombre}{detalle ? ` · ${detalle}` : ''}</p>
                    <p className="text-xs text-gray-600 mt-3">Esta acción <b>no se puede deshacer</b>. Se pierde el defecto de la lista y su configuración. Los registros que ya se hicieron con este defecto conservan su nombre.</p>
                </div>
                <div className="px-5 py-3 bg-red-50 border-t border-red-200 flex justify-end gap-2">
                    <button onClick={onCancelar} disabled={borrando} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                    <button onClick={onSiguiente}
                        className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase flex items-center gap-1.5">
                        <Trash2 className="w-3.5 h-3.5" />
                        Borrar definitivamente
                    </button>
                </div>
            </div>
        </div>
    )
}
