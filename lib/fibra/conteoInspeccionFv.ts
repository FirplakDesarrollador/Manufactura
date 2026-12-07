'use client'

// Conteos de las inspecciones de Calidad FV para las tarjetas y encabezados del control de piso (05/12/2026).
// Inspección 1 y 2 comparten el estado de la pieza ('Ensayo', columna `acabado` de la OF): se separan con los registros
// de Calidad: Insp. 1 = piezas en Ensayo SIN la inspección 1; Insp. 2 = piezas en Ensayo que ya la tienen (esperan ensayo).

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const cache = new Map<string, Promise<number>>()

/** Piezas de la OF en Ensayo que aún no tienen la Inspección 1 (cacheado por OF + cantidad en Ensayo) */
function pendientesInsp1(of: string, enEnsayo: number): Promise<number> {
    const clave = `${of}|${enEnsayo}`
    let p = cache.get(clave)
    if (!p) {
        p = (async () => {
            const { data: piezas, error } = await supabase.from('query_trazabilidad_fv').select('registrer').eq('orden_fabricacion', of).in('estado', ['Ensayo', 'Acabado'])
            if (error) throw new Error(error.message)
            const regs = ((piezas || []) as { registrer: string }[]).map(x => x.registrer).filter(Boolean)
            if (!regs.length) return 0
            const { data: insp, error: e2 } = await supabase.from('fv_reporte_defectos').select('registrer').eq('etapa', 1).in('registrer', regs)
            if (e2) throw new Error(e2.message)
            const con = new Set(((insp || []) as { registrer: string }[]).map(x => x.registrer))
            return regs.filter(r => !con.has(r)).length
        })()
        p.catch(() => cache.delete(clave))
        cache.set(clave, p)
    }
    return p
}

/** { insp1, insp2 } de una OF a partir de sus piezas en Ensayo. Sin piezas en Ensayo no consulta nada. */
export function useInspeccionesOfFv(of: string | number | null | undefined, enEnsayo: number) {
    const [insp1, setInsp1] = useState<number | null>(enEnsayo > 0 ? null : 0)
    useEffect(() => {
        if (!of || enEnsayo <= 0) { setInsp1(0); return }
        let vivo = true
        pendientesInsp1(String(of).trim(), enEnsayo).then(n => { if (vivo) setInsp1(Math.min(n, enEnsayo)) }).catch(() => { if (vivo) setInsp1(null) })
        return () => { vivo = false }
    }, [of, enEnsayo])
    // Mientras carga (o si falla la consulta) todas cuentan en Insp. 2, como antes
    const i1 = insp1 ?? 0
    return { insp1: i1, insp2: Math.max(0, enEnsayo - i1), cargando: insp1 === null && enEnsayo > 0 }
}

/** Inspecciones 1 registradas hoy en Calidad FV (para "Insp. 1 Hoy" del encabezado) */
export function useInsp1HoyFv() {
    const [n, setN] = useState(0)
    useEffect(() => {
        const d = new Date(); d.setHours(0, 0, 0, 0)
        let vivo = true
        supabase.from('fv_reporte_defectos').select('id', { count: 'exact', head: true }).eq('etapa', 1).gte('created_at', d.toISOString())
            .then(({ count }) => { if (vivo) setN(count || 0) })
        return () => { vivo = false }
    }, [])
    return n
}
