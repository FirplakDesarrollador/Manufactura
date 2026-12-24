'use client'

// Recibo físico de traslados (Muebles / CEFI, 02/12/2026). Un traslado en SAP no garantiza que la materia prima llegó
// a la planta (hay traslados "virtuales" que nunca llegan). Quien recibe en planta valida cada traslado de entrada con
// la foto del documento firmado: llegó completo, llegó con diferencias (cantidad recibida por artículo) o no llegó.
// Se guarda en traslados_recepcion_fisica (ver traslados_recepcion_fisica.sql).

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import LiveCameraModal from '@/components/mantenimiento/LiveCameraModal'
import { ArrowRightLeft, Camera, CheckCircle2, ExternalLink, ImagePlus, Loader2, PackageX, TriangleAlert, X, ZoomIn } from 'lucide-react'
import InputNumero from '@/components/ui/InputNumero'

export type EstadoRecibo = 'recibido' | 'diferencias' | 'no_llego'
export type Diferencia = { item: string; descripcion: string; enviada: number; recibida: number; unidad: string; novedad?: string | null }
export type ReciboFisico = {
    doc_num: number; planta: string; estado: EstadoRecibo; recibido_por: string; recibido_email: string | null
    recibido_at: string; foto: string | null; comentario: string | null; diferencias: Diferencia[] | null
}
type LineaDoc = { item: string; descripcion: string; cantidad: number; unidad: string }

export const ETIQUETA_RECIBO: Record<EstadoRecibo, { texto: string; clase: string }> = {
    recibido: { texto: 'Recibido en planta', clase: 'bg-[#59a96a]/15 text-[#2f7a40] border-[#59a96a]/50' },
    diferencias: { texto: 'Recibido con diferencias', clase: 'bg-[#deb841]/20 text-[#7a5f0e] border-[#deb841]' },
    no_llego: { texto: 'No llegó a planta', clase: 'bg-[#d14747]/10 text-[#9b2c2c] border-[#d14747]/50' },
}

/** Recibos guardados de una lista de traslados */
export async function cargarRecibos(docNums: number[]): Promise<{ recibos: Map<number, ReciboFisico>; error: string | null }> {
    const recibos = new Map<number, ReciboFisico>()
    if (!docNums.length) return { recibos, error: null }
    const { data, error } = await supabase.from('traslados_recepcion_fisica').select('*').in('doc_num', docNums)
    if (error) return { recibos, error: /traslados_recepcion_fisica|relation|schema cache/i.test(error.message) ? 'Falta crear la tabla del recibo físico: ejecute traslados_recepcion_fisica.sql en Supabase.' : error.message }
    ;(data || []).forEach((r: any) => recibos.set(Number(r.doc_num), r as ReciboFisico))
    return { recibos, error: null }
}

const num = (n: number) => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 3 })

async function subirFoto(dataUrl: string, docNum: number): Promise<string> {
    const blob = await (await fetch(dataUrl)).blob()
    const ruta = `traslados-recibo/${docNum}_${Date.now()}.jpg`
    const { error } = await supabase.storage.from('fichas-media').upload(ruta, blob, { contentType: blob.type || 'image/jpeg', upsert: true })
    if (error) return dataUrl // sin almacenamiento: se conserva la imagen en la fila
    return supabase.storage.from('fichas-media').getPublicUrl(ruta).data.publicUrl
}

/** Reduce la foto (los documentos se leen bien a 1600 px) */
function reducir(file: File): Promise<string> {
    return new Promise((res, rej) => {
        const fr = new FileReader()
        fr.onerror = () => rej(new Error('No se pudo leer la foto'))
        fr.onload = () => {
            const img = new Image()
            img.onerror = () => res(String(fr.result))
            img.onload = () => {
                const k = Math.min(1, 1600 / Math.max(img.width, img.height))
                const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
                c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
                res(c.toDataURL('image/jpeg', 0.82))
            }
            img.src = String(fr.result)
        }
        fr.readAsDataURL(file)
    })
}

export default function RecepcionFisicaModal({ docNum, planta, desde, hacia, fecha, lineas, previo, onClose, onGuardado }: {
    docNum: number; planta: string; desde: string; hacia: string; fecha: string; lineas: LineaDoc[]
    previo?: ReciboFisico | null; onClose: () => void; onGuardado: (r: ReciboFisico) => void
}) {
    const [recibidas, setRecibidas] = useState<number[]>(() => lineas.map(l => {
        const p = previo?.diferencias?.find(d => d.item === l.item)
        return p ? p.recibida : previo?.estado === 'no_llego' ? 0 : l.cantidad
    }))
    // Novedad por artículo (obligatoria cuando no se recibe la cantidad completa)
    const [novedades, setNovedades] = useState<string[]>(() => lineas.map(l => previo?.diferencias?.find(d => d.item === l.item)?.novedad || ''))
    const [foto, setFoto] = useState<string | null>(previo?.foto || null)
    const [comentario, setComentario] = useState(previo?.comentario || '')
    const [camara, setCamara] = useState(false)
    const [zoom, setZoom] = useState(false)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [usuario, setUsuario] = useState<{ nombre: string; email: string | null }>({ nombre: '', email: null })
    const archivoRef = React.useRef<HTMLInputElement>(null)

    useEffect(() => {
        supabase.auth.getSession().then(async ({ data }) => {
            const email = data.session?.user?.email || null
            let nombre = email || ''
            if (email) {
                const { data: u } = await supabase.from('usuarios').select('nombre').ilike('correo', email).maybeSingle()
                if (u?.nombre) nombre = u.nombre
            }
            setUsuario({ nombre, email })
        })
    }, [])
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !camara && !zoom && !guardando) onClose() }
        window.addEventListener('keydown', k)
        return () => window.removeEventListener('keydown', k)
    }, [camara, zoom, guardando, onClose])

    const difs = lineas.map((l, i) => ({ item: l.item, descripcion: l.descripcion, enviada: l.cantidad, recibida: Number(recibidas[i]) || 0, unidad: l.unidad, novedad: (novedades[i] || '').trim() || null }))
    const conDif = difs.filter(d => Math.abs(d.recibida - d.enviada) > 1e-9)
    // Lo que no llegó (recibida < enviada): hay que montar una solicitud de traslado al almacén para la devolución en SAP
    const faltantes = difs.filter(d => d.recibida < d.enviada - 1e-9)
    const nada = difs.every(d => d.recibida <= 0)
    const estado: EstadoRecibo = nada ? 'no_llego' : conDif.length ? 'diferencias' : 'recibido'
    const faltaNovedad = conDif.filter(d => !d.novedad).length

    const guardar = async () => {
        setError(null)
        // La foto es opcional (adjuntarla toma tiempo en planta). Solo la novedad por artículo con diferencia es obligatoria.
        if (faltaNovedad) { setError('Escriba la novedad de cada artículo que no llegó completo (qué faltó o por qué no llegó).'); return }
        setGuardando(true)
        try {
            const url = foto && foto.startsWith('data:') ? await subirFoto(foto, docNum) : foto
            const fila: ReciboFisico = {
                doc_num: docNum, planta, estado, recibido_por: usuario.nombre || usuario.email || 'Usuario', recibido_email: usuario.email,
                recibido_at: new Date().toISOString(), foto: url, comentario: comentario.trim() || null, diferencias: conDif.length ? conDif : null,
            }
            const { error: e } = await supabase.from('traslados_recepcion_fisica').upsert(fila, { onConflict: 'doc_num' })
            if (e) throw new Error(/relation|schema cache/i.test(e.message) ? 'Falta crear la tabla: ejecute traslados_recepcion_fisica.sql en Supabase.' : e.message)
            onGuardado(fila)
        } catch (e: any) {
            setError(e?.message || String(e))
        } finally { setGuardando(false) }
    }

    // Prellenar una Solicitud de traslado en SAP para la devolución de lo que no llegó (no la crea: queda lista para revisar y crear).
    // Devolución: sale de la bodega de la planta (hacia) y regresa al almacén de origen (desde).
    const generarTraslado = () => {
        const algoLlego = difs.some(d => d.recibida > 0)
        const parcial = algoLlego && faltantes.length > 0 // se recibió una materia y otra no (o parcial)
        const fechaTxt = fecha.split('-').reverse().join('/')
        const quien = usuario.nombre || usuario.email || 'Usuario'
        const comentarioDev = `Devolución traslado ${docNum} (${fechaTxt}). Material no recibido físicamente${parcial ? ' (entrega parcial)' : ''}. Solicita: ${quien}.${comentario.trim() ? ' ' + comentario.trim() : ''}`.slice(0, 180)
        const prefill = {
            desde: hacia, hacia: desde, comentario: comentarioDev,
            lineas: faltantes.map(d => ({ codigo: d.item, descripcion: d.descripcion, unidad: d.unidad, cantidad: Number((d.enviada - d.recibida).toFixed(3)) })),
        }
        try { sessionStorage.setItem('solicitudTrasladoPrefill', JSON.stringify(prefill)) } catch { /* sin storage: se abre vacía */ }
        window.location.assign('/consulta-sap?solicitud=1')
    }

    return (
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onClose() }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-3xl max-h-[94vh] overflow-y-auto">
                <div className="p-4 sm:p-5 flex items-start justify-between gap-3 border-b border-[#e2ded5]">
                    <div className="min-w-0">
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">Recibo físico en planta</span>
                        <h3 className="text-xl font-black text-[#324354] mt-1.5">Traslado {docNum}</h3>
                        <p className="text-xs font-semibold text-slate-500">{desde} → {hacia} · {fecha} · {lineas.length} artículo(s)</p>
                    </div>
                    <button onClick={onClose} disabled={guardando} className="p-1.5 rounded-lg hover:bg-slate-100" title="Cerrar"><X size={22} className="text-slate-500" /></button>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {previo && (
                        <p className="text-[11px] font-bold text-slate-500">
                            Última validación: <span className="text-[#324354]">{ETIQUETA_RECIBO[previo.estado].texto}</span> por {previo.recibido_por} el {new Date(previo.recibido_at).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Al guardar se reemplaza.
                        </p>
                    )}

                    {/* Cantidades */}
                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                            <p className="text-xs font-black text-[#324354] uppercase">Cantidad recibida por artículo</p>
                            <div className="flex gap-1.5">
                                <button type="button" onClick={() => setRecibidas(lineas.map(l => l.cantidad))} className="h-7 px-2.5 rounded-lg border border-[#59a96a]/50 bg-[#59a96a]/10 text-[#2f7a40] text-[11px] font-bold flex items-center gap-1"><CheckCircle2 size={13} /> Todo completo</button>
                                <button type="button" onClick={() => setRecibidas(lineas.map(() => 0))} className="h-7 px-2.5 rounded-lg border border-[#d14747]/50 bg-[#d14747]/10 text-[#9b2c2c] text-[11px] font-bold flex items-center gap-1"><PackageX size={13} /> No se recibió</button>
                            </div>
                        </div>
                        <div className="rounded-xl border border-[#e2ded5] overflow-x-auto">
                            <table className="w-full text-xs min-w-[720px]">
                                <thead className="bg-[#F6F3EE] text-[#324354]"><tr className="text-[10px] uppercase">
                                    <th className="px-2 py-1.5 text-left">Artículo</th><th className="px-2 py-1.5 text-right">Enviado (SAP)</th><th className="px-2 py-1.5 text-right w-[130px]">Recibido</th><th className="px-2 py-1.5 text-left w-[240px]">Novedad</th>
                                </tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {lineas.map((l, i) => {
                                        const dif = Math.abs((Number(recibidas[i]) || 0) - l.cantidad) > 1e-9
                                        const sinNovedad = dif && !(novedades[i] || '').trim()
                                        return (
                                            <tr key={`${l.item}-${i}`} className={dif ? 'bg-[#deb841]/10' : ''}>
                                                <td className="px-2 py-1.5"><span className="font-mono font-bold text-[#324354]">{l.item}</span><span className="block text-[11px] text-slate-600">{l.descripcion}</span></td>
                                                <td className="px-2 py-1.5 text-right font-mono font-bold">{num(l.cantidad)} <span className="text-[9px] text-slate-400">{l.unidad}</span></td>
                                                <td className="px-2 py-1.5 text-right">
                                                    <InputNumero type="number" min={0} step="any" value={recibidas[i]} onChange={e => setRecibidas(p => p.map((v, j) => (j === i ? Number(e.target.value) : v)))}
                                                        className={`w-24 h-7 px-2 text-right font-mono font-bold rounded-lg border outline-none focus:ring-2 focus:ring-[#7B8E90] ${dif ? 'border-[#deb841] bg-white' : 'border-slate-200 bg-slate-50'}`} />
                                                </td>
                                                <td className="px-2 py-1.5">
                                                    <input type="text" value={novedades[i] || ''} onChange={e => setNovedades(p => p.map((v, j) => (j === i ? e.target.value : v)))}
                                                        placeholder={dif ? 'Novedad (obligatoria)' : 'Opcional'} title={dif ? 'Escriba qué faltó o por qué no llegó completo' : 'Novedad del artículo (opcional)'}
                                                        className={`w-full h-7 px-2 text-[11px] font-semibold rounded-lg border outline-none focus:ring-2 focus:ring-[#7B8E90] ${sinNovedad ? 'border-[#d14747] bg-[#d14747]/5' : dif ? 'border-[#deb841] bg-white' : 'border-slate-200 bg-slate-50'}`} />
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Devolución: lo que no llegó debe volver al almacén con una solicitud de traslado (ajuste en SAP) */}
                    {faltantes.length > 0 && (
                        <div className="rounded-xl bg-[#d14747]/8 border border-[#d14747]/40 px-3 py-2.5">
                            <div className="flex items-start justify-between gap-3">
                                <p className="text-xs font-black text-[#9b2c2c] flex items-center gap-1.5">
                                    <TriangleAlert size={15} /> Monte una solicitud de traslado al almacén para la devolución de esta materia prima que no llegó a la planta (para corregir el inventario en SAP).
                                </p>
                                <button type="button" onClick={generarTraslado} title="Abre la Solicitud de traslado en SAP ya prellenada con estos artículos, bodegas y comentario (no la crea; usted la revisa y la crea)"
                                    className="shrink-0 h-8 px-3 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap">
                                    <ArrowRightLeft size={14} /> Generar traslado <ExternalLink size={12} />
                                </button>
                            </div>
                            <ul className="mt-1.5 space-y-0.5">
                                {faltantes.map(d => (
                                    <li key={d.item} className="text-[11px] font-semibold text-[#324354]">
                                        <span className="font-mono font-bold">{d.item}</span> · {d.descripcion} — devolver <span className="font-black text-[#9b2c2c]">{num(d.enviada - d.recibida)} {d.unidad}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Foto del documento firmado */}
                    <div>
                        <p className="text-xs font-black text-[#324354] uppercase mb-1.5">Foto del documento físico firmado <span className="normal-case font-semibold text-slate-400">(opcional)</span></p>
                        <div className="flex flex-wrap items-start gap-3">
                            {foto ? (
                                <div className="relative w-40 h-28 rounded-lg overflow-hidden border border-[#e2ded5] bg-[#eceeed]">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={foto} alt="Documento del traslado" className="w-full h-full object-contain" />
                                    <button type="button" onClick={() => setZoom(true)} className="absolute bottom-1 left-1 p-1 rounded bg-[#254153] text-white" title="Ampliar"><ZoomIn size={14} /></button>
                                    <button type="button" onClick={() => setFoto(null)} className="absolute top-1 right-1 p-1 rounded bg-white/90 text-[#d14747]" title="Quitar foto"><X size={14} /></button>
                                </div>
                            ) : (
                                <div className="w-40 h-28 rounded-lg border-2 border-dashed border-[#e2ded5] flex items-center justify-center text-[11px] text-slate-400 font-bold text-center px-2">Sin foto</div>
                            )}
                            <div className="flex flex-col gap-2">
                                <button type="button" onClick={() => archivoRef.current?.click()} className="h-9 px-3 rounded-lg bg-[#324354] text-white text-xs font-bold flex items-center gap-1.5"><ImagePlus size={15} /> Adjuntar</button>
                                <button type="button" onClick={() => setCamara(true)} className="h-9 px-3 rounded-lg bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5"><Camera size={15} /> Tomar foto</button>
                                <input ref={archivoRef} type="file" accept="image/*" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFoto(await reducir(f)) }} />
                            </div>
                        </div>
                    </div>

                    {/* Comentario y quién recibe */}
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-3">
                        <div>
                            <p className="text-xs font-black text-[#324354] uppercase mb-1.5">Observaciones generales <span className="normal-case font-semibold text-slate-400">(opcional)</span></p>
                            <textarea value={comentario} onChange={e => setComentario(e.target.value)} rows={2}
                                placeholder={estado === 'no_llego' ? 'A quién se avisó, quién confirmó…' : 'Nota general del recibo (la novedad de cada artículo va en la tabla)'}
                                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                        </div>
                        <div>
                            <p className="text-xs font-black text-[#324354] uppercase mb-1.5">Recibe</p>
                            <p className="h-[54px] px-3 rounded-lg border border-[#e2ded5] bg-[#F6F3EE] text-xs font-bold text-[#324354] flex items-center">{usuario.nombre || 'Cargando…'}</p>
                        </div>
                    </div>

                    {error && <div className="rounded-lg bg-[#d14747]/10 border border-[#d14747]/40 text-[#9b2c2c] text-xs font-bold px-3 py-2 flex items-center gap-2"><TriangleAlert size={15} /> {error}</div>}
                </div>

                <div className="bg-[#F6F3EE] border-t border-[#e2ded5] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-[11px] font-black uppercase px-2.5 py-1 rounded-md border ${ETIQUETA_RECIBO[estado].clase}`}>
                        {ETIQUETA_RECIBO[estado].texto}{estado === 'diferencias' ? ` · ${conDif.length} artículo(s)` : ''}
                    </span>
                    <div className="flex gap-2">
                        <button onClick={onClose} disabled={guardando} className="h-9 px-4 rounded-lg bg-white border border-[#e2ded5] text-[#324354] text-xs font-bold">Cancelar</button>
                        <button onClick={guardar} disabled={guardando || !usuario.nombre} className="h-9 px-4 rounded-lg bg-[#324354] hover:bg-[#25323f] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60">
                            {guardando ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Validar recibo
                        </button>
                    </div>
                </div>
            </div>

            <LiveCameraModal isOpen={camara} onClose={() => setCamara(false)} onCapture={d => { setFoto(d); setCamara(false) }} />
            {zoom && foto && (
                <div className="fixed inset-0 z-[200] bg-black/85 flex items-center justify-center p-3" onMouseDown={() => setZoom(false)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={foto} alt="Documento del traslado" className="max-w-full max-h-full object-contain" />
                </div>
            )}
        </div>
    )
}
