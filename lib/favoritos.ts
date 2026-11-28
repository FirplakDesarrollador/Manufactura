'use client'

// Favoritos por usuario (28/11/2026): hasta 3 accesos rápidos (módulo, submódulo o pantalla/pestaña).
// Se guardan en usuarios.favoritos (jsonb) y se copian en el navegador para mostrarlos al instante.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

export const MAX_FAVORITOS = 3
export type Favorito = { path: string; etiqueta: string }

const EVENTO = 'firplak-favoritos'
const claveLocal = (email: string) => `favoritos:${email.toLowerCase()}`
// El correo va en un ilike: se escapan los comodines para que coincida solo ese correo
const patronCorreo = (email: string) => email.replace(/[\\%_]/g, m => '\\' + m)

function limpiar(v: unknown): Favorito[] {
  if (!Array.isArray(v)) return []
  return v
    .map(x => (typeof x === 'string' ? { path: x, etiqueta: x } : x))
    .filter((x): x is Favorito => !!x && typeof (x as Favorito).path === 'string' && typeof (x as Favorito).etiqueta === 'string')
    .slice(0, MAX_FAVORITOS)
}

function leerLocal(email: string): Favorito[] {
  try { return limpiar(JSON.parse(localStorage.getItem(claveLocal(email)) || '[]')) } catch { return [] }
}
function escribirLocal(email: string, favs: Favorito[]) {
  try { localStorage.setItem(claveLocal(email), JSON.stringify(favs)) } catch { /* sin almacenamiento */ }
}

export function useFavoritos(email?: string | null) {
  const [favoritos, setFavoritos] = useState<Favorito[]>([])

  useEffect(() => {
    if (!email) return
    let vivo = true
    setFavoritos(leerLocal(email))
    supabase.from('usuarios').select('favoritos').ilike('correo', patronCorreo(email)).maybeSingle()
      .then(({ data, error }) => {
        if (!vivo || error || !data) return
        const f = limpiar((data as { favoritos?: unknown }).favoritos)
        setFavoritos(f); escribirLocal(email, f)
      })
    // Si se cambian en otra parte de la misma pantalla (menú ↔ inicio), se actualizan aquí
    const alCambiar = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.email === email) setFavoritos(d.favoritos) }
    window.addEventListener(EVENTO, alCambiar)
    return () => { vivo = false; window.removeEventListener(EVENTO, alCambiar) }
  }, [email])

  /** Guarda la lista; devuelve el error de la base de datos si no se pudo (queda igual en este navegador) */
  const guardar = useCallback(async (nuevos: Favorito[]): Promise<string | null> => {
    if (!email) return 'Sin sesión'
    const f = limpiar(nuevos)
    setFavoritos(f); escribirLocal(email, f)
    window.dispatchEvent(new CustomEvent(EVENTO, { detail: { email, favoritos: f } }))
    const { error } = await supabase.from('usuarios').update({ favoritos: f }).ilike('correo', patronCorreo(email))
    return error ? error.message : null
  }, [email])

  return { favoritos, guardar }
}
