'use client'

// Casillas numéricas de toda la app: la rueda del mouse no cambia el número (16/12/2026).
// El navegador sube o baja el valor al girar la rueda sobre una casilla numérica activa. Aquí la casilla se suelta
// antes de que eso pase: el número queda como estaba y la página se desplaza normal.
import { useEffect } from 'react'

export default function SinScrollEnNumeros() {
    useEffect(() => {
        const alGirar = (e: WheelEvent) => {
            const activa = document.activeElement
            if (activa instanceof HTMLInputElement && activa.type === 'number' && e.target === activa) activa.blur()
        }
        document.addEventListener('wheel', alGirar, { capture: true, passive: true })
        return () => document.removeEventListener('wheel', alGirar, { capture: true })
    }, [])
    return null
}
