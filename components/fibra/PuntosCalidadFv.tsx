'use client'

// Revisión de Calidad FV de una pieza (05/12/2026): puntos 1 · 2 · 3 = Inspección 1 · Acabado 1, 2 · Ensayo, 3 · Huacales.
// Verde = inspección registrada en Calidad FV; gris = falta. Sale en el Mapa de procesos y en Administración.
// La revisión la dan SOLO los registros de Calidad (fv_reporte_defectos), nunca el estado del control de piso.

import React, { useEffect, useMemo, useState } from 'react'
import { etapasPorPieza } from '@/lib/calidad/inspeccionFv'

const NOMBRES = ['Insp. 1 · Acabado 1', 'Insp. 2 · Ensayo', 'Insp. 3 · Huacales']

export const textoCalidad = (etapas: number[] | undefined) =>
    'Calidad FV: ' + NOMBRES.map((n, i) => `${n} ${etapas?.includes(i + 1) ? '✓' : 'pendiente'}`).join(' · ')

export default function PuntosCalidadFv({ etapas, tamano = 'md', conTitulo = true }: { etapas?: number[]; tamano?: 'sm' | 'md'; conTitulo?: boolean }) {
    const d = tamano === 'sm' ? 'w-2.5 h-2.5 text-[7px]' : 'w-4 h-4 text-[9px]'
    return (
        <span className="inline-flex items-center gap-0.5 shrink-0" title={conTitulo ? textoCalidad(etapas) : undefined}>
            {[1, 2, 3].map(n => {
                const ok = etapas?.includes(n)
                return (
                    <span key={n} className={`${d} rounded-full flex items-center justify-center font-black leading-none ${ok ? 'bg-[#59a96a] text-white' : 'bg-slate-200 text-slate-500 ring-1 ring-slate-300'}`}>
                        {tamano === 'sm' ? '' : n}
                    </span>
                )
            })}
        </span>
    )
}

/** Etapas de Calidad de varias piezas (se recarga cuando cambia la lista o "version") */
export function useEtapasCalidadFv(registrers: string[], version = 0) {
    const clave = useMemo(() => [...new Set(registrers.filter(Boolean))].sort().join(','), [registrers])
    const [mapa, setMapa] = useState<Map<string, number[]>>(new Map())
    useEffect(() => {
        if (!clave) { setMapa(new Map()); return }
        let vivo = true
        etapasPorPieza(clave.split(',')).then(m => { if (vivo) setMapa(m) }).catch(() => { if (vivo) setMapa(new Map()) })
        return () => { vivo = false }
    }, [clave, version])
    return mapa
}
