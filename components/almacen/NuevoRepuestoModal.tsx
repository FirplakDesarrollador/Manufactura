'use client'

// Nuevo repuesto (02/12/2026): formulario con los mismos campos de la ficha. Guarda en mantenimiento_repuestos (la
// clave "Modified" es el consecutivo siguiente), sube la foto al almacenamiento "Repuestos" y deja el stock inicial
// como primer movimiento del histórico.

import React, { useEffect, useState } from 'react'
import { avisarMovimientoRepuesto } from '@/lib/mantenimiento/avisoRepuesto'
import { createPortal } from 'react-dom'
import { Camera, ImagePlus, Loader2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import LiveCameraModal from '@/components/mantenimiento/LiveCameraModal'

export type NuevoRepuestoDatos = Record<string, any>

const CAMPOS: { k: string; t: string; req?: boolean; num?: boolean; ancho?: boolean; ph?: string }[] = [
    { k: 'Descripcion', t: 'Descripción', req: true, ancho: true, ph: 'Ej.: Boquilla UMT-40402' },
    { k: 'Sku/Modelo', t: 'SKU / Modelo', ph: 'Ej.: UMT-40402' },
    { k: 'Marca', t: 'Marca' },
    { k: 'Maquina', t: 'Máquina (texto)', ph: 'Ej.: Multicolor' },
    { k: 'Subconjunto', t: 'Subconjunto' },
    { k: 'Taller', t: 'Planta', ph: 'MS, FV, MBL…' },
    { k: 'Tipo', t: 'Tipo', ph: 'Repuesto, Consumible…' },
    { k: 'Stock actual', t: 'Stock inicial', num: true, req: true },
    { k: 'Minimo', t: 'Mínimo', num: true },
    { k: 'Maximo', t: 'Máximo', num: true },
    { k: 'Ubicación', t: 'Ubicación', ph: 'Ej.: OF-A3.3' },
    { k: 'Almacén', t: 'Almacén', ph: 'Interno / Externo' },
    { k: 'Proveedor', t: 'Proveedor' },
    { k: 'Otros proveedores', t: 'Otros proveedores' },
    { k: 'Costo unitario', t: 'Costo unitario' },
    { k: 'Criticidad/para proceso?', t: 'Criticidad', ph: 'Alto / Medio / Bajo' },
    { k: 'Frecuencia de cambio', t: 'Frecuencia de cambio' },
    { k: 'Observacion', t: 'Observación', ancho: true },
]

function reducir(file: File): Promise<Blob> {
    return new Promise((res) => {
        const img = new Image()
        img.onload = () => {
            const k = Math.min(1, 1200 / Math.max(img.width, img.height))
            const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
            c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
            c.toBlob(b => res(b || file), 'image/jpeg', 0.85)
        }
        img.onerror = () => res(file)
        img.src = URL.createObjectURL(file)
    })
}

export default function NuevoRepuestoModal({ siguienteId, usuario, onClose, onCreado }: {
    siguienteId: number
    usuario: { nombre: string; email: string | null }
    onClose: () => void
    onCreado: (fila: NuevoRepuestoDatos) => void
}) {
    const [datos, setDatos] = useState<Record<string, string>>({ 'Stock actual': '0', Minimo: '1', Maximo: '' })
    const [foto, setFoto] = useState<File | null>(null)
    const [vista, setVista] = useState<string | null>(null)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const archivo = React.useRef<HTMLInputElement>(null)
    // Cámara en vivo (en computador el input con capture solo abría el explorador de archivos)
    const [camaraAbierta, setCamaraAbierta] = useState(false)

    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onClose() }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
    }, [guardando, onClose])

    const elegir = (f?: File) => { if (!f) return; setFoto(f); setVista(URL.createObjectURL(f)) }

    const guardar = async () => {
        setError(null)
        if (!datos.Descripcion?.trim()) { setError('Escriba la descripción del repuesto.'); return }
        const stock = Number(datos['Stock actual'] || 0)
        if (isNaN(stock) || stock < 0) { setError('El stock inicial debe ser un número mayor o igual a 0.'); return }
        setGuardando(true)
        const supabase = createClient()
        try {
            // Número del repuesto: el mayor entre la tabla y el histórico de movimientos (incluye repuestos eliminados) + 1,
            // consultado al guardar, para no reutilizar el número de un repuesto borrado ni chocar con otro usuario.
            const [{ data: ultRep }, { data: ultMov }] = await Promise.all([
                supabase.from('mantenimiento_repuestos').select('Modified').order('Modified', { ascending: false }).limit(1),
                supabase.from('mantenimiento_repuestos_movimientos').select('repuesto_id').order('repuesto_id', { ascending: false }).limit(1),
            ])
            const nuevoId = Math.max(siguienteId - 1, Number(ultRep?.[0]?.Modified) || 0, Number(ultMov?.[0]?.repuesto_id) || 0) + 1
            let imagen: string | null = null
            if (foto) {
                const nombre = `${nuevoId}_${Date.now()}.jpg`
                const { error: eImg } = await supabase.storage.from('Repuestos').upload(nombre, await reducir(foto), { contentType: 'image/jpeg', upsert: false })
                if (eImg) { setError(`No se pudo subir la foto (${eImg.message}). Ejecute mantenimiento_repuestos_fotos.sql en Supabase, o guarde sin foto quitándola.`); return }
                else imagen = nombre
            }
            // Fecha de creación y creador con el mismo formato que trae SharePoint ("M/D/AAAA h:mm AM")
            const ahora = new Date()
            const creado = `${ahora.getMonth() + 1}/${ahora.getDate()}/${ahora.getFullYear()} ${ahora.getHours() % 12 || 12}:${String(ahora.getMinutes()).padStart(2, '0')} ${ahora.getHours() < 12 ? 'AM' : 'PM'}`
            const fila: Record<string, any> = { Modified: nuevoId, 'Stock actual': String(stock), Imagen: imagen, Created: creado, 'Created By': usuario.nombre || usuario.email || null }
            CAMPOS.forEach(c => { if (c.k !== 'Stock actual') { const v = (datos[c.k] || '').trim(); if (v) fila[c.k] = v } })
            const { error: e } = await supabase.from('mantenimiento_repuestos').insert(fila)
            if (e) throw new Error(/row-level security|permission/i.test(e.message) ? 'No tiene permiso para crear repuestos: ejecute mantenimiento_repuestos_crear.sql en Supabase.' : e.message)
            // Stock inicial como primer movimiento del histórico
            if (stock > 0) {
                const movInicial = {
                    repuesto_id: nuevoId, descripcion: fila.Descripcion, maquina: fila.Maquina || null, sku: fila['Sku/Modelo'] || null,
                    stock_anterior: 0, stock_nuevo: stock, tipo: 'entrada', referencia: 'Stock inicial al crear el repuesto',
                    usuario_nombre: usuario.nombre, usuario_email: usuario.email,
                }
                await supabase.from('mantenimiento_repuestos_movimientos').insert(movInicial)
                avisarMovimientoRepuesto(movInicial)
            }
            onCreado(fila)
        } catch (e: any) {
            setError(e?.message || String(e))
        } finally { setGuardando(false) }
    }

    if (typeof document === 'undefined') return null
    return createPortal(
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onClose() }}>
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-[1800px] max-h-[96vh] flex flex-col overflow-hidden">
                <div className="px-5 sm:px-8 pt-5 pb-4 border-b border-[#e2ded5] flex items-start justify-between gap-3">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">Nuevo repuesto</span>
                        <h2 className="text-2xl font-black text-[#324354] mt-2">Registrar repuesto</h2>
                        <p className="text-xs text-slate-500">Las máquinas del catálogo se asignan después, desde la ficha del repuesto.</p>
                    </div>
                    <button onClick={onClose} disabled={guardando} className="p-2 rounded-full hover:bg-slate-100" title="Cerrar (Esc)"><X size={22} className="text-slate-500" /></button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-5">
                    <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
                        <div className="space-y-2">
                            <div className="aspect-square rounded-3xl bg-[#F6F3EE] border border-[#e2ded5] flex items-center justify-center overflow-hidden">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {vista ? <img src={vista} alt="Foto del repuesto" className="w-full h-full object-cover" /> : <span className="text-sm font-bold text-slate-400">Sin foto</span>}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <button type="button" onClick={() => archivo.current?.click()} className="h-9 rounded-lg bg-[#324354] text-white text-xs font-bold flex items-center justify-center gap-1.5"><ImagePlus size={14} /> Adjuntar</button>
                                <button type="button" onClick={() => setCamaraAbierta(true)} className="h-9 rounded-lg bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"><Camera size={14} /> Tomar foto</button>
                            </div>
                            <input ref={archivo} type="file" accept="image/*" className="hidden" onChange={e => { elegir(e.target.files?.[0]); e.target.value = '' }} />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 content-start">
                            {CAMPOS.map(c => (
                                <label key={c.k} className={`bg-[#F6F3EE] border border-[#e2ded5] rounded-2xl px-3 py-2 ${c.ancho ? 'sm:col-span-full' : ''}`}>
                                    <span className="text-[11px] font-bold uppercase text-slate-500">{c.t}{c.req && <span className="text-rose-600"> *</span>}</span>
                                    {c.k === 'Observacion'
                                        ? <textarea rows={2} value={datos[c.k] || ''} onChange={e => setDatos(p => ({ ...p, [c.k]: e.target.value }))} className="w-full mt-1 px-2 py-1.5 text-sm font-semibold text-[#324354] rounded-lg border border-[#e2ded5] bg-white outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                                        : <input type={c.num ? 'number' : 'text'} min={c.num ? 0 : undefined} value={datos[c.k] || ''} placeholder={c.ph}
                                            onChange={e => setDatos(p => ({ ...p, [c.k]: e.target.value }))}
                                            className="w-full mt-1 h-9 px-2 text-sm font-semibold text-[#324354] rounded-lg border border-[#e2ded5] bg-white outline-none focus:ring-2 focus:ring-[#7B8E90]" />}
                                </label>
                            ))}
                        </div>
                    </div>
                    {error && <p className="mt-4 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}
                </div>

                <div className="bg-[#F6F3EE] border-t border-[#e2ded5] px-5 sm:px-8 py-3 flex justify-end gap-2">
                    <button onClick={onClose} disabled={guardando} className="h-11 px-6 rounded-full bg-white border border-[#e2ded5] text-[#324354] font-bold">Cancelar</button>
                    <button onClick={guardar} disabled={guardando} className="h-11 px-6 rounded-full bg-[#324354] hover:bg-[#25323f] text-white font-bold flex items-center gap-2 disabled:opacity-60">
                        {guardando && <Loader2 size={16} className="animate-spin" />} Guardar repuesto
                    </button>
                </div>
            </div>
            <LiveCameraModal isOpen={camaraAbierta} onClose={() => setCamaraAbierta(false)}
                onCapture={async dataUrl => { const b = await (await fetch(dataUrl)).blob(); elegir(new File([b], 'foto.jpg', { type: b.type || 'image/jpeg' })); setCamaraAbierta(false) }} />
        </div>,
        document.body
    )
}
