'use client'

// Calidad FV (05/12/2026): lista de órdenes de fabricación para la inspección escogida, con la misma tarjeta de
// Administración del control de piso FV. Salen TODAS las OF abiertas; primero (y resaltadas) las que tienen piezas
// pendientes de esa inspección:
//   Insp. 1 · Acabado 1 → piezas en Ensayo sin la inspección 1
//   Insp. 2 · Ensayo    → piezas en Ensayo con la inspección 1 y sin la 2
//   Insp. 3 · Huacales  → piezas que pasaron el ensayo (Guacales) o que tienen la inspección 1 y se saltan el ensayo
// "Registrar calidad" abre la OF para escoger la unidad (pieza) y registrar sus defectos.

import React, { useEffect, useMemo, useState } from 'react'
import { ClipboardCheck, Loader2, PenLine, Search, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import OrdenCard from '@/components/pintura/OrdenCard'
import { getOrdenesFabricacion, getAllMoldes } from '@/lib/supabase/queries/fibra'
import { etapasPorPieza, ETAPAS_FV, type EtapaFv } from '@/lib/calidad/inspeccionFv'
import type { OrdenFabricacion, Molde } from '@/types/pintura'

type Pendientes = { 1: number; 2: number; 3: number }
const EN_ENSAYO = ['Ensayo', 'Acabado']

/** Piezas pendientes de cada inspección, por OF (una sola consulta para todas las OF) */
async function pendientesPorOf(): Promise<Map<string, Pendientes>> {
    const { data, error } = await supabase.from('query_trazabilidad_fv').select('registrer, orden_fabricacion, estado').in('estado', [...EN_ENSAYO, 'Guacales'])
    if (error) throw new Error(error.message)
    const piezas = ((data || []) as { registrer: string; orden_fabricacion: string; estado: string }[]).filter(p => p.registrer)
    const etapas = await etapasPorPieza(piezas.map(p => p.registrer))
    const m = new Map<string, Pendientes>()
    for (const p of piezas) {
        const of = String(p.orden_fabricacion).trim()
        const c = m.get(of) || { 1: 0, 2: 0, 3: 0 }
        const e = etapas.get(p.registrer) || []
        if (EN_ENSAYO.includes(p.estado)) {
            if (!e.includes(1)) c[1]++
            else {
                if (!e.includes(2)) c[2]++
                if (!e.includes(3)) c[3]++   // con la inspección 1 puede saltarse el ensayo e ir a la 3
            }
        } else if (p.estado === 'Guacales' && !e.includes(3)) c[3]++
        m.set(of, c)
    }
    return m
}

export default function ListaOfCalidadFv({ etapa, version, onElegir, onManual }: {
    etapa: EtapaFv
    /** cambia después de guardar una inspección: recarga los pendientes */
    version: number
    onElegir: (o: OrdenFabricacion) => void
    onManual: () => void
}) {
    const [ordenes, setOrdenes] = useState<OrdenFabricacion[]>([])
    const [moldes, setMoldes] = useState<Molde[]>([])
    const [pend, setPend] = useState<Map<string, Pendientes>>(new Map())
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [buscar, setBuscar] = useState('')

    useEffect(() => {
        let vivo = true
        setCargando(true); setError(null)
        Promise.all([getOrdenesFabricacion(), getAllMoldes(), pendientesPorOf()])
            .then(([o, m, p]) => { if (!vivo) return; setOrdenes(o); setMoldes(m); setPend(p) })
            .catch(e => { if (vivo) setError(e instanceof Error ? e.message : String(e)) })
            .finally(() => { if (vivo) setCargando(false) })
        return () => { vivo = false }
    }, [version])

    const lista = useMemo(() => {
        const t = buscar.trim().toLowerCase()
        const filtradas = !t ? ordenes : ordenes.filter(o => [o.orden_fabricacion, o.producto_descripcion, o.producto_sku, o.pedido, o.cliente, o.cliente_nombre]
            .some(v => String(v ?? '').toLowerCase().includes(t)))
        const n = (o: OrdenFabricacion) => pend.get(String(o.orden_fabricacion).trim())?.[etapa] || 0
        // Primero las que tienen pendientes de esta inspección (se conserva el orden por fecha de entrega)
        return [...filtradas.filter(o => n(o) > 0), ...filtradas.filter(o => n(o) === 0)].map(o => ({ o, n: n(o) }))
    }, [ordenes, pend, etapa, buscar])
    const totalPend = lista.reduce((s, x) => s + x.n, 0)

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[220px] max-w-[520px]">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar OF, descripción, SKU, pedido o cliente"
                        className="w-full h-8 bg-white border border-gray-300 rounded-lg pl-8 pr-7 text-[12px] font-bold text-[#254153] outline-none focus:ring-2 focus:ring-[#324354]/20" />
                    {buscar && <button type="button" onClick={() => setBuscar('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" title="Borrar búsqueda"><X size={14} /></button>}
                </div>
                <span className="text-[11px] font-black text-[#324354]">
                    {lista.length} OF · <span className={totalPend ? 'text-[#7a5f0e]' : 'text-slate-400'}>{totalPend} pieza(s) pendiente(s) de la {ETAPAS_FV[etapa].corto}</span>
                </span>
                <button type="button" onClick={onManual} title="La OF no aparece en la lista: escribirla a mano y escoger la unidad"
                    className="ml-auto h-8 px-3 rounded-lg border border-amber-400 bg-amber-50 text-amber-800 text-[11px] font-bold flex items-center gap-1.5 hover:bg-amber-100">
                    <PenLine size={13} /> No aparece la OF
                </button>
            </div>
            {error && <p className="text-xs font-bold text-[#d14747] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">No se pudieron cargar las órdenes: {error}</p>}
            {cargando ? (
                <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
            ) : lista.length === 0 ? (
                <p className="py-12 text-center text-slate-400 font-bold">No hay órdenes{buscar ? ' con esa búsqueda' : ''}.</p>
            ) : (
                <div className="flex flex-col gap-2">
                    {lista.map(({ o, n }) => (
                        <div key={o.id} className={`bg-white border-2 rounded-lg ${n ? 'border-[#deb841]' : 'border-gray-300'}`}>
                            <div className="rounded-t-md overflow-hidden [&>button]:border-0 [&>button]:rounded-none [&>button]:ring-0 [&>button]:shadow-none">
                                <OrdenCard planta="fv" resaltarSku orden={o} isActive={false} onClick={() => onElegir(o)} moldes={moldes} />
                            </div>
                            <div className={`rounded-b-md border-t-2 px-3 py-1.5 flex flex-wrap items-center gap-2 ${n ? 'border-[#deb841] bg-[#deb841]/10' : 'border-[#e2ded5] bg-[#F6F3EE]'}`}>
                                <span className={`text-[11px] font-black ${n ? 'text-[#7a5f0e]' : 'text-slate-400'}`}>
                                    {n ? `${n} pieza(s) pendiente(s) de la ${ETAPAS_FV[etapa].nombre}` : `Sin piezas pendientes de la ${ETAPAS_FV[etapa].corto}`}
                                </span>
                                <button type="button" onClick={() => onElegir(o)}
                                    className="ml-auto h-9 px-4 rounded-lg bg-[#324354] hover:bg-[#254153] text-white text-xs font-bold flex items-center gap-1.5">
                                    <ClipboardCheck size={15} /> Registrar calidad
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
