'use client'

// Casilla numérica de toda la app (02/12/2026). Con un <input type="number"> controlado, al borrar el número la
// pantalla lo volvía a poner de inmediato (p. ej. `parseInt(v) || 1`) y había que subirlo con las flechas. Aquí la
// casilla guarda lo que se está escribiendo: se puede borrar y escribir "22" directo. Si se deja vacía (o a medias,
// como "-" o "2."), al salir de la casilla se avisa a la pantalla con el valor vacío y ella decide (mínimo, nulo…).
// Mismas propiedades que <input>; sin `value` se comporta como un <input> normal.

import React, { forwardRef, useEffect, useRef, useState } from 'react'

type Props = React.InputHTMLAttributes<HTMLInputElement>
const incompleto = (t: string) => t === '' || t === '-' || t === '.' || t === '-.' || /[.,]$/.test(t)
const igual = (t: string, v: string) => (t === '' || v === '' ? t === v : Number(t) === Number(v))

const InputNumero = forwardRef<HTMLInputElement, Props>(function InputNumero({ value, onChange, onBlur, ...rest }, ref) {
    const controlado = value !== undefined
    const externo = value == null ? '' : String(value)
    const [texto, setTexto] = useState(externo)
    const escribiendo = useRef(false)

    // Cambios desde la pantalla: se respeta lo que se escribe si vale lo mismo ("02", "2.50")
    useEffect(() => {
        if (!controlado) return
        setTexto(t => (escribiendo.current && (incompleto(t) || igual(t, externo)) ? t : externo))
    }, [externo, controlado])

    if (!controlado) return <input ref={ref} onChange={onChange} onBlur={onBlur} {...rest} />

    return (
        <input
            ref={ref}
            {...rest}
            value={texto}
            onChange={e => {
                const t = e.target.value
                escribiendo.current = true
                setTexto(t)
                if (!incompleto(t)) onChange?.(e)
            }}
            onBlur={e => {
                escribiendo.current = false
                if (incompleto(texto) && onChange) onChange(e as unknown as React.ChangeEvent<HTMLInputElement>)
                // Lo que quedó en pantalla es lo que la pantalla aceptó (mínimos, máximos, redondeos)
                setTexto(externo)
                onBlur?.(e)
            }}
        />
    )
})

export default InputNumero
