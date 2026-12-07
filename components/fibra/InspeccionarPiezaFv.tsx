'use client'

// Botón de las tarjetas de Inspección 1 · Acabado 1, Inspección 2 · Ensayo e Inspección 3 · Huacales del control de piso FV
// (03/12/2026): la notificación ya no la hace producción; la hace Calidad FV al registrar la inspección de la pieza.
// Abre Calidad FV con la etapa, la OF y la pieza ya escogidas.

import React from 'react'
import { useRouter } from 'next/navigation'
import { ClipboardCheck } from 'lucide-react'
import type { EtapaFv } from '@/lib/calidad/inspeccionFv'

export default function InspeccionarPiezaFv({ etapa, of, registrer }: { etapa: EtapaFv; of: string; registrer?: string }) {
    const router = useRouter()
    const ir = () => router.push(`/calidad/fv?etapa=${etapa}&of=${encodeURIComponent(of)}${registrer ? `&pieza=${encodeURIComponent(registrer)}` : ''}`)
    return (
        <div className="flex flex-col items-end gap-0.5">
            <button type="button" onClick={ir} title="Abrir Calidad FV para inspeccionar esta pieza (la inspección la notifica en el control de piso)"
                className="h-9 px-4 rounded-lg bg-[#254153] hover:bg-black text-white text-xs font-black uppercase tracking-wide flex items-center gap-1.5 shadow-sm">
                <ClipboardCheck className="w-4 h-4" /> Inspeccionar
            </button>
            <span className="text-[9px] font-bold text-slate-400">Notifica Calidad FV</span>
        </div>
    )
}
