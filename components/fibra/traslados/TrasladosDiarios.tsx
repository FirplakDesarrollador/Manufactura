'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, ChevronDown, ChevronUp, ClipboardCheck, Clock, Loader2, RefreshCw, Search } from 'lucide-react'
import RecepcionFisicaModal, { cargarRecibos, ETIQUETA_RECIBO, type ReciboFisico } from './RecepcionFisica'

// Traslados diarios (Muebles / CEFI, 30/11/2026): los traslados de SAP que entran o salen de la bodega de la planta,
// organizados por fecha. En estas plantas la materia prima se traslada mezclada (el comentario casi nunca trae la OF),
// así que cada artículo muestra las OF abiertas que lo piden según "Traslados vs orden", para relacionarlos.

type Linea = { item: string; descripcion: string; cantidad: number; unidad: string; desde: string; hacia: string }
type Doc = { docNum: number; fecha: string; desde: string; hacia: string; estado: string; comentario: string; solicitudBase: number | null; sentido: 'entrada' | 'salida'; lineas: Linea[] }
type RevisionOf = { orden_fabricacion: string; detalle: { item: string; requerido: number; trasladado: number; pendiente: number }[] }

const num = (n: number) => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 3 })
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })

export default function TrasladosDiarios({ planta, revisiones, selectorPlanta }: { planta: 'ms' | 'fv' | 'rtm' | 'mbl' | 'cefi'; revisiones: RevisionOf[]; selectorPlanta?: React.ReactNode }) {
    const hoy = isoLocal(new Date())
    const [desde, setDesde] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 6); return isoLocal(d) })
    const [hasta, setHasta] = useState(hoy)
    const [docs, setDocs] = useState<Doc[] | null>(null)
    const [bodega, setBodega] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [cargando, setCargando] = useState(false)
    const [sentido, setSentido] = useState<'entrada' | 'salida' | ''>('entrada')
    const [modo, setModo] = useState<'documento' | 'articulo'>('documento')
    const [q, setQ] = useState('')
    const [abiertos, setAbiertos] = useState<Set<number>>(new Set())
    // Recibo físico en planta de cada traslado de entrada (foto del documento firmado)
    const [recibos, setRecibos] = useState<Map<number, ReciboFisico>>(new Map())
    const [errRecibos, setErrRecibos] = useState<string | null>(null)
    const [validando, setValidando] = useState<Doc | null>(null)
    const [soloPendientes, setSoloPendientes] = useState(false)

    // Guard + cancelación: al cambiar de planta/fecha se cancela la consulta anterior (que seguía ocupando SAP y lo bloqueaba)
    const peticionRef = useRef(0)
    const abortRef = useRef<AbortController | null>(null)
    const consultar = useCallback(async () => {
        abortRef.current?.abort() // corta la consulta anterior en curso (cliente y, con la señal, también en el servidor)
        const ctrl = new AbortController()
        abortRef.current = ctrl
        const id = ++peticionRef.current
        setCargando(true); setError(null)
        try {
            const r = await fetch(`/api/sap/traslados-diarios?planta=${planta}&desde=${desde}&hasta=${hasta}`, { cache: 'no-store', signal: ctrl.signal })
            const d = await r.json().catch(() => ({}))
            if (id !== peticionRef.current) return // llegó una respuesta de una planta/fecha anterior: se ignora
            if (!r.ok) throw new Error(d.error || `Error ${r.status}`)
            setDocs(d.documentos || []); setBodega(d.bodega || '')
            const ent = ((d.documentos || []) as Doc[]).filter(x => x.sentido === 'entrada').map(x => x.docNum)
            const rr = await cargarRecibos(ent)
            if (id !== peticionRef.current) return
            setRecibos(rr.recibos); setErrRecibos(rr.error)
        } catch (e) {
            if (ctrl.signal.aborted || id !== peticionRef.current) return // cancelada por una consulta nueva: no es error
            setError(e instanceof Error ? e.message : 'No se pudieron consultar los traslados'); setDocs([])
        } finally { if (id === peticionRef.current) setCargando(false) }
    }, [planta, desde, hasta])
    // Al cambiar de planta se limpia la lista para no mostrar los traslados de la planta anterior mientras carga la nueva
    useEffect(() => { setDocs(null); setBodega(''); setRecibos(new Map()); consultar() }, [planta]) // eslint-disable-line react-hooks/exhaustive-deps

    // OF abiertas que piden cada artículo (de la revisión Traslados vs orden), con lo que les falta trasladar
    const ofsPorArticulo = useMemo(() => {
        const m = new Map<string, { of: string; requerido: number; pendiente: number }[]>()
        for (const r of revisiones) for (const f of r.detalle || []) {
            if (!(Number(f.requerido) > 0)) continue
            const l = m.get(f.item) || []
            l.push({ of: r.orden_fabricacion, requerido: Number(f.requerido) || 0, pendiente: Number(f.pendiente) || 0 })
            m.set(f.item, l)
        }
        for (const l of m.values()) l.sort((a, b) => b.pendiente - a.pendiente || a.of.localeCompare(b.of))
        return m
    }, [revisiones])
    const ofsAbiertas = useMemo(() => new Set(revisiones.map(r => r.orden_fabricacion)), [revisiones])

    const visibles = useMemo(() => {
        const t = q.trim().toLowerCase()
        return (docs || []).filter(d => !sentido || d.sentido === sentido)
            .filter(d => !soloPendientes || (d.sentido === 'entrada' && !recibos.has(d.docNum)))
            .filter(d => !t
            || String(d.docNum).includes(t) || d.comentario.toLowerCase().includes(t) || String(d.solicitudBase || '').includes(t)
            || d.lineas.some(l => l.item.toLowerCase().includes(t) || l.descripcion.toLowerCase().includes(t)))
    }, [docs, sentido, q, soloPendientes, recibos])
    const pendientesRecibo = useMemo(() => (docs || []).filter(d => d.sentido === 'entrada' && !recibos.has(d.docNum)).length, [docs, recibos])
    const diasDesde = (iso: string) => Math.max(0, Math.round((new Date(`${hoy}T12:00:00`).getTime() - new Date(`${iso}T12:00:00`).getTime()) / 86400000))
    const porDia = useMemo(() => {
        const m = new Map<string, Doc[]>()
        for (const d of visibles) { const l = m.get(d.fecha) || []; l.push(d); m.set(d.fecha, l) }
        return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
    }, [visibles])

    const alternar = (n: number) => setAbiertos(p => { const s = new Set(p); if (s.has(n)) s.delete(n); else s.add(n); return s })

    const celdaOfs = (item: string) => {
        const l = ofsPorArticulo.get(item) || []
        if (!l.length) return <span className="text-slate-400 italic">Ninguna OF abierta lo pide</span>
        const conPend = l.filter(x => x.pendiente > 0)
        const muestra = (conPend.length ? conPend : l).slice(0, 4)
        return (
            <span title={l.map(x => `OF ${x.of}: requiere ${num(x.requerido)}, pendiente ${num(x.pendiente)}`).join('\n')}>
                {muestra.map(x => (
                    <span key={x.of} className={`inline-block mr-1 mb-0.5 px-1.5 py-px rounded border text-[10px] font-bold ${x.pendiente > 0 ? 'bg-[#d14747]/5 border-[#d14747]/30 text-[#9b2c2c]' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                        {x.of}{x.pendiente > 0 ? ` · faltan ${num(x.pendiente)}` : ''}
                    </span>
                ))}
                {l.length > muestra.length && <span className="text-[10px] font-bold text-[#7B8E90]">+{l.length - muestra.length} OF</span>}
            </span>
        )
    }

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            {/* Controles */}
            <div className="px-2 sm:px-4 py-2 bg-white border-b border-slate-200 shadow-sm">
                <div className="max-w-7xl mx-auto flex flex-wrap items-end gap-2 sm:gap-3">
                    {selectorPlanta && (
                        <div>
                            <label className="text-[10px] font-black text-[#324354] uppercase mb-1 block">Planta</label>
                            {selectorPlanta}
                        </div>
                    )}
                    <div className="basis-full md:basis-0 flex-1 min-w-0 md:min-w-[260px]">
                        <label className="text-[10px] font-black text-[#324354] uppercase mb-1 block">Búsqueda</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nº traslado / solicitud / artículo / comentario"
                                className="w-full h-8 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-xs outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                        </div>
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-[#324354] uppercase mb-1 block">Desde</label>
                        <input type="date" value={desde} max={hasta} onChange={e => setDesde(e.target.value)} className="h-8 px-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-xs outline-none" />
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-[#324354] uppercase mb-1 block">Hasta</label>
                        <input type="date" value={hasta} min={desde} max={hoy} onChange={e => setHasta(e.target.value)} className="h-8 px-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-xs outline-none" />
                    </div>
                    <div className="flex h-8 rounded-lg border border-[#e2ded5] overflow-hidden text-[11px] font-bold">
                        {([['entrada', 'Entradas'], ['salida', 'Salidas'], ['', 'Todos']] as const).map(([id, l]) => (
                            <button key={l} onClick={() => setSentido(id)} className={`px-2.5 ${sentido === id ? 'bg-[#324354] text-white' : 'bg-white text-[#324354] hover:bg-[#F6F3EE]'}`}>{l}</button>
                        ))}
                    </div>
                    <div className="flex h-8 rounded-lg border border-[#e2ded5] overflow-hidden text-[11px] font-bold">
                        {([['documento', 'Por traslado'], ['articulo', 'Por artículo']] as const).map(([id, l]) => (
                            <button key={id} onClick={() => setModo(id)} className={`px-2.5 ${modo === id ? 'bg-[#324354] text-white' : 'bg-white text-[#324354] hover:bg-[#F6F3EE]'}`}>{l}</button>
                        ))}
                    </div>
                    <button onClick={() => setSoloPendientes(v => !v)} title="Traslados de entrada sin recibo físico validado"
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 ${soloPendientes ? 'bg-[#deb841] border-[#deb841] text-[#4a3a08]' : 'bg-white border-[#e2ded5] text-[#324354] hover:bg-[#F6F3EE]'}`}>
                        <Clock size={14} /> Pendientes de recibo{docs ? ` (${pendientesRecibo})` : ''}
                    </button>
                    <button onClick={consultar} disabled={cargando}
                        className="flex items-center gap-1.5 px-3 bg-[#324354] text-white rounded-lg hover:bg-[#254153] shadow-sm disabled:opacity-50 text-[11px] font-bold uppercase tracking-wider h-8"
                        title="Actualiza los traslados leyéndolos de nuevo desde SAP">
                        <RefreshCw size={15} className={cargando ? 'animate-spin' : ''} /> <span className="hidden sm:inline">{cargando ? 'Actualizando…' : 'Actualizar SAP'}</span>
                    </button>
                    {/* Bodega de la planta que se está consultando (ej. CEFI → MP-12) */}
                    {bodega && (
                        <span className="h-8 px-3 flex items-center gap-1.5 rounded-lg bg-[#324354] text-white text-[11px] font-black uppercase tracking-wider"
                            title="Bodega de la planta que se está consultando en SAP">
                            <ArrowRightLeft size={14} /> Bodega {bodega}
                        </span>
                    )}
                </div>
            </div>

            {/* Lista por día */}
            <div className="flex-1 overflow-y-auto p-2 sm:p-4">
                <div className="max-w-7xl mx-auto space-y-2">
                    {errRecibos && <div className="px-3 py-2 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold rounded-lg">{errRecibos}</div>}
                    {error ? (
                        <div className="px-4 py-6 bg-red-50 border border-red-400 text-red-800 text-sm font-bold rounded-xl flex items-center gap-2" role="alert">
                            <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" /> {error}
                        </div>
                    ) : !docs || (cargando && !docs.length) ? (
                        <div className="py-16 flex items-center justify-center gap-2 text-slate-500 font-bold text-sm"><Loader2 className="w-5 h-5 animate-spin" /> Consultando traslados en SAP…</div>
                    ) : porDia.length === 0 ? (
                        <div className="p-10 text-center text-slate-400 font-bold italic bg-white rounded-xl border border-[#e2ded5]">
                            No hay traslados {sentido === 'entrada' ? `hacia ${bodega}` : sentido === 'salida' ? `desde ${bodega}` : `de ${bodega}`} en esas fechas{q ? ' que coincidan con la búsqueda' : ''}
                        </div>
                    ) : porDia.map(([dia, lista], i) => {
                        const articulos = new Map<string, { item: string; descripcion: string; unidad: string; cantidad: number; docs: number[] }>()
                        for (const d of lista) for (const l of d.lineas) {
                            const signo = d.sentido === 'salida' ? -1 : 1
                            const a = articulos.get(l.item) || { item: l.item, descripcion: l.descripcion, unidad: l.unidad, cantidad: 0, docs: [] }
                            a.cantidad += signo * l.cantidad; if (!a.docs.includes(d.docNum)) a.docs.push(d.docNum)
                            articulos.set(l.item, a)
                        }
                        return (
                            <React.Fragment key={dia}>
                                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#324354] text-white shadow-sm ${i === 0 ? '' : 'mt-5'}`}>
                                    <span className="text-xs font-black uppercase tracking-wide">{dia === hoy ? 'Hoy · ' : ''}{fechaLarga(dia)}</span>
                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/15">{lista.length} traslado(s)</span>
                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/15">{articulos.size} artículo(s)</span>
                                    {(() => { const p = lista.filter(d => d.sentido === 'entrada' && !recibos.has(d.docNum)).length; return p > 0 ? <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#deb841] text-[#4a3a08]">{p} sin recibo físico</span> : null })()}
                                </div>
                                {modo === 'articulo' ? (
                                    <div className="bg-white rounded-xl border border-[#e2ded5] shadow-sm overflow-x-auto">
                                        <table className="w-full text-xs min-w-[720px]">
                                            <thead className="bg-[#F6F3EE] text-[#324354]">
                                                <tr className="text-[10px] uppercase tracking-wider">
                                                    <th className="px-2 py-1.5 text-left w-[17%]">Nº artículo</th>
                                                    <th className="px-2 py-1.5 text-left">Descripción</th>
                                                    <th className="px-2 py-1.5 text-right w-[10%]">Cantidad</th>
                                                    <th className="px-2 py-1.5 text-left w-[12%]">Traslados</th>
                                                    <th className="px-2 py-1.5 text-left w-[30%]">OF abiertas que lo piden</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {[...articulos.values()].sort((a, b) => a.descripcion.localeCompare(b.descripcion)).map(a => (
                                                    <tr key={a.item} className="align-top hover:bg-[#F6F3EE]/60">
                                                        <td className="px-2 py-1.5 font-mono font-bold text-[#324354] select-text">{a.item}</td>
                                                        <td className="px-2 py-1.5 font-semibold text-slate-800 select-text">{a.descripcion}</td>
                                                        <td className={`px-2 py-1.5 text-right font-mono font-black ${a.cantidad < 0 ? 'text-[#d14747]' : 'text-[#324354]'}`}>{num(a.cantidad)} <span className="text-[9px] text-slate-400">{a.unidad}</span></td>
                                                        <td className="px-2 py-1.5 text-[10px] font-semibold text-slate-500">{a.docs.join(', ')}</td>
                                                        <td className="px-2 py-1.5">{celdaOfs(a.item)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : lista.map(d => {
                                    const abierto = abiertos.has(d.docNum)
                                    const ofsComentario = (d.comentario.match(/(?<!\d)\d{7,8}(?!\d)/g) || []).filter(o => ofsAbiertas.has(o))
                                    return (
                                        <section key={d.docNum} className="bg-white rounded-xl border border-[#e2ded5] shadow-sm">
                                            <div role="button" tabIndex={0} onClick={() => alternar(d.docNum)} onKeyDown={e => { if (e.key === 'Enter') alternar(d.docNum) }} className="w-full text-left flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 cursor-pointer">
                                                <span className={`flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md border whitespace-nowrap ${d.sentido === 'entrada' ? 'bg-[#59a96a]/10 text-[#2f7a40] border-[#59a96a]/40' : 'bg-[#deb841]/20 text-[#7a5f0e] border-[#deb841]'}`}>
                                                    {d.sentido === 'entrada' ? <ArrowDownToLine size={12} /> : <ArrowUpFromLine size={12} />} {d.sentido === 'entrada' ? 'Entrada' : 'Salida'}
                                                </span>
                                                <span className="text-sm font-black text-[#324354] whitespace-nowrap"><ArrowRightLeft size={13} className="inline mr-1 text-[#7B8E90]" />Traslado {d.docNum}</span>
                                                <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">{d.desde} → {d.hacia}</span>
                                                {d.solicitudBase && <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">Solicitud {d.solicitudBase}</span>}
                                                <span className="flex-1 min-w-[160px] text-[11px] font-semibold text-slate-500 truncate" title={d.comentario}>{d.comentario || 'Sin comentario'}</span>
                                                {ofsComentario.length > 0 && <span className="text-[10px] font-black px-2 py-0.5 rounded bg-[#324354]/10 text-[#324354] whitespace-nowrap">OF {ofsComentario.join(', ')}</span>}
                                                <span className="text-[11px] font-black text-[#324354] whitespace-nowrap">{d.lineas.length} art.</span>
                                                {d.sentido === 'entrada' && (() => {
                                                    const r = recibos.get(d.docNum)
                                                    return r ? (
                                                        <button type="button" onClick={e => { e.stopPropagation(); setValidando(d) }}
                                                            title={`${ETIQUETA_RECIBO[r.estado].texto} · ${r.recibido_por} · ${new Date(r.recibido_at).toLocaleString('es-CO')}${r.comentario ? `\n${r.comentario}` : ''}\nClic para ver o corregir`}
                                                            className={`flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-md border whitespace-nowrap ${ETIQUETA_RECIBO[r.estado].clase}`}>
                                                            <ClipboardCheck size={12} /> {ETIQUETA_RECIBO[r.estado].texto} · {r.recibido_por.split(' ')[0]} {new Date(r.recibido_at).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}
                                                        </button>
                                                    ) : (
                                                        <button type="button" onClick={e => { e.stopPropagation(); setValidando(d) }} title="Validar que la materia prima llegó físicamente a la planta (foto del documento firmado)"
                                                            className="flex items-center gap-1 text-[10px] font-black uppercase px-2 py-1 rounded-md bg-[#324354] text-white hover:bg-[#254153] whitespace-nowrap">
                                                            <ClipboardCheck size={12} /> Validar recibo{diasDesde(d.fecha) > 0 ? <span className="ml-1 px-1 rounded bg-[#deb841] text-[#4a3a08]">{diasDesde(d.fecha)} d</span> : null}
                                                        </button>
                                                    )
                                                })()}
                                                {abierto ? <ChevronUp size={16} className="text-[#7B8E90]" /> : <ChevronDown size={16} className="text-[#7B8E90]" />}
                                            </div>
                                            {abierto && (
                                                <div className="border-t border-[#e2ded5] overflow-x-auto">
                                                    <table className="w-full text-xs min-w-[720px]">
                                                        <thead className="bg-[#324354] text-white">
                                                            <tr className="text-[10px] uppercase tracking-wider">
                                                                <th className="px-2 py-1.5 text-left w-[17%]">Nº artículo</th>
                                                                <th className="px-2 py-1.5 text-left">Descripción</th>
                                                                <th className="px-2 py-1.5 text-right w-[10%]">Cantidad</th>
                                                                <th className="px-2 py-1.5 text-left w-[30%]">OF abiertas que lo piden</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {d.lineas.map((l, k) => (
                                                                <tr key={`${l.item}-${k}`} className="align-top hover:bg-[#F6F3EE]/60">
                                                                    <td className="px-2 py-1.5 font-mono font-bold text-[#324354] select-text">{l.item}</td>
                                                                    <td className="px-2 py-1.5 font-semibold text-slate-800 select-text">{l.descripcion}</td>
                                                                    <td className="px-2 py-1.5 text-right font-mono font-black text-[#324354]">{num(l.cantidad)} <span className="text-[9px] text-slate-400">{l.unidad}</span></td>
                                                                    <td className="px-2 py-1.5">{celdaOfs(l.item)}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </section>
                                    )
                                })}
                            </React.Fragment>
                        )
                    })}
                    {docs && docs.length > 0 && <p className="text-[10px] text-slate-400 font-semibold pt-2">Bodega {bodega}. "OF abiertas que lo piden" sale de la última revisión de Traslados vs orden (en rojo lo que a cada OF le falta trasladar).</p>}
                </div>
            </div>
            {validando && (
                <RecepcionFisicaModal docNum={validando.docNum} planta={planta} desde={validando.desde} hacia={validando.hacia} fecha={validando.fecha}
                    lineas={validando.lineas} previo={recibos.get(validando.docNum) || null} onClose={() => setValidando(null)}
                    onGuardado={r => { setRecibos(m => new Map(m).set(r.doc_num, r)); setValidando(null) }} />
            )}
        </div>
    )
}
