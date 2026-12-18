'use client'

// Formulario del checklist del ensayo de la bañera (Calidad FV · Inspección 2 · Ensayo), F-P-36 V.9.
// Cabecera (fecha de fabricación, horas y responsables) y cada punto con SI / NO / N.A. + observación.

import React from 'react'
import { CHECKLIST_ENSAYO, PUNTOS_ENSAYO, type ChecklistEnsayo, type Respuesta, type RespuestaPunto } from '@/lib/calidad/checklistEnsayoFv'

const OPCIONES: { r: Respuesta; label: string; on: string }[] = [
    { r: 'SI', label: 'SI', on: 'bg-emerald-600 text-white border-emerald-600' },
    { r: 'NO', label: 'NO', on: 'bg-rose-600 text-white border-rose-600' },
    { r: 'NA', label: 'N.A.', on: 'bg-slate-500 text-white border-slate-500' },
]
const campo = 'h-8 w-full bg-white border border-gray-300 rounded-lg px-2 text-[11px] font-bold text-[#254153] outline-none focus:ring-2 focus:ring-[#324354]/20'

export default function ChecklistEnsayoFv({ valor, onCambio, referencia, of }: {
    valor: ChecklistEnsayo
    onCambio: (c: ChecklistEnsayo) => void
    referencia?: string
    of?: string
}) {
    const set = (k: keyof ChecklistEnsayo, v: string) => onCambio({ ...valor, [k]: v })
    const setP = (id: string, cambio: Partial<RespuestaPunto>) =>
        onCambio({ ...valor, respuestas: { ...valor.respuestas, [id]: { ...(valor.respuestas[id] || { r: '' as Respuesta }), ...cambio } } })
    const respondidos = PUNTOS_ENSAYO.filter(p => valor.respuestas[p.id]?.r).length
    const nos = PUNTOS_ENSAYO.filter(p => valor.respuestas[p.id]?.r === 'NO').length
    const corregidos = PUNTOS_ENSAYO.filter(p => valor.respuestas[p.id]?.r === 'NO' && valor.respuestas[p.id]?.corregido === 'SI').length
    // "Todo SI" en una sección: llena los que estén vacíos
    const todoSi = (ids: string[]) => onCambio({ ...valor, respuestas: { ...valor.respuestas, ...Object.fromEntries(ids.filter(id => !valor.respuestas[id]?.r).map(id => [id, { ...valor.respuestas[id], r: 'SI' as Respuesta }])) } })

    return (
        <div className="rounded-xl border-2 border-[#324354] bg-white overflow-hidden">
            <div className="bg-[#324354] text-white px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-xs font-black uppercase tracking-wider">Lista de chequeo del ensayo · Jacuzzis</p>
                <span className="text-[10px] text-white/70 font-bold">F-P-36 V.9</span>
                {of && <span className="text-[11px] font-bold">OF {of}{referencia ? ` · ${referencia}` : ''}</span>}
                <span className={`ml-auto text-[11px] font-black px-2 py-0.5 rounded ${respondidos === PUNTOS_ENSAYO.length ? 'bg-emerald-500' : 'bg-amber-500'}`}>
                    {respondidos} / {PUNTOS_ENSAYO.length} respondidos{nos ? ` · ${nos} NO (${corregidos} corregido${corregidos === 1 ? '' : 's'})` : ''}
                </span>
            </div>

            {/* Cabecera */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 p-3 bg-[#F6F3EE] border-b border-[#e2ded5]">
                <label className="text-[10px] font-black uppercase text-slate-500">Fecha de fabricación
                    <input type="date" value={valor.fecha_fabricacion || ''} onChange={e => set('fecha_fabricacion', e.target.value)} className={campo} /></label>
                <label className="text-[10px] font-black uppercase text-slate-500">Hora inicial
                    <input type="time" value={valor.hora_inicial || ''} onChange={e => set('hora_inicial', e.target.value)} className={campo} /></label>
                <label className="text-[10px] font-black uppercase text-slate-500">Hora final
                    <input type="time" value={valor.hora_final || ''} onChange={e => set('hora_final', e.target.value)} className={campo} />
                    <span className="block mt-0.5 text-[9px] font-semibold normal-case text-slate-400">Si la dejas vacía, se toma la hora de cierre.</span></label>
                <label className="text-[10px] font-black uppercase text-slate-500">Responsable de ensamble
                    <input value={valor.responsable_ensamble || ''} onChange={e => set('responsable_ensamble', e.target.value)} className={campo} /></label>
                <label className="text-[10px] font-black uppercase text-slate-500">Responsable de ensayo
                    <input value={valor.responsable_ensayo || ''} onChange={e => set('responsable_ensayo', e.target.value)} className={campo} /></label>
                <label className="text-[10px] font-black uppercase text-slate-500">Responsable de revisión
                    <input value={valor.responsable_revision || ''} onChange={e => set('responsable_revision', e.target.value)} className={campo} /></label>
            </div>

            {/* Puntos */}
            <div className="divide-y divide-gray-100">
                {CHECKLIST_ENSAYO.map(sec => (
                    <div key={sec.id}>
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-100">
                            <p className="text-[11px] font-black uppercase text-[#324354]">{sec.titulo}</p>
                            <button type="button" onClick={() => todoSi(sec.puntos.map(p => p.id))} title="Marca SI en los puntos de la sección que estén sin responder"
                                className="text-[10px] font-black text-emerald-700 hover:underline">Todo SI en lo vacío</button>
                        </div>
                        {sec.puntos.map(p => {
                            const v = valor.respuestas[p.id] || { r: '' as Respuesta }
                            return (
                                <div key={p.id} className={`grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(180px,260px)] items-center gap-2 px-3 py-1.5 ${v.r === 'NO' ? 'bg-rose-50' : !v.r ? '' : ''}`}>
                                    <div className="min-w-0">
                                        <p className="text-[12px] text-slate-800 leading-snug"><span className="font-black text-[#324354]">{p.id}</span> {p.texto}</p>
                                        {p.ayuda && <p className="text-[10px] text-slate-500">{p.ayuda}</p>}
                                        {p.extra && (
                                            <div className="mt-1 max-w-[260px]">
                                                {p.extra === 'serie' && <input value={v.serie || ''} onChange={e => setP(p.id, { serie: e.target.value })} placeholder="# Serie" className={campo} />}
                                                {p.extra === 'cantidad' && <input value={v.cantidad || ''} onChange={e => setP(p.id, { cantidad: e.target.value })} placeholder="¿Cuántas?" inputMode="numeric" className={campo} />}
                                                {p.extra === 'voltaje' && (
                                                    <div className="flex gap-1">{['110V', '220V'].map(x => (
                                                        <button key={x} type="button" onClick={() => setP(p.id, { voltaje: v.voltaje === x ? '' : x })}
                                                            className={`h-7 px-3 rounded-lg border text-[11px] font-black ${v.voltaje === x ? 'bg-[#324354] text-white border-[#324354]' : 'bg-white text-[#324354] border-gray-300'}`}>{x}</button>
                                                    ))}</div>
                                                )}
                                                {p.extra === 'lado' && (
                                                    <div className="flex gap-1">{['Izquierdo', 'Derecho'].map(x => (
                                                        <button key={x} type="button" onClick={() => setP(p.id, { lado: v.lado === x ? '' : x })}
                                                            className={`h-7 px-3 rounded-lg border text-[11px] font-black ${v.lado === x ? 'bg-[#324354] text-white border-[#324354]' : 'bg-white text-[#324354] border-gray-300'}`}>{x}</button>
                                                    ))}</div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                        {OPCIONES.map(o => (
                                            <button key={o.r} type="button" onClick={() => setP(p.id, { r: v.r === o.r ? '' : o.r, ...(o.r !== 'NO' ? { corregido: '' as const } : {}) })}
                                                className={`h-8 min-w-[46px] px-2 rounded-lg border text-[11px] font-black ${v.r === o.r ? o.on : 'bg-white text-slate-500 border-gray-300 hover:bg-slate-50'}`}>{o.label}</button>
                                        ))}
                                        {/* Punto en NO: ¿se corrigió el problema? (obligatorio) */}
                                        {v.r === 'NO' && (
                                            <span className={`flex items-center gap-1 ml-1 pl-2 border-l-2 ${v.corregido ? 'border-rose-200' : 'border-amber-400'}`}>
                                                <span className="text-[10px] font-black uppercase text-rose-800 whitespace-nowrap">¿Se corrigió?</span>
                                                {(['SI', 'NO'] as const).map(x => (
                                                    <button key={x} type="button" onClick={() => setP(p.id, { corregido: v.corregido === x ? '' : x })}
                                                        className={`h-8 min-w-[40px] px-2 rounded-lg border text-[11px] font-black ${v.corregido === x ? (x === 'SI' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-rose-700 text-white border-rose-700') : 'bg-white text-slate-500 border-gray-300 hover:bg-slate-50'}`}>{x}</button>
                                                ))}
                                            </span>
                                        )}
                                    </div>
                                    <input value={v.obs || ''} onChange={e => setP(p.id, { obs: e.target.value })} placeholder="Observaciones" className={campo} />
                                </div>
                            )
                        })}
                    </div>
                ))}
            </div>
        </div>
    )
}
