'use client'

// Ficha de la máquina → Repuestos asociados (02/12/2026): los repuestos que tienen asignada esta máquina en la pestaña
// Repuestos (mantenimiento_repuestos_maquinas), con su stock, mínimo y ubicación. Así el catálogo de máquinas y el
// inventario de repuestos quedan conectados en los dos sentidos.

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import IconoRodamiento from '@/components/ui/IconoRodamiento'

const URL_IMG = (img: string) => `https://vuiuorjzonpyobpelyld.supabase.co/storage/v1/object/public/Repuestos/${encodeURIComponent(img)}`
type Rep = { id: number; descripcion: string; sku: string; stock: number; min: number; ubicacion: string; proveedor: string; imagen: string | null }

export default function RepuestosDeMaquina({ maquinaId, onVerRepuesto }: { maquinaId: number | string | null | undefined; onVerRepuesto?: (descripcion: string) => void }) {
    const [reps, setReps] = useState<Rep[] | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (maquinaId == null) return
        let vivo = true
        setReps(null); setError(null)
        ;(async () => {
            const { data: links, error: e1 } = await supabase.from('mantenimiento_repuestos_maquinas').select('repuesto_id').eq('maquina_id', Number(maquinaId))
            if (!vivo) return
            if (e1) { setError(/relation|schema cache/i.test(e1.message) ? 'Falta crear la tabla de repuestos por máquina (mantenimiento_repuestos_maquinas.sql).' : e1.message); setReps([]); return }
            const ids = (links || []).map((l: any) => Number(l.repuesto_id))
            if (!ids.length) { setReps([]); return }
            const { data, error: e2 } = await supabase.from('mantenimiento_repuestos').select('*').in('Modified', ids)
            if (!vivo) return
            if (e2) { setError(e2.message); setReps([]); return }
            setReps((data || []).map((p: any) => ({
                id: Number(p.Modified), descripcion: String(p.Descripcion || ''), sku: String(p['Sku/Modelo'] || ''),
                stock: Number(p['Stock actual'] || 0), min: Number(p.Minimo || 0), ubicacion: String(p['Ubicación'] || ''),
                proveedor: String(p.Proveedor || ''), imagen: p.Imagen || null,
            })).sort((a, b) => a.descripcion.localeCompare(b.descripcion, 'es')))
        })()
        return () => { vivo = false }
    }, [maquinaId])

    if (maquinaId == null) return null
    const bajos = (reps || []).filter(r => r.stock < r.min).length

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-black uppercase tracking-wide text-[#324354] flex items-center gap-2"><IconoRodamiento size={16} /> Repuestos asociados ({reps?.length ?? '…'})</p>
                {bajos > 0 && <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">{bajos} bajo stock</span>}
            </div>
            {error && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{error}</p>}
            {reps === null ? <p className="text-xs text-slate-400 font-bold">Cargando repuestos…</p>
                : reps.length === 0 ? (
                    <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-2xl px-4 py-4 text-sm text-slate-500 text-center">
                        Esta máquina no tiene repuestos asociados. Se asignan desde la pestaña Repuestos → ficha del repuesto → Máquinas asignadas.
                    </div>
                ) : (
                    <div className="bg-white border border-[#e2ded5] rounded-2xl overflow-hidden">
                        <div className="max-h-80 overflow-auto">
                            <table className="w-full text-xs">
                                <thead className="sticky top-0 bg-[#324354] text-white"><tr>
                                    {['', 'Repuesto', 'Stock', 'Mín', 'Ubicación', 'Proveedor'].map((h, i) => <th key={i} className="px-3 py-1.5 text-left font-black whitespace-nowrap">{h}</th>)}
                                </tr></thead>
                                <tbody>
                                    {reps.map(r => {
                                        const est = r.stock < r.min ? 'bg-rose-50 text-rose-700 border-rose-200' : r.stock === r.min && r.min > 0 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        return (
                                            <tr key={r.id} className={`border-b border-slate-100 ${onVerRepuesto ? 'cursor-pointer hover:bg-[#F6F3EE]' : ''}`} onClick={() => onVerRepuesto?.(r.descripcion)}
                                                title={onVerRepuesto ? 'Ver en la pestaña Repuestos' : undefined}>
                                                <td className="px-3 py-1.5 w-12">
                                                    {r.imagen
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        ? <img src={URL_IMG(r.imagen)} alt="" className="w-9 h-9 rounded-full object-cover border border-gray-200" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
                                                        : <div className="w-9 h-9 rounded-full bg-gray-50 border border-gray-200" />}
                                                </td>
                                                <td className="px-3 py-1.5"><span className="font-bold text-[#324354]">{r.descripcion}</span>{r.sku && <span className="block text-[10px] text-slate-400">{r.sku}</span>}</td>
                                                <td className="px-3 py-1.5"><span className={`px-2 py-0.5 rounded-md border font-black ${est}`}>{r.stock}</span></td>
                                                <td className="px-3 py-1.5 font-bold text-slate-500">{r.min}</td>
                                                <td className="px-3 py-1.5 font-bold text-indigo-500 whitespace-nowrap">{r.ubicacion || '—'}</td>
                                                <td className="px-3 py-1.5 text-slate-600">{r.proveedor || '—'}</td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
        </div>
    )
}
