'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import TrasladosDiarios from '@/components/fibra/traslados/TrasladosDiarios'

// Traslados diarios de cualquier planta de control de piso (consulta SAP), con filtro de planta.
// Reusa exactamente la vista de control de piso (TrasladosDiarios): mismas validaciones, recibo físico y
// "OF abiertas que lo piden". Lo único adicional es el selector de planta de la barra.

type Planta = 'ms' | 'fv' | 'rtm' | 'mbl' | 'cefi'
type RevisionOf = { orden_fabricacion: string; detalle: { item: string; requerido: number; trasladado: number; pendiente: number }[] }

const PLANTAS: { id: Planta; label: string; nombre: string }[] = [
    { id: 'ms', label: 'MS', nombre: 'MS · Mármol Sintético' },
    { id: 'fv', label: 'FV', nombre: 'FV · Fibra de Vidrio' },
    { id: 'rtm', label: 'RTM', nombre: 'RTM · Superficies' },
    { id: 'mbl', label: 'MBL', nombre: 'MBL · Muebles' },
    { id: 'cefi', label: 'CEFI', nombre: 'CEFI' },
]
const TABLA: Record<Planta, string> = {
    ms: 'traslados_of_ms', fv: 'traslados_of_fv', rtm: 'traslados_of_rtm', mbl: 'traslados_of_mbl', cefi: 'traslados_of_cefi',
}

export default function TrasladosDiariosSap() {
    const [planta, setPlanta] = useState<Planta>('ms')
    const [revisiones, setRevisiones] = useState<RevisionOf[]>([])

    // Las "OF abiertas que lo piden" salen de la última revisión Traslados vs orden (tabla por planta).
    // Si una planta aún no tiene esa tabla, simplemente no hay OF que mostrar (no es un error de SAP).
    const cargarRevisiones = useCallback(async (p: Planta) => {
        const { data, error } = await supabase.from(TABLA[p]).select('orden_fabricacion, detalle')
        setRevisiones(error ? [] : ((data || []) as RevisionOf[]))
    }, [])
    useEffect(() => { cargarRevisiones(planta) }, [planta, cargarRevisiones])

    return (
        <div className="h-full flex flex-col bg-slate-50/30">
            <TrasladosDiarios
                planta={planta}
                revisiones={revisiones}
                selectorPlanta={
                    <select value={planta} onChange={e => setPlanta(e.target.value as Planta)}
                        title="Planta de control de piso a consultar en SAP"
                        className="h-8 px-2 bg-slate-50 border border-slate-200 rounded-lg font-black text-[#254153] text-xs outline-none focus:ring-2 focus:ring-[#7B8E90] cursor-pointer">
                        {PLANTAS.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    </select>
                }
            />
        </div>
    )
}
