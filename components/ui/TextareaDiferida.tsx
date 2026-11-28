'use client'

// Área de texto que escribe "local" y avisa a la página cuando se deja de escribir (o al salir del campo).
// Sirve en ventanas que viven dentro de páginas pesadas (p. ej. Gestor de Mantenimiento): así cada letra no vuelve a
// dibujar toda la página y escribir no se siente lento (28/11/2026).
//
// Con `dictado` muestra un botón de micrófono (dictado por voz, 28/11/2026):
// - lo dictado se AGREGA al final de lo escrito (nunca lo borra);
// - solo se escriben frases terminadas; la frase en curso se muestra aparte, en gris;
// - no repite palabras: cada resultado se usa una sola vez y, si el navegador (Chrome en Android) manda la frase
//   acumulada, solo se toma lo nuevo;
// - botón "Detener"; si el navegador corta solo por silencio, se reanuda hasta que la persona pare.
import React, { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'

type Props = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onValueChange: (v: string) => void
  /** milisegundos sin escribir antes de avisar (por defecto 300) */
  espera?: number
  /** muestra el botón de dictado por voz */
  dictado?: boolean
}

const normalizar = (t: string) => t.toLowerCase().replace(/[.,;:¡!¿?]/g, '').replace(/\s+/g, ' ').trim()

export default function TextareaDiferida({ value, onValueChange, espera = 300, onBlur, dictado = false, className, ...rest }: Props) {
  const [local, setLocal] = useState(value ?? '')
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enviado = useRef(value ?? '')
  const avisar = useRef(onValueChange)
  avisar.current = onValueChange
  const localRef = useRef(local)
  localRef.current = local

  // Si el valor cambia desde afuera (otra orden, limpiar), se toma
  useEffect(() => {
    if ((value ?? '') !== enviado.current) { enviado.current = value ?? ''; setLocal(value ?? '') }
  }, [value])

  const enviar = (v: string) => {
    if (temporizador.current) { clearTimeout(temporizador.current); temporizador.current = null }
    if (v === enviado.current) return
    enviado.current = v
    avisar.current(v)
  }

  // ---------- Dictado por voz ----------
  const [escuchando, setEscuchando] = useState(false)
  const [parcial, setParcial] = useState('')
  const reconocedor = useRef<any>(null)
  const quiereEscuchar = useRef(false)
  const ultimoAgregado = useRef('')

  const agregarTexto = (t: string) => {
    const limpio = t.trim()
    if (!limpio) return
    // No repetir la misma frase dos veces seguidas
    if (normalizar(limpio) === normalizar(ultimoAgregado.current)) return
    ultimoAgregado.current = limpio
    const base = localRef.current
    const nuevo = base && !/\s$/.test(base) ? `${base} ${limpio}` : `${base}${limpio}`
    localRef.current = nuevo
    setLocal(nuevo)
    enviar(nuevo)
  }

  const iniciarSesion = () => {
    const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null
    if (!SR) { alert('Este navegador no permite el dictado por voz. Use Google Chrome o Microsoft Edge.'); quiereEscuchar.current = false; return }
    const rec = new SR()
    rec.lang = 'es-CO'
    rec.continuous = true
    rec.interimResults = true
    const usados = new Set<number>()
    let ultimaFinal = ''
    rec.onresult = (event: any) => {
      let enCurso = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i]
        const texto: string = (r[0]?.transcript || '').trim()
        if (r.isFinal) {
          if (usados.has(i)) continue
          usados.add(i)
          // Android manda a veces la frase acumulada: solo se toma lo que no se había escrito
          let nuevo = texto
          if (ultimaFinal && normalizar(texto).startsWith(normalizar(ultimaFinal))) {
            const palabrasPrevias = ultimaFinal.split(/\s+/).length
            nuevo = texto.split(/\s+/).slice(palabrasPrevias).join(' ')
          }
          ultimaFinal = texto
          agregarTexto(nuevo)
        } else {
          enCurso += (enCurso ? ' ' : '') + texto
        }
      }
      setParcial(enCurso)
    }
    rec.onerror = (e: any) => {
      if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') {
        alert('No hay permiso para usar el micrófono. Actívelo en el navegador para dictar.')
        quiereEscuchar.current = false
      }
    }
    rec.onend = () => {
      setParcial('')
      // El navegador corta solo tras un silencio: se reanuda mientras la persona no haya parado
      if (quiereEscuchar.current) { try { iniciarSesion() } catch { quiereEscuchar.current = false; setEscuchando(false) } }
      else setEscuchando(false)
    }
    reconocedor.current = rec
    rec.start()
    setEscuchando(true)
  }

  const detener = () => {
    quiereEscuchar.current = false
    setParcial('')
    setEscuchando(false)
    try { reconocedor.current?.stop() } catch { /* ya detenido */ }
  }

  const alternarDictado = () => {
    if (escuchando) { detener(); return }
    enviar(localRef.current)
    ultimoAgregado.current = ''
    quiereEscuchar.current = true
    try { iniciarSesion() } catch { quiereEscuchar.current = false; setEscuchando(false) }
  }

  // Al cerrarse la ventana: se detiene el micrófono y se envía el texto pendiente
  useEffect(() => () => {
    quiereEscuchar.current = false
    try { reconocedor.current?.abort?.() } catch { /* nada */ }
    if (temporizador.current) { clearTimeout(temporizador.current); avisar.current(localRef.current) }
  }, [])

  const area = (
    <textarea
      {...rest}
      className={`${className || ''} ${dictado ? 'pb-10' : ''}`}
      value={local}
      onChange={e => {
        const v = e.target.value
        setLocal(v)
        if (temporizador.current) clearTimeout(temporizador.current)
        temporizador.current = setTimeout(() => enviar(v), espera)
      }}
      onBlur={e => { enviar(e.target.value); onBlur?.(e) }}
    />
  )
  if (!dictado) return area

  return (
    <div className="relative">
      {area}
      {escuchando && parcial && (
        <p className="absolute left-3 right-32 bottom-2.5 text-[11px] italic text-gray-400 truncate pointer-events-none" title={parcial}>
          {parcial}…
        </p>
      )}
      <button
        type="button"
        onMouseDown={e => e.preventDefault()}
        onClick={alternarDictado}
        className={`absolute right-2.5 bottom-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-xs cursor-pointer transition-all ${
          escuchando ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse' : 'bg-[#324354] hover:bg-[#25323f] text-white'
        }`}
        title={escuchando ? 'Detener el dictado' : 'Dictar por voz (se agrega al final de lo escrito)'}
      >
        {escuchando ? <><Square className="w-3 h-3 fill-current" /> Detener</> : <><Mic className="w-3.5 h-3.5" /> Dictar</>}
      </button>
    </div>
  )
}
