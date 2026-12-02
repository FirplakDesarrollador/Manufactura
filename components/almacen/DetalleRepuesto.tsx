'use client'

// Ficha de un repuesto (02/12/2026), con el mismo estilo y tamaño de la ficha de Máquinas y Equipos: encabezado con
// chips (planta, máquina), imagen a la izquierda (clic para ampliar) y los datos en tarjetas. Se abre en un portal
// sobre toda la página (dentro de la pestaña quedaba atrapada por la animación del contenedor y no se veía).

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Package, Trash2, Pencil, Save, ImagePlus, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { TIPOS_MOVIMIENTO } from '@/components/almacen/ConfirmarMovimiento'

type Movimiento = { id: number; created_at: string; stock_anterior: number; stock_nuevo: number; cantidad: number; tipo: string; referencia: string | null; usuario_nombre: string | null }
const DIA = 86400000

const URL_IMG = (img: string) => `https://vuiuorjzonpyobpelyld.supabase.co/storage/v1/object/public/Repuestos/${encodeURIComponent(img)}`
const texto = (v: unknown) => (v == null || String(v).trim() === '' ? '' : String(v).trim())

type MaquinaCat = { id: number; codigo_equipo?: string; nombre_equipo: string; nombre_alterno?: string; planta?: string; estado?: string }
const normal = (v: unknown) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function DetalleRepuesto({ repuestoId, repuesto, stock, campo, onClose, onCambiarStock, maquinasAsignadas = [], catalogo = [], puedeAsignar = false, onAsignarMaquina, onQuitarMaquina, onEliminar, onGuardar }: {
    repuestoId: number
    maquinasAsignadas?: MaquinaCat[]
    catalogo?: MaquinaCat[]
    puedeAsignar?: boolean
    onAsignarMaquina?: (id: number) => void
    onQuitarMaquina?: (id: number) => void
    /** Eliminar el repuesto (con doble confirmación). Solo con el permiso "Repuestos (crear y asignar máquinas)" */
    onEliminar?: () => Promise<void> | void
    /** Guardar los cambios de la ficha (modo edición): recibe las columnas cambiadas y, si se cambió, la foto nueva */
    onGuardar?: (cambios: Record<string, string | null>, foto: File | null) => Promise<boolean>
    repuesto: Record<string, any>
    stock: string | number
    campo: (nombre: string) => unknown
    onClose: () => void
    /** Sumar o descontar desde la ficha: la tabla pide la misma confirmación y guarda el movimiento */
    onCambiarStock?: (nuevo: number) => void
}) {
    const [zoom, setZoom] = useState(false)
    // Eliminar: paso 1 pregunta, paso 2 pide escribir ELIMINAR
    // Modo edición (§3.1 del estándar): el mismo panel cambia a campos editables, borde ámbar
    const [editando, setEditando] = useState(false)
    const [borrador, setBorrador] = useState<Record<string, string>>({})
    const [fotoNueva, setFotoNueva] = useState<File | null>(null)
    const [guardandoEd, setGuardandoEd] = useState(false)
    const fotoRef = React.useRef<HTMLInputElement>(null)
    // Nombre real de cada columna (algunas traen espacios, saltos de línea o signos en el nombre)
    const claveReal = (n: string) => Object.keys(repuesto).find(k => k.replace(/\s+/g, ' ').trim().toLowerCase().startsWith(n.toLowerCase())) || n
    const CAMPOS_ED: { n: string; t: string; ancho?: boolean; num?: boolean }[] = [
        { n: 'Descripcion', t: 'Descripción', ancho: true }, { n: 'Sku/Modelo', t: 'SKU / Modelo' }, { n: 'Marca', t: 'Marca' },
        { n: 'Tipo', t: 'Tipo' }, { n: 'Minimo', t: 'Mínimo', num: true }, { n: 'Maximo', t: 'Máximo', num: true },
        { n: 'Criticidad', t: 'Criticidad' }, { n: 'Frecuencia de cambio', t: 'Frecuencia de cambio' }, { n: 'Ubicación', t: 'Ubicación' },
        { n: 'Almacén', t: 'Almacén' }, { n: 'Taller', t: 'Planta' }, { n: 'Maquina', t: 'Máquina (texto)' }, { n: 'Subconjunto', t: 'Subconjunto' },
        { n: 'Proveedor', t: 'Proveedor' }, { n: 'Otros proveedores', t: 'Otros proveedores' }, { n: 'Costo unitario', t: 'Costo unitario' },
        { n: 'Lead Time', t: 'Lead time (días)' }, { n: 'Observacion', t: 'Observación', ancho: true },
    ]
    const iniciarEdicion = () => {
        const b: Record<string, string> = {}
        CAMPOS_ED.forEach(c => { const v = repuesto[claveReal(c.n)]; b[c.n] = v == null ? '' : String(v) })
        setBorrador(b); setFotoNueva(null); setEditando(true)
    }
    const guardarEdicion = async () => {
        if (!onGuardar) return
        if (!borrador.Descripcion?.trim()) { alert('La descripción no puede quedar vacía.'); return }
        const cambios: Record<string, string | null> = {}
        CAMPOS_ED.forEach(c => {
            const antes = repuesto[claveReal(c.n)] == null ? '' : String(repuesto[claveReal(c.n)])
            const ahora = (borrador[c.n] || '').trim()
            if (ahora !== antes.trim()) cambios[claveReal(c.n)] = ahora === '' ? null : ahora
        })
        if (!Object.keys(cambios).length && !fotoNueva) { setEditando(false); return }
        setGuardandoEd(true)
        try { if (await onGuardar(cambios, fotoNueva)) setEditando(false) } finally { setGuardandoEd(false) }
    }
    const [borrarPaso, setBorrarPaso] = useState<0 | 1 | 2>(0)
    const [borrarTexto, setBorrarTexto] = useState('')
    const [borrando, setBorrando] = useState(false)
    // Buscar máquinas del catálogo para asignar
    const [qMaq, setQMaq] = useState('')
    const sugeridas = (() => {
        const t = normal(qMaq.trim())
        if (t.length < 2) return []
        const ya = new Set(maquinasAsignadas.map(m => Number(m.id)))
        return catalogo.filter(m => !ya.has(Number(m.id)) && !/baja|obsolet/i.test(String(m.estado || '')) && [m.codigo_equipo, m.nombre_equipo, m.nombre_alterno, m.planta].some(x => normal(x).includes(t))).slice(0, 8)
    })()
    // Histórico de movimientos y consumo real
    const [movs, setMovs] = useState<Movimiento[] | null>(null)
    const [errMovs, setErrMovs] = useState<string | null>(null)
    useEffect(() => {
        createClient().from('mantenimiento_repuestos_movimientos').select('id, created_at, stock_anterior, stock_nuevo, cantidad, tipo, referencia, usuario_nombre')
            .eq('repuesto_id', repuestoId).order('created_at', { ascending: false }).limit(500)
            .then(({ data, error }) => {
                if (error) { setErrMovs(/relation|schema cache/i.test(error.message) ? 'Falta crear el histórico: ejecute mantenimiento_repuestos_movimientos.sql en Supabase.' : error.message); setMovs([]); return }
                setMovs((data || []) as Movimiento[])
            })
    }, [repuestoId, stock])
    // Stock editable en la tarjeta: se escribe el nuevo valor y Enter (o salir de la casilla) pide la confirmación
    const [stockTxt, setStockTxt] = useState(String(Number(stock) || 0))
    useEffect(() => { setStockTxt(String(Number(stock) || 0)) }, [stock])
    const cambioPendiente = stockTxt.trim() !== '' && !isNaN(Number(stockTxt)) && Number(stockTxt) >= 0 && Number(stockTxt) !== (Number(stock) || 0)
    // Cerrar con un cambio sin guardar: se pregunta antes
    const cerrar = () => { if (cambioPendiente && !window.confirm('Hay un cambio de stock sin guardar. ¿Cerrar sin guardar?')) return; onClose() }
    const aplicarStock = () => {
        const nuevo = Number(stockTxt)
        if (stockTxt.trim() === '' || isNaN(nuevo) || nuevo < 0 || nuevo === (Number(stock) || 0)) { setStockTxt(String(Number(stock) || 0)); return }
        onCambiarStock?.(nuevo)
        setStockTxt(String(Number(stock) || 0))   // si se confirma, llega el nuevo stock y se actualiza
    }
    const consumo = (() => {
        const l = (movs || []).filter(m => m.tipo === 'consumo' && Number(m.cantidad) < 0)
        const ahora = Date.now()
        const suma = (dias: number) => l.filter(m => ahora - new Date(m.created_at).getTime() <= dias * DIA).reduce((t, m) => t - Number(m.cantidad), 0)
        const fechas = l.map(m => new Date(m.created_at).getTime()).sort((a, b) => a - b)
        const primero = fechas[0]
        const meses = primero ? Math.max(1, (ahora - primero) / (30 * DIA)) : 0
        const total = l.reduce((t, m) => t - Number(m.cantidad), 0)
        const entre = fechas.length > 1 ? Math.round((fechas[fechas.length - 1] - fechas[0]) / DIA / (fechas.length - 1)) : null
        return { d30: suma(30), d90: suma(90), d365: suma(365), mensual: meses ? Math.round((total / meses) * 10) / 10 : null, entre, ultimo: fechas.length ? new Date(fechas[fechas.length - 1]) : null, veces: l.length }
    })()
    const nombreTipo = (t: string) => TIPOS_MOVIMIENTO.find(x => x.id === t)?.t.split(' (')[0] || t
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('[data-confirmar-mov]')) return; if (zoom) setZoom(false); else cerrar() }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
    }, [zoom, onClose, stockTxt, stock]) // eslint-disable-line react-hooks/exhaustive-deps
    if (typeof document === 'undefined') return null

    const stockN = Number(stock) || 0, min = Number(repuesto.Minimo) || 0
    const estado = stockN < min ? { t: 'Bajo stock', c: 'bg-red-50 text-red-700 border-red-200' }
        : stockN === min && min > 0 ? { t: 'En mínimo', c: 'bg-amber-50 text-amber-700 border-amber-200' }
        : { t: 'Disponible', c: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    const criticidad = texto(campo('Criticidad'))
    const Tarjeta = ({ t, v, ancho }: { t: string; v: React.ReactNode; ancho?: boolean }) => (
        <div className={`bg-[#F6F3EE] border border-[#e2ded5] rounded-2xl px-4 py-3 ${ancho ? 'sm:col-span-2' : ''}`}>
            <p className="text-[11px] font-bold uppercase text-slate-500">{t}</p>
            <div className="text-base font-bold text-[#324354] break-words">{v || '—'}</div>
        </div>
    )

    return createPortal(
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget) cerrar() }}>
            <div className={`bg-white rounded-3xl shadow-2xl w-full max-w-6xl max-h-[96vh] flex flex-col overflow-hidden ${editando ? 'border-2 border-amber-500 ring-4 ring-amber-100' : ''}`}>
                {/* Encabezado */}
                <div className="px-5 sm:px-8 pt-5 pb-4 border-b border-[#e2ded5] flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                            {editando && <span className="px-2.5 py-1 rounded-md text-xs font-black uppercase text-amber-800 bg-amber-100 border border-amber-300">Modo edición</span>}
                            {texto(repuesto.Taller) && <span className="px-3 py-1 rounded-full bg-slate-100 font-black text-[#324354]">{repuesto.Taller}</span>}
                            {texto(repuesto.Maquina) && <span className="px-3 py-1 rounded-full bg-[#F6F3EE] border border-[#e2ded5] font-bold text-[#324354]">{repuesto.Maquina}</span>}
                            {texto(repuesto.Subconjunto) && <span className="text-slate-500">· {repuesto.Subconjunto}</span>}
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-[#324354] mt-2">{repuesto.Descripcion}</h2>
                        {texto(repuesto['Sku/Modelo']) && <p className="text-sm italic text-slate-500">SKU / Modelo: {repuesto['Sku/Modelo']}</p>}
                    </div>
                    <div className="flex items-start gap-3 shrink-0">
                        <button onClick={cerrar} className="p-2 rounded-full hover:bg-slate-100" title="Cerrar (Esc)"><X size={22} className="text-slate-500" /></button>
                    </div>
                </div>

                {/* Cuerpo */}
                <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-5 space-y-5">
                    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5">
                        <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-3xl p-4 flex flex-col items-center justify-center gap-3 min-h-[260px]">
                            {editando && fotoNueva ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={URL.createObjectURL(fotoNueva)} alt="Foto nueva" className="max-h-[260px] w-auto object-contain rounded-xl" />
                            ) : repuesto.Imagen ? (
                                <button type="button" onClick={() => setZoom(true)} className="relative group">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={URL_IMG(repuesto.Imagen)} alt={repuesto.Descripcion} className="max-h-[300px] w-auto object-contain rounded-xl" />
                                    <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-black/60 text-white text-xs font-bold">Clic para ampliar</span>
                                </button>
                            ) : (
                                <div className="flex flex-col items-center gap-2 text-slate-400"><Package size={48} /><span className="text-sm font-bold">Sin imagen</span></div>
                            )}
                            {editando && (<>
                                <button type="button" onClick={() => fotoRef.current?.click()} className="h-9 px-4 rounded-lg bg-[#324354] text-white text-xs font-bold flex items-center gap-1.5"><ImagePlus size={14} /> Cambiar foto</button>
                                <input ref={fotoRef} type="file" accept="image/*" className="hidden" onChange={e => { const fl = e.target.files?.[0]; if (fl) setFotoNueva(fl); e.target.value = '' }} />
                            </>)}
                        </div>
                        {editando ? (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 content-start">
                                {CAMPOS_ED.map(c => (
                                    <label key={c.n} className={`bg-[#F6F3EE] border border-[#e2ded5] rounded-2xl px-3 py-2 ${c.ancho ? 'sm:col-span-3' : ''}`}>
                                        <span className="text-[11px] font-bold uppercase text-slate-500">{c.t}{c.n === 'Descripcion' && <span className="text-rose-600"> *</span>}</span>
                                        {c.n === 'Observacion'
                                            ? <textarea rows={2} value={borrador[c.n] || ''} onChange={e => setBorrador(p => ({ ...p, [c.n]: e.target.value }))} className="w-full mt-1 px-2 py-1.5 text-sm font-semibold text-[#324354] rounded-lg bg-white border border-amber-300 outline-none focus:ring-2 focus:ring-amber-200" />
                                            : <input type={c.num ? 'number' : 'text'} min={c.num ? 0 : undefined} value={borrador[c.n] || ''} onChange={e => setBorrador(p => ({ ...p, [c.n]: e.target.value }))}
                                                className="w-full mt-1 h-9 px-2 text-sm font-semibold text-[#324354] rounded-lg bg-white border border-amber-300 outline-none focus:ring-2 focus:ring-amber-200" />}
                                    </label>
                                ))}
                                <p className="sm:col-span-3 text-[11px] text-slate-500">El stock se cambia fuera del modo edición (en la tarjeta “Stock actual”), para que quede en el histórico de movimientos.</p>
                            </div>
                        ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 content-start">
                            <Tarjeta t="Stock actual" v={<span className="flex items-center gap-2">{onCambiarStock ? <input type="number" min={0} value={stockTxt} onChange={e => setStockTxt(e.target.value)} onFocus={e => e.target.select()} onKeyDown={e => { if (e.key === 'Enter') aplicarStock() }} title="Escriba el nuevo stock y pulse Guardar cambios (o Enter)" className={`w-20 h-9 px-2 text-center text-lg font-black text-[#324354] rounded-xl border ${cambioPendiente ? 'border-amber-500 ring-2 ring-amber-200' : 'border-[#c9c3b6]'} bg-white outline-none focus:ring-2 focus:ring-[#7B8E90]`} /> : stockN}<span className={`text-[11px] font-black px-2 py-0.5 rounded-full border ${estado.c}`}>{estado.t}</span></span>} />
                            <Tarjeta t="Mínimo / Máximo" v={`${texto(repuesto.Minimo) || '—'} / ${texto(campo('Maximo')) || '—'}`} />
                            <Tarjeta t="Por pedir" v={(() => { const mx = Number(campo('Maximo')) || 0; const n = mx > 0 && stockN <= min ? Math.max(0, mx - stockN) : 0; return n > 0 ? <span className="text-rose-700">{n}</span> : '0' })()} />
                            <Tarjeta t="Criticidad" v={criticidad ? <span className={`text-sm font-black px-2.5 py-0.5 rounded-full border ${/alt/i.test(criticidad) ? 'bg-red-50 text-red-700 border-red-200' : /med/i.test(criticidad) ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>{criticidad}</span> : ''} />
                            <Tarjeta t="Marca" v={texto(repuesto.Marca)} />
                            <Tarjeta t="Tipo" v={texto(repuesto.Tipo)} />
                            <Tarjeta t="Frecuencia de cambio" v={texto(campo('Frecuencia de cambio'))} />
                            <Tarjeta t="Ubicación" v={texto(repuesto['Ubicación'])} />
                            <Tarjeta t="Almacén" v={texto(campo('Almacén'))} />
                            <Tarjeta t="Planta" v={texto(repuesto.Taller)} />
                            <Tarjeta t="Máquina" v={texto(repuesto.Maquina)} />
                            <Tarjeta t="Subconjunto" v={texto(repuesto.Subconjunto)} />
                        </div>
                        )}
                    </div>

                    {/* Máquinas del catálogo donde se usa el repuesto (como los planes PMP) */}
                    <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-3xl p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-black uppercase tracking-wide text-[#324354]">Máquinas asignadas ({maquinasAsignadas.length})</p>
                            {!puedeAsignar && <span className="text-[11px] font-semibold text-slate-500">Solo usuarios con el permiso “Repuestos (asignar máquinas)” pueden cambiarlas</span>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {maquinasAsignadas.length === 0 && <span className="text-sm text-slate-500">Sin máquinas asignadas{texto(repuesto.Maquina) ? ` · en la lista anterior decía “${repuesto.Maquina}”` : ''}.</span>}
                            {maquinasAsignadas.map(m => (
                                <span key={m.id} className="inline-flex items-center gap-2 bg-white border border-[#e2ded5] rounded-xl pl-3 pr-1.5 py-1.5">
                                    {m.codigo_equipo && <span className="text-xs font-black px-2 py-0.5 rounded-md bg-slate-100 text-[#324354]">{m.codigo_equipo}</span>}
                                    <span className="text-sm font-bold text-[#324354]">{m.nombre_equipo}</span>
                                    {m.nombre_alterno && <span className="text-xs text-slate-500">· {m.nombre_alterno}</span>}
                                    {m.planta && <span className="text-[10px] font-black px-1.5 rounded bg-[#324354]/10 text-[#324354]">{m.planta}</span>}
                                    {puedeAsignar && onQuitarMaquina && (
                                        <button type="button" onClick={() => { if (window.confirm(`¿Quitar la máquina ${m.codigo_equipo || ''} ${m.nombre_equipo} de este repuesto?`)) onQuitarMaquina(Number(m.id)) }}
                                            className="p-1 rounded-lg hover:bg-rose-50 text-rose-600" title="Quitar máquina"><X size={14} /></button>
                                    )}
                                </span>
                            ))}
                        </div>
                        {puedeAsignar && onAsignarMaquina && (
                            <div className="relative max-w-xl">
                                <input value={qMaq} onChange={e => setQMaq(e.target.value)} placeholder="Asignar máquina: busque por código, nombre, nombre alterno o planta…"
                                    className="w-full h-10 px-3 text-sm rounded-xl border border-[#e2ded5] bg-white outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                                {sugeridas.length > 0 && (
                                    <div className="absolute z-10 left-0 right-0 mt-1 bg-white border border-[#e2ded5] rounded-xl shadow-xl max-h-72 overflow-y-auto">
                                        {sugeridas.map(m => (
                                            <button key={m.id} type="button" onClick={() => { onAsignarMaquina(Number(m.id)); setQMaq('') }}
                                                className="w-full text-left px-3 py-2 hover:bg-[#F6F3EE] flex items-center gap-2 border-b border-slate-100 last:border-0">
                                                {m.codigo_equipo && <span className="text-xs font-black px-2 py-0.5 rounded-md bg-slate-100 text-[#324354]">{m.codigo_equipo}</span>}
                                                <span className="text-sm font-bold text-[#324354]">{m.nombre_equipo}</span>
                                                {m.nombre_alterno && <span className="text-xs text-slate-500 truncate">· {m.nombre_alterno}</span>}
                                                {m.planta && <span className="ml-auto text-[10px] font-black px-1.5 rounded bg-[#324354]/10 text-[#324354]">{m.planta}</span>}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {!editando && (<>
                    <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-3xl p-4 sm:p-5 space-y-3">
                        <p className="text-sm font-black uppercase tracking-wide text-[#324354]">Compra y proveedores</p>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            {[
                                { t: 'Proveedor', v: texto(repuesto.Proveedor) },
                                { t: 'Otros proveedores', v: texto(campo('Otros proveedores')) },
                                { t: 'Costo unitario', v: texto(campo('Costo unitario')) },
                                { t: 'Lead time (días)', v: texto(campo('Lead Time')) },
                            ].map(x => (
                                <div key={x.t} className="bg-white border border-[#e2ded5] rounded-2xl px-4 py-3">
                                    <p className="text-[11px] font-bold uppercase text-slate-500">{x.t}</p>
                                    <p className="text-base font-bold text-[#324354] break-words">{x.v || '—'}</p>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-3xl p-4 sm:p-5 space-y-2">
                        <p className="text-sm font-black uppercase tracking-wide text-[#324354]">Observaciones</p>
                        <div className="bg-white border border-[#e2ded5] rounded-2xl px-4 py-3 text-sm text-slate-700 min-h-[52px] whitespace-pre-wrap">{texto(campo('Observacion')) || 'Sin observaciones'}</div>
                    </div>
                    </>)}

                    {/* Consumo real e histórico de movimientos */}
                    <div className="bg-[#F6F3EE] border border-[#e2ded5] rounded-3xl p-4 sm:p-5 space-y-3">
                        <p className="text-sm font-black uppercase tracking-wide text-[#324354]">Consumo real y movimientos</p>
                        {errMovs && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{errMovs}</p>}
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            {[
                                { t: 'Consumo 30 días', v: consumo.d30 },
                                { t: 'Consumo 90 días', v: consumo.d90 },
                                { t: 'Consumo 12 meses', v: consumo.d365 },
                                { t: 'Promedio mensual', v: consumo.mensual ?? '—' },
                                { t: 'Cada cuánto se usa', v: consumo.entre != null ? `cada ${consumo.entre} día(s)` : '—' },
                                { t: 'Último consumo', v: consumo.ultimo ? consumo.ultimo.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '—' },
                            ].map(x => (
                                <div key={x.t} className="bg-white border border-[#e2ded5] rounded-2xl px-3 py-2">
                                    <p className="text-[10px] font-bold uppercase text-slate-500">{x.t}</p>
                                    <p className="text-lg font-black text-[#324354] leading-tight">{x.v}</p>
                                </div>
                            ))}
                        </div>
                        <div className="bg-white border border-[#e2ded5] rounded-2xl overflow-hidden">
                            {movs === null ? <p className="px-4 py-3 text-xs text-slate-400 font-bold">Cargando movimientos…</p>
                                : movs.length === 0 ? <p className="px-4 py-3 text-xs text-slate-400 font-bold">Aún no hay movimientos registrados de este repuesto.</p> : (
                                <div className="max-h-64 overflow-auto">
                                    <table className="w-full text-xs">
                                        <thead className="sticky top-0 bg-[#324354] text-white"><tr>
                                            {['Fecha', 'Tipo', 'Antes → después', 'Cantidad', 'Referencia', 'Usuario'].map(h => <th key={h} className="px-3 py-1.5 text-left font-black whitespace-nowrap">{h}</th>)}
                                        </tr></thead>
                                        <tbody>
                                            {movs.map(m => (
                                                <tr key={m.id} className="border-b border-slate-100">
                                                    <td className="px-3 py-1.5 whitespace-nowrap">{new Date(m.created_at).toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                                                    <td className="px-3 py-1.5 whitespace-nowrap font-bold text-[#324354]">{nombreTipo(m.tipo)}</td>
                                                    <td className="px-3 py-1.5 whitespace-nowrap">{Number(m.stock_anterior)} → {Number(m.stock_nuevo)}</td>
                                                    <td className={`px-3 py-1.5 whitespace-nowrap font-black ${Number(m.cantidad) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{Number(m.cantidad) > 0 ? `+${Number(m.cantidad)}` : Number(m.cantidad)}</td>
                                                    <td className="px-3 py-1.5">{m.referencia || '—'}</td>
                                                    <td className="px-3 py-1.5 whitespace-nowrap">{m.usuario_nombre || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Pie */}
                <div className="bg-[#F6F3EE] border-t border-[#e2ded5] px-5 sm:px-8 py-3 flex flex-wrap items-center justify-end gap-2">
                    {editando ? (<>
                        <span className="mr-auto text-xs font-bold text-amber-800">Editando la ficha del repuesto</span>
                        <button type="button" onClick={() => setEditando(false)} disabled={guardandoEd} className="h-11 px-6 rounded-full bg-slate-100 border border-slate-300 text-slate-700 font-bold hover:bg-slate-200">Cancelar</button>
                        <button type="button" onClick={guardarEdicion} disabled={guardandoEd} className="h-11 px-6 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold flex items-center gap-2 disabled:opacity-60">
                            {guardandoEd ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Guardar
                        </button>
                    </>) : (<>
                    {puedeAsignar && onEliminar && (
                        <div className="mr-auto flex flex-wrap items-center gap-2">
                            {borrarPaso === 0 && (
                                <button type="button" onClick={() => setBorrarPaso(1)}
                                    className="h-11 px-5 rounded-full bg-slate-100 border border-slate-300 text-slate-600 font-bold hover:bg-slate-200 flex items-center gap-2">
                                    <Trash2 size={16} /> Eliminar repuesto
                                </button>
                            )}
                            {borrarPaso === 1 && (
                                <div className="flex flex-wrap items-center gap-2 bg-rose-50 border border-rose-300 rounded-2xl px-3 py-2">
                                    <span className="text-sm font-bold text-rose-800">¿Eliminar “{repuesto.Descripcion}”?</span>
                                    <button type="button" onClick={() => setBorrarPaso(0)} className="h-9 px-4 rounded-full bg-white border border-[#e2ded5] text-slate-700 text-sm font-bold">No</button>
                                    <button type="button" onClick={() => { setBorrarPaso(2); setBorrarTexto('') }} className="h-9 px-4 rounded-full bg-rose-600 text-white text-sm font-bold">Sí, continuar</button>
                                </div>
                            )}
                            {borrarPaso === 2 && (
                                <div className="flex flex-wrap items-center gap-2 bg-rose-600 rounded-2xl px-3 py-2">
                                    <span className="text-sm font-bold text-white">Segunda confirmación: escriba <b>ELIMINAR</b></span>
                                    <input autoFocus value={borrarTexto} onChange={e => setBorrarTexto(e.target.value)}
                                        placeholder="Escriba aquí" style={{ backgroundColor: "#ffffff", color: "#be123c" }} className="h-10 w-44 px-3 rounded-xl text-base font-black text-rose-700 uppercase tracking-wider bg-white border-2 border-white shadow-inner placeholder:text-rose-300 placeholder:normal-case placeholder:font-semibold placeholder:tracking-normal outline-none focus:ring-4 focus:ring-white/60" />
                                    <button type="button" onClick={() => setBorrarPaso(0)} className="h-9 px-4 rounded-full bg-white/20 text-white text-sm font-bold">Cancelar</button>
                                    <button type="button" disabled={borrarTexto.trim().toUpperCase() !== 'ELIMINAR' || borrando}
                                        onClick={async () => { setBorrando(true); try { await onEliminar() } finally { setBorrando(false) } }}
                                        className="h-9 px-4 rounded-full bg-white text-rose-700 text-sm font-black disabled:opacity-50 flex items-center gap-1.5">
                                        <Trash2 size={14} /> {borrando ? 'Eliminando…' : 'Eliminar definitivamente'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                        {cambioPendiente && (<>
                            <span className="text-xs font-bold text-amber-800 mr-1">Stock {Number(stock) || 0} → {Number(stockTxt)} sin guardar</span>
                            <button onClick={() => setStockTxt(String(Number(stock) || 0))} className="h-11 px-5 rounded-full bg-white border border-[#e2ded5] text-slate-600 font-bold hover:bg-slate-50">Descartar</button>
                            <button onClick={aplicarStock} className="h-11 px-6 rounded-full bg-[#324354] hover:bg-[#25323f] text-white font-bold">Guardar cambios</button>
                        </>)}
                        {puedeAsignar && onGuardar && !cambioPendiente && borrarPaso === 0 && (
                            <button type="button" onClick={iniciarEdicion} className="h-11 px-6 rounded-full bg-amber-400 hover:bg-amber-500 text-[#3b2a00] font-bold flex items-center gap-2">
                                <Pencil size={16} /> Editar
                            </button>
                        )}
                        <button onClick={cerrar} className="h-11 px-6 rounded-full bg-white border border-[#e2ded5] text-[#324354] font-bold hover:bg-slate-50">Cerrar</button>
                    </div>
                    </>)}
                </div>
            </div>

            {zoom && repuesto.Imagen && (
                <div className="fixed inset-0 z-[10001] bg-black/85 flex items-center justify-center p-3" onMouseDown={() => setZoom(false)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={URL_IMG(repuesto.Imagen)} alt={repuesto.Descripcion} className="max-w-full max-h-full object-contain" />
                </div>
            )}
        </div>,
        document.body
    )
}
