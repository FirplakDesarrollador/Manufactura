'use client'

// Inspección 1 · Acabado 1 (03/12/2026): piezas que salieron de Pulido (estado Ensayo) y aún no tienen la inspección 1.
// La notificación la hace Calidad FV al registrar la inspección (la pieza sigue en Ensamble / Ensayo).

import React from 'react'
import { getRegistrosParaEnsayo } from '@/lib/supabase/queries/fibra_ensayo'
import { piezasInspeccionadas } from '@/lib/calidad/inspeccionFv'
import { RegistroTrazabilidad } from '@/types/pintura'
import ModuloPiezasFibra from '../ModuloPiezasFibra'
import TarjetaPiezaFibra from '../TarjetaPiezaFibra'
import EstadoEntregaOf from '../EstadoEntregaOf'
import InspeccionarPiezaFv from '../InspeccionarPiezaFv'

async function piezasPendientesInspeccion1(): Promise<RegistroTrazabilidad[]> {
    const piezas = await getRegistrosParaEnsayo()
    const hechas = await piezasInspeccionadas(1, piezas.map(p => p.registrer || '').filter(Boolean))
    return piezas.filter(p => !hechas.has(p.registrer || ''))
}

export default function Inspeccion1FibraModule() {
    return (
        <ModuloPiezasFibra
            cargarPiezas={piezasPendientesInspeccion1}
            tituloLista="Piezas pendientes de Inspección 1 · Acabado 1"
            sinPiezas="No hay piezas pendientes de la inspección 1"
            renderPieza={p => (
                <TarjetaPiezaFibra registro={p.registro} orden={p.orden} moldes={p.moldes}
                    acciones={<InspeccionarPiezaFv etapa={1} of={p.registro.orden_fabricacion} registrer={p.registro.registrer} />}
                    extra={<EstadoEntregaOf of={p.registro.orden_fabricacion} />} />
            )}
        />
    )
}
