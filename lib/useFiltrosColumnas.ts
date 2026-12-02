'use client'

// Filtros por columna estilo Excel (03/12/2026): cada columna tiene un "valor de filtro" por fila; el usuario marca
// qué valores ver (sin marcar = todos). Se usa con components/ui/FiltroColumnaExcel en el encabezado de la tabla.
// Las listas de valores de cada columna se calculan con los filtros de las DEMÁS columnas (como Excel).

import { useCallback, useMemo, useRef, useState } from 'react'

export type ValorFiltro = { valor: string; n: number }

/** dd/mm/aaaa → aaaammdd, para ordenar fechas en la lista del filtro */
export const claveFechaDDMM = (v: string) => { const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}${m[2]}${m[1]}` : v }

export function useFiltrosColumnas<T>(
    filas: T[],
    getters: Record<string, (f: T) => string>,
    opciones?: {
        inicial?: Record<string, string[]>
        /** Columnas de fecha (dd/mm/aaaa): su lista se ordena de la más reciente a la más antigua */
        fechas?: string[]
    },
) {
    const [filtros, setFiltros] = useState<Record<string, string[]>>(opciones?.inicial || {})
    // Los getters se pasan en cada render: se guardan en una referencia para no recalcular por eso
    const ref = useRef(getters); ref.current = getters
    const fechas = opciones?.fechas || []
    const val = (col: string, f: T) => { const g = ref.current[col]; const v = g ? g(f) : ''; return v === '' || v == null ? '—' : String(v) }

    const pasa = (f: T, excepto?: string) => Object.entries(filtros).every(([c, sel]) => c === excepto || !sel.length || sel.includes(val(c, f)))

    const filtradas = useMemo(() => filas.filter(f => pasa(f)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [filas, filtros])

    const valores = useMemo(() => {
        const out: Record<string, ValorFiltro[]> = {}
        for (const col of Object.keys(ref.current)) {
            const cuenta = new Map<string, number>()
            for (const f of filas) if (pasa(f, col)) { const v = val(col, f); cuenta.set(v, (cuenta.get(v) || 0) + 1) }
            const lista = [...cuenta].map(([valor, n]) => ({ valor, n }))
            if (fechas.includes(col)) lista.sort((a, b) => claveFechaDDMM(b.valor).localeCompare(claveFechaDDMM(a.valor)))
            else lista.sort((a, b) => a.valor.localeCompare(b.valor, 'es', { numeric: true, sensitivity: 'base' }))
            out[col] = lista
        }
        return out
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filas, filtros])

    const setFiltro = useCallback((col: string, sel: string[]) => setFiltros(p => ({ ...p, [col]: sel })), [])
    const limpiar = useCallback(() => setFiltros({}), [])
    const activos = Object.values(filtros).filter(s => s.length).length

    return { filtros, setFiltro, limpiar, filtradas, valores, activos }
}
