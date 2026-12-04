'use client'

import React from 'react'
import { RegistroTrazabilidad, OrdenFabricacion, Molde } from '@/types/pintura'
import TarjetaPiezaFibra from '../TarjetaPiezaFibra'
import EstadoEntregaOf from '../EstadoEntregaOf'
import AvisoTrasladoOf from '@/components/fibra/AvisoTrasladoOf'
import InspeccionarPiezaFv from '../InspeccionarPiezaFv'

interface RegistroEnsayoCardProps {
    registro: RegistroTrazabilidad
    orden?: OrdenFabricacion
    moldes: Molde[]
    usuarioEmail: string
    onRefresh: () => void
}

// Inspección 2 · Ensayo (03/12/2026): ya no la registra producción; la notifica Calidad FV al inspeccionar la pieza
// (pasa a Huacales, Reparación o Destrucción según decida el inspector). El movimiento de Administración no cambia.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function RegistroEnsayoCard({ registro, orden, moldes, usuarioEmail, onRefresh }: RegistroEnsayoCardProps) {
    const acciones = <InspeccionarPiezaFv etapa={2} of={registro.orden_fabricacion} registrer={registro.registrer} />

    return <TarjetaPiezaFibra registro={registro} orden={orden} moldes={moldes} acciones={acciones} franja="bg-purple-50/40"
        extra={<><EstadoEntregaOf of={registro.orden_fabricacion} /><AvisoTrasladoOf of={registro.orden_fabricacion} /></>} />
}
