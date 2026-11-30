'use client'

// Ventana de Favoritos (28/11/2026): ver los 3 accesos rápidos del usuario y elegirlos.
// Se usa desde el menú lateral (Header) y desde la tarjeta Favoritos del inicio.
import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Star, X, Search, Pencil, Plus, ArrowUp, Trash2 } from 'lucide-react'
import { OPCIONES_FAVORITOS, abrirRutaMenu } from './menuItems'
import { MAX_FAVORITOS, type Favorito, useFavoritos } from '@/lib/favoritos'

export default function FavoritosModal({ abierto, onCerrar, email, modoInicial = 'ver', pantallaActual }: {
  abierto: boolean
  onCerrar: () => void
  email?: string | null
  modoInicial?: 'ver' | 'editar'
  /** Pantalla donde está el usuario (incluye la pestaña en la dirección) para agregarla como favorito */
  pantallaActual?: Favorito | null
}) {
  const router = useRouter()
  const { favoritos, guardar } = useFavoritos(email)
  const [modo, setModo] = useState<'ver' | 'editar'>(modoInicial)
  const [borrador, setBorrador] = useState<Favorito[]>([])
  const [buscar, setBuscar] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [montado, setMontado] = useState(false)
  useEffect(() => { setMontado(true) }, [])

  useEffect(() => {
    if (!abierto) return
    setBorrador(favoritos); setBuscar(''); setAviso(null)
    setModo(modoInicial === 'ver' && favoritos.length === 0 ? 'editar' : modoInicial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto])

  useEffect(() => {
    if (!abierto) return
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && modo === 'ver') onCerrar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto, modo, onCerrar])

  const grupos = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    const lista = OPCIONES_FAVORITOS.filter(o => !q || `${o.grupo} ${o.etiqueta}`.toLowerCase().includes(q))
    const m = new Map<string, typeof lista>()
    for (const o of lista) { if (!m.has(o.grupo)) m.set(o.grupo, []); m.get(o.grupo)!.push(o) }
    return [...m.entries()]
  }, [buscar])

  if (!abierto || !montado) return null

  const lleno = borrador.length >= MAX_FAVORITOS
  const elegido = (path: string) => borrador.some(f => f.path === path)
  const alternar = (f: Favorito) => {
    if (elegido(f.path)) setBorrador(b => b.filter(x => x.path !== f.path))
    else if (!lleno) setBorrador(b => [...b, f])
  }
  const subir = (i: number) => setBorrador(b => { if (i === 0) return b; const n = [...b]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n })
  const ir = (f: Favorito) => { onCerrar(); abrirRutaMenu(f.path, router, email) }
  const guardarCambios = async () => {
    setGuardando(true)
    const err = await guardar(borrador)
    setGuardando(false)
    if (err) { setAviso(`Se guardaron solo en este equipo: ${err}`); return }
    setModo('ver')
  }
  const actualYaEsta = !!pantallaActual && elegido(pantallaActual.path)

  return createPortal(
    <div className="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto font-sans"
      onMouseDown={e => { if (e.target === e.currentTarget && modo === 'ver') onCerrar() }}>
      <div className={`bg-white rounded-2xl p-4 sm:p-5 border-2 shadow-2xl w-full ${modo === 'editar' ? 'max-w-2xl border-amber-500 ring-4 ring-amber-100' : 'max-w-md border-[#324354]'} max-h-[94vh] flex flex-col`}>
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" /> Favoritos
            </span>
            <h2 className="text-xl font-black text-[#324354] mt-1.5">{modo === 'editar' ? `Elegir favoritos (máx. ${MAX_FAVORITOS})` : 'Mis accesos rápidos'}</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {modo === 'editar' && <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">Modo edición</span>}
            {modo === 'ver' && (
              <button onClick={onCerrar} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer" title="Cerrar"><X className="w-5 h-5" /></button>
            )}
          </div>
        </div>

        {modo === 'ver' ? (
          <>
            <div className="flex flex-col gap-2">
              {favoritos.map(f => (
                <button key={f.path} onClick={() => ir(f)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-[#e2ded5] bg-[#F6F3EE] hover:bg-[#324354] hover:text-white text-[#324354] font-bold text-sm text-left transition-colors cursor-pointer">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
                  <span className="truncate">{f.etiqueta}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2 pt-3 border-t border-[#e2ded5]">
              <button onClick={() => { setBorrador(favoritos); setModo('editar') }}
                className="px-4 py-2 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Pencil className="w-3.5 h-3.5" /> Editar favoritos
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Elegidos, en orden */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5">
              <p className="text-[10px] font-black uppercase tracking-wide text-amber-800 mb-1.5">Elegidos ({borrador.length}/{MAX_FAVORITOS})</p>
              {borrador.length === 0 ? (
                <p className="text-xs text-slate-500">Marque hasta {MAX_FAVORITOS} módulos, submódulos o la pantalla actual.</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {borrador.map((f, i) => (
                    <div key={f.path} className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-2 py-1.5">
                      <span className="text-[11px] font-black text-amber-700 w-4">{i + 1}</span>
                      <span className="flex-1 text-xs font-bold text-[#324354] truncate" title={f.path}>{f.etiqueta}</span>
                      <button onClick={() => subir(i)} disabled={i === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer" title="Subir"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setBorrador(b => b.filter(x => x.path !== f.path))} className="p-1 rounded hover:bg-rose-50 text-rose-600 cursor-pointer" title="Quitar"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pantalla actual (sirve para guardar una pestaña concreta) */}
            {pantallaActual && (
              <button onClick={() => alternar(pantallaActual)} disabled={!actualYaEsta && lleno}
                className="mt-2 w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[#324354]/40 text-[#324354] text-xs font-bold hover:bg-[#324354]/5 disabled:opacity-40 cursor-pointer">
                {actualYaEsta ? <Star className="w-4 h-4 fill-amber-400 text-amber-500" /> : <Plus className="w-4 h-4" />}
                <span className="truncate">{actualYaEsta ? 'Quitar' : 'Agregar'} esta pantalla: {pantallaActual.etiqueta}</span>
              </button>
            )}

            {/* Catálogo */}
            <div className="relative mt-3">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar módulo o submódulo…"
                className="w-full pl-7 pr-2 h-8 bg-white border border-amber-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-200" />
            </div>
            <div className="mt-2 flex-1 min-h-[160px] overflow-y-auto pr-1 space-y-2">
              {grupos.map(([grupo, ops]) => (
                <div key={grupo}>
                  <p className="text-[10px] font-black uppercase tracking-wide text-slate-500 mb-1">{grupo}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {ops.map(o => {
                      const si = elegido(o.path)
                      return (
                        <button key={o.path} onClick={() => alternar({ path: o.path, etiqueta: o.etiqueta })} disabled={!si && lleno}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${si ? 'bg-amber-50 border-amber-400 text-amber-900 font-bold' : 'bg-white border-slate-200 text-[#324354] hover:bg-slate-50'}`}>
                          <Star className={`w-3.5 h-3.5 shrink-0 ${si ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`} />
                          <span className="truncate">{o.etiqueta}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>

            {aviso && <p className="mt-2 text-xs font-bold text-rose-700">{aviso}</p>}
            <div className="mt-3 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 sm:px-5 py-3 bg-[#F6F3EE] border-t border-[#e2ded5] rounded-b-2xl flex justify-end gap-2">
              <button onClick={() => (favoritos.length ? setModo('ver') : onCerrar())} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer">Cancelar</button>
              <button onClick={guardarCambios} disabled={guardando} className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-60 cursor-pointer">
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
