'use client'

// Cerrar una orden de mantenimiento SIN ejecutarla (07/12/2026). Solo Planificador (editar).
//  - No ejecutada: debía hacerse y no se hizo (p. ej. la reemplaza la orden siguiente del mismo plan) → cuenta como
//    incumplida en los indicadores.
//  - Cancelada: la orden no debía existir (duplicada, error, equipo dado de baja) → sale de los indicadores.
// No se borra: queda en el historial con el motivo, la orden que la reemplaza y quién la cerró. Ver mant_ordenes_no_ejecutadas.sql.

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Ban, Loader2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

export const ESTADOS_SIN_EJECUTAR = ['No ejecutada', 'Cancelada']

// Correctivos (07/12/2026): mismos estados, motivos propios
const MOTIVOS_CORRECTIVO: Record<'No ejecutada' | 'Cancelada', string[]> = {
    'No ejecutada': ['La falla ya no se presenta', 'Equipo en producción (no se pudo parar)', 'Sin repuesto o material', 'Sin técnico disponible', 'Otro'],
    'Cancelada': ['Reporte duplicado', 'No era una falla', 'Equipo dado de baja o fuera de servicio', 'Otro'],
}
const MOTIVOS: Record<'No ejecutada' | 'Cancelada', string[]> = {
    'No ejecutada': ['Reemplazada por la orden siguiente del plan', 'Equipo en producción (no se pudo parar)', 'Sin repuesto o material', 'Sin técnico disponible', 'Otro'],
    'Cancelada': ['Orden duplicada', 'Equipo dado de baja o fuera de servicio', 'Plan mal creado / no aplica', 'Otro'],
}

const ahoraLocal = () => {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    return d.toISOString().slice(0, 19).replace('T', ' ')
}

export default function CerrarSinEjecutarModal({ orden, ordenMasNueva, userEmail, onCerrar, onHecho, tipoInicial = 'No ejecutada', correctivo = false, tarjeta }: {
    /** Tarjeta TPM que solo existe en tarjetas_falla_anomalia (sin orden): al cerrarla se crea su orden ya cerrada */
    tarjeta?: { maquina?: string; planta?: string; prioridad?: string; tecnico?: string; reportado_por?: string | null; fecha_reporte?: string | null }
    /** id de mantenimiento_ordenes; sin id (correctivos) se busca por código */
    orden: { id: number | null; codigo: string | null; titulo: string }
    correctivo?: boolean
    /** tipo escogido en la lista de estado */
    tipoInicial?: 'No ejecutada' | 'Cancelada'
    /** código de una orden abierta más nueva del mismo plan (si la hay) */
    ordenMasNueva?: string | null
    userEmail?: string
    onCerrar: () => void
    onHecho: () => void
}) {
    const LISTA = correctivo ? MOTIVOS_CORRECTIVO : MOTIVOS
    const [tipo, setTipo] = useState<'No ejecutada' | 'Cancelada'>(tipoInicial)
    const [motivo, setMotivo] = useState(tipoInicial === 'No ejecutada' && ordenMasNueva ? MOTIVOS['No ejecutada'][0] : '')
    const [detalle, setDetalle] = useState('')
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onCerrar() }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
    }, [onCerrar, guardando])

    const reemplazo = !correctivo && tipo === 'No ejecutada' && motivo === MOTIVOS['No ejecutada'][0]

    const guardar = async () => {
        setError(null)
        if (!motivo) { setError('Escoja el motivo.'); return }
        if (motivo === 'Otro' && !detalle.trim()) { setError('Escriba el motivo.'); return }
        if (reemplazo && !ordenMasNueva) { setError('Este plan no tiene una orden más nueva abierta: escoja otro motivo.'); return }
        setGuardando(true)
        const texto = motivo === 'Otro' ? detalle.trim() : detalle.trim() ? `${motivo}: ${detalle.trim()}` : motivo
        const { data, error: e } = await supabase.from('mantenimiento_ordenes').update({
            estado: tipo,
            fecha_cierre: ahoraLocal(),
            motivo_no_ejecucion: texto,
            reemplazada_por: reemplazo ? ordenMasNueva : null,
            cerrado_sin_ejecutar_por: userEmail || null,
            updated_at: new Date().toISOString(),
        }).eq(orden.id != null ? 'id' : 'codigo', orden.id != null ? orden.id : (orden.codigo || '')).select('id')
        // Tarjeta TPM sin orden de trabajo (p. ej. TFA-2026-000157): se crea la orden ya cerrada, así queda en el
        // historial con el motivo y deja de salir en el Planificador y en Mis Tareas
        let filas = data
        let err = e
        if (!err && !filas?.length && correctivo && orden.id == null && orden.codigo && tarjeta) {
            const fechaRep = String(tarjeta.fecha_reporte || '').slice(0, 10)
            const r = await supabase.from('mantenimiento_ordenes').insert([{
                origen: 'TARJETA_TPM', tipo_orden: 'CORRECTIVO', codigo: orden.codigo,
                titulo: `[Tarjeta TPM] ${orden.titulo}`, sintoma_falla: orden.titulo,
                maquina: tarjeta.maquina || 'Equipo General', planta: tarjeta.planta || null,
                tecnico_nombre: tarjeta.tecnico || 'Sin asignar', turno: 'General', prioridad: tarjeta.prioridad || 'Alta',
                fecha_programada: /^\d{4}-\d{2}-\d{2}$/.test(fechaRep) ? fechaRep : ahoraLocal().slice(0, 10),
                duracion_estimada_min: 30, reportado_por: tarjeta.reportado_por || null,
                estado: tipo, fecha_cierre: ahoraLocal(), motivo_no_ejecucion: texto,
                cerrado_sin_ejecutar_por: userEmail || null,
            }]).select('id')
            filas = r.data
            err = r.error
        }
        setGuardando(false)
        const e2 = err
        if (e2) {
            setError(/motivo_no_ejecucion|reemplazada_por|cerrado_sin_ejecutar_por|schema cache/i.test(e2.message)
                ? 'Falta ejecutar mant_ordenes_no_ejecutadas.sql en Supabase.'
                : /check constraint|violates/i.test(e2.message) ? `La base no acepta el estado "${tipo}" (restricción de valores en estado): ${e2.message}` : e2.message)
            return
        }
        if (!filas?.length) { setError(orden.id == null ? 'Esta orden aún no está guardada en Órdenes de trabajo: guarde el correctivo primero y vuelva a intentarlo.' : 'La base no dejó cerrar la orden (permiso de edición en mantenimiento_ordenes).'); return }
        onHecho()
    }

    return createPortal(
        <div className="fixed inset-0 z-[10010] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onCerrar() }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-lg overflow-hidden">
                <div className="flex items-start justify-between gap-3 p-4 border-b border-[#e2ded5]">
                    <div className="min-w-0">
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">Cerrar sin ejecutar</span>
                        <h3 className="text-lg font-black text-[#324354] mt-1.5 leading-snug">{orden.codigo ? `${orden.codigo} · ` : ''}{orden.titulo}</h3>
                    </div>
                    <button type="button" onClick={onCerrar} className="text-slate-400 hover:text-slate-600" title="Cerrar"><X size={18} /></button>
                </div>
                <div className="p-4 space-y-3">
                    {ordenMasNueva && (
                        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2">
                            Este plan ya tiene una orden más nueva abierta: <b>{ordenMasNueva}</b>.
                        </p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                        {(['No ejecutada', 'Cancelada'] as const).map(t => (
                            <button key={t} type="button" onClick={() => { setTipo(t); setMotivo(!correctivo && t === 'No ejecutada' && ordenMasNueva ? MOTIVOS['No ejecutada'][0] : '') }}
                                className={`text-left p-2.5 rounded-xl border-2 ${tipo === t ? 'border-[#324354] bg-[#324354]/5' : 'border-[#e2ded5] bg-white hover:bg-[#F6F3EE]'}`}>
                                <span className="block text-sm font-black text-[#324354]">{t}</span>
                                <span className="block text-[11px] text-slate-500 leading-snug">
                                    {t === 'No ejecutada' ? 'Debía hacerse y no se hizo. Cuenta como incumplida en los indicadores.' : 'La orden no debía existir. Sale de los indicadores.'}
                                </span>
                            </button>
                        ))}
                    </div>
                    <label className="block text-xs font-bold text-gray-700">Motivo
                        <select value={motivo} onChange={e => setMotivo(e.target.value)}
                            className="mt-1 w-full h-9 px-2 rounded-lg border border-gray-300 bg-white text-xs font-bold text-[#324354]">
                            <option value="">Escoja el motivo…</option>
                            {LISTA[tipo].map(m => <option key={m} value={m} disabled={!correctivo && m === MOTIVOS['No ejecutada'][0] && !ordenMasNueva}>{m}{m === MOTIVOS['No ejecutada'][0] && ordenMasNueva ? ` (${ordenMasNueva})` : ''}</option>)}
                        </select>
                    </label>
                    <label className="block text-xs font-bold text-gray-700">{motivo === 'Otro' ? 'Escriba el motivo' : 'Comentario (opcional)'}
                        <textarea value={detalle} onChange={e => setDetalle(e.target.value)} rows={2}
                            className="mt-1 w-full px-2 py-1.5 rounded-lg border border-gray-300 text-xs text-[#324354]" />
                    </label>
                    <p className="text-[11px] text-slate-500">La orden no se borra: queda en el historial con el motivo y quién la cerró. {correctivo ? '' : 'El contador del plan no cambia (el mantenimiento no se hizo).'}</p>
                    {error && <p className="flex items-center gap-2 text-xs font-bold text-[#d14747] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"><AlertTriangle size={14} className="shrink-0" />{error}</p>}
                </div>
                <div className="flex justify-end gap-2 p-3 bg-[#F6F3EE] border-t border-[#e2ded5]">
                    <button type="button" onClick={onCerrar} disabled={guardando} className="h-9 px-4 rounded-lg bg-white border border-[#e2ded5] text-slate-600 text-xs font-bold">Cancelar</button>
                    <button type="button" onClick={() => void guardar()} disabled={guardando}
                        className="h-9 px-4 rounded-lg bg-[#324354] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
                        {guardando ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />} Cerrar como {tipo}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    )
}
