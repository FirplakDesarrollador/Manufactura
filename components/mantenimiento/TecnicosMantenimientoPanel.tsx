'use client'

// Técnicos de Mantenimiento (Configuración, 30/11/2026): UNA sola lista para agregar o eliminar técnicos. Lo que se
// haga aquí aplica a todo el gestor: Turnos, Cuadrilla, Especialidades, Planificador, Mis Tareas y filtros.
//  - Agregar: solo personas activas del listado de empleados de Talento Humano (la cédula queda como documento).
//    Si la persona ya estuvo como técnico (misma cédula), se reactiva.
//  - Eliminar: sus órdenes abiertas pasan a "Pendientes por Asignar"; las cerradas conservan su nombre en el historial;
//    se borran sus turnos y el técnico desaparece de todas las listas.

import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Loader2, Search, Trash2, UserPlus, Users, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type Tecnico = { id: number; name: string; turno: string; documento?: string; activo?: boolean }
type Empleado = { id: number | string; nombreCompleto: string; cargo?: string; planta?: string; activo?: boolean }

const CERRADOS = '("Completado","Resuelta","Cerrada","cerrada","Cancelada","No ejecutada")'
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function TecnicosMantenimientoPanel({ technicians, empleados, onCambio }: {
    technicians: Tecnico[]
    empleados: Empleado[]
    onCambio: () => void
}) {
    const [agregando, setAgregando] = useState(false)
    const [porEliminar, setPorEliminar] = useState<{ t: Tecnico; abiertas: number | null } | null>(null)
    const [trabajando, setTrabajando] = useState(false)
    const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

    const lista = useMemo(() => technicians.filter(t => t.id !== 9999)
        .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })), [technicians])
    // Turno de HOY de cada técnico con turnos esta semana: quien descansa hoy (D) o está de vacaciones (V) queda
    // INACTIVO solo por hoy (la cuadrilla se reubica sola); no es un técnico inactivo
    const [hoyTurno, setHoyTurno] = useState<Record<number, string | null>>({})
    useEffect(() => {
        const d = new Date(); const dom = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay())
        const semana = `${dom.getFullYear()}-${String(dom.getMonth() + 1).padStart(2, '0')}-${String(dom.getDate()).padStart(2, '0')}`
        void supabase.from('mant_turnos_semana').select('tecnico_id, dias').eq('semana', semana).then(({ data }) => {
            const m: Record<number, string | null> = {}
            ;((data || []) as { tecnico_id: number; dias: (string | null)[] }[]).forEach(r => { if ((r.dias || []).some(Boolean)) m[r.tecnico_id] = r.dias[d.getDay()] ?? null })
            setHoyTurno(m)
        })
    }, [technicians])
    const conTurnos = (t: Tecnico) => t.id in hoyTurno
    const activos = lista.filter(t => (t.activo !== false && t.turno !== 'INACTIVO') || conTurnos(t))
    const inactivos = lista.filter(t => !((t.activo !== false && t.turno !== 'INACTIVO') || conTurnos(t)))

    const avisar = (tipo: 'ok' | 'error', texto: string) => { setAviso({ tipo, texto }); if (tipo === 'ok') setTimeout(() => setAviso(null), 4000) }

    // ---------- Agregar ----------
    const agregar = async (e: Empleado) => {
        setTrabajando(true)
        try {
            const documento = String(e.id).trim()
            const nombre = e.nombreCompleto.trim()
            const { data: previo } = await supabase.from('mantenimiento_tecnicos').select('id').eq('documento', documento).maybeSingle()
            const { error } = previo
                ? await supabase.from('mantenimiento_tecnicos').update({ nombre, activo: true, modalidad_operativa: 'PR' }).eq('id', previo.id)
                : await supabase.from('mantenimiento_tecnicos').insert([{ nombre, documento, modalidad_operativa: 'PR', capacidad_horas: 7.2, especialidad: 'MTTO', activo: true, ejecutor: 'MT' }])
            if (error) throw error
            setAgregando(false)
            avisar('ok', `${nombre} quedó como técnico de mantenimiento${previo ? ' (reactivado)' : ''}. Configure su turno y sus plantas abajo.`)
            onCambio()
        } catch (err: any) {
            avisar('error', `No se agregó: ${err?.message || err}`)
        } finally { setTrabajando(false) }
    }

    // ---------- Eliminar ----------
    const pedirEliminar = async (t: Tecnico) => {
        setPorEliminar({ t, abiertas: null })
        const [{ count: a }, { count: b }] = await Promise.all([
            supabase.from('mantenimiento_ordenes').select('id', { count: 'exact', head: true }).eq('id_tecnico', t.id).not('estado', 'in', CERRADOS),
            supabase.from('mantenimiento_ordenes').select('id', { count: 'exact', head: true }).is('id_tecnico', null).eq('tecnico_nombre', t.name).not('estado', 'in', CERRADOS),
        ])
        setPorEliminar(p => p && p.t.id === t.id ? { ...p, abiertas: (a || 0) + (b || 0) } : p)
    }
    const eliminar = async () => {
        if (!porEliminar) return
        const t = porEliminar.t
        setTrabajando(true)
        try {
            // 1. Órdenes abiertas → Pendientes por Asignar
            const r1 = await supabase.from('mantenimiento_ordenes').update({ id_tecnico: null, tecnico_nombre: 'Sin asignar' }).eq('id_tecnico', t.id).not('estado', 'in', CERRADOS)
            if (r1.error) throw r1.error
            const r2 = await supabase.from('mantenimiento_ordenes').update({ tecnico_nombre: 'Sin asignar' }).is('id_tecnico', null).eq('tecnico_nombre', t.name).not('estado', 'in', CERRADOS)
            if (r2.error) throw r2.error
            // Tarjetas TPM / correctivos abiertos asignados por nombre
            await supabase.from('tarjetas_falla_anomalia').update({ responsable: 'Sin asignar' }).eq('responsable', t.name).neq('estado', 'cerrada')
            // 2. Órdenes cerradas: conservan el nombre en el historial (se suelta el enlace al técnico)
            const r3 = await supabase.from('mantenimiento_ordenes').update({ id_tecnico: null }).eq('id_tecnico', t.id)
            if (r3.error) throw r3.error
            // 3. Turnos y orden de la tabla de turnos
            await supabase.from('mant_turnos_semana').delete().eq('tecnico_id', t.id)
            await supabase.from('mant_turnos_orden').delete().eq('tecnico_id', t.id)
            // 4. El técnico
            const { error, count } = await supabase.from('mantenimiento_tecnicos').delete({ count: 'exact' }).eq('id', t.id)
            if (error) throw error
            if (count === 0) throw new Error('la base no dejó borrar el técnico (permiso de borrado en mantenimiento_tecnicos: ejecute mant_tecnicos_eliminar.sql)')
            setPorEliminar(null)
            avisar('ok', `${t.name} fue eliminado de Mantenimiento. Sus órdenes abiertas quedaron en Pendientes por Asignar.`)
            onCambio()
        } catch (err: any) {
            avisar('error', `No se eliminó a ${t.name}: ${err?.message || err}`)
        } finally { setTrabajando(false) }
    }

    const chip = (t: Tecnico, inactivo = false) => (
        <span key={t.id} className={`group inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full border text-xs font-bold ${inactivo ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-white border-[#e2ded5] text-[#324354]'}`}>
            {t.name}
            {inactivo && <span className="text-[9px] font-black uppercase text-slate-400">inactivo</span>}
            {!inactivo && (t.activo === false || t.turno === 'INACTIVO') && conTurnos(t) && (
                <span className="text-[9px] font-black uppercase text-amber-600" title="Tiene turnos esta semana; hoy no trabaja">{hoyTurno[t.id] === 'V' ? 'vacaciones' : 'descansa hoy'}</span>
            )}
            <button type="button" onClick={() => void pedirEliminar(t)} title={`Eliminar a ${t.name} de Mantenimiento (aplica a todo)`}
                className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#d14747]">
                <Trash2 size={11} />
            </button>
        </span>
    )

    return (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#e2ded5] shadow-xs flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-lg font-bold text-[#324354] flex items-center gap-2"><Users className="w-5 h-5 text-[#7B8E90]" /> Técnicos de Mantenimiento ({activos.length})</h3>
                    <p className="text-xs text-gray-500 mt-0.5">Agregue o elimine técnicos aquí: aplica a Turnos, Cuadrilla, Especialidades, Planificador y Mis Tareas. Se agregan del listado de empleados.</p>
                </div>
                <button type="button" onClick={() => setAgregando(true)}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#324354] text-white text-xs font-bold rounded-xl hover:bg-[#25323f] shadow-xs">
                    <UserPlus className="w-3.5 h-3.5" /> Agregar técnico
                </button>
            </div>
            {aviso && (
                <div className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 ${aviso.tipo === 'ok' ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-300 text-red-800'}`}>
                    {aviso.tipo === 'error' && <AlertTriangle className="w-4 h-4 shrink-0" />} {aviso.texto}
                    <button onClick={() => setAviso(null)} className="ml-auto opacity-60 hover:opacity-100"><X size={14} /></button>
                </div>
            )}
            <div className="flex flex-wrap gap-1.5">{activos.map(t => chip(t))}</div>
            {inactivos.length > 0 && <div className="flex flex-wrap gap-1.5">{inactivos.map(t => chip(t, true))}</div>}

            {agregando && <SelectorEmpleado empleados={empleados} technicians={technicians} trabajando={trabajando} onElegir={agregar} onCerrar={() => setAgregando(false)} />}

            {porEliminar && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[13000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
                    onMouseDown={e => { if (e.target === e.currentTarget && !trabajando) setPorEliminar(null) }}>
                    <div className="bg-white rounded-2xl border-4 border-red-600 ring-4 ring-red-200 shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="bg-red-600 text-white px-5 py-3 flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5" /><h3 className="text-base font-black uppercase tracking-wide">Eliminar técnico</h3>
                        </div>
                        <div className="p-5 space-y-2 text-sm text-gray-700">
                            <p className="font-black text-red-800 text-base">{porEliminar.t.name}</p>
                            <p>Sale de <b>todo</b> Mantenimiento: Turnos, Cuadrilla, Especialidades, Planificador y Mis Tareas.</p>
                            <p>{porEliminar.abiertas === null ? 'Contando sus órdenes abiertas…'
                                : porEliminar.abiertas > 0 ? <>Sus <b>{porEliminar.abiertas} orden(es) abierta(s)</b> pasan a <b>Pendientes por Asignar</b>.</> : 'No tiene órdenes abiertas.'}</p>
                            <p className="text-xs text-gray-500">Las órdenes cerradas conservan su nombre en el historial. No se puede deshacer (se puede volver a agregar desde el listado de empleados).</p>
                        </div>
                        <div className="px-5 py-3 bg-red-50 border-t border-red-200 flex justify-end gap-2">
                            <button onClick={() => setPorEliminar(null)} disabled={trabajando} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                            <button onClick={() => void eliminar()} disabled={trabajando || porEliminar.abiertas === null}
                                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase flex items-center gap-1.5 disabled:opacity-50">
                                {trabajando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />} Eliminar
                            </button>
                        </div>
                    </div>
                </div>, document.body)}
        </div>
    )
}

function SelectorEmpleado({ empleados, technicians, trabajando, onElegir, onCerrar }: {
    empleados: Empleado[]; technicians: Tecnico[]; trabajando: boolean; onElegir: (e: Empleado) => void; onCerrar: () => void
}) {
    const [q, setQ] = useState('')
    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
        window.addEventListener('keydown', tecla); return () => window.removeEventListener('keydown', tecla)
    }, [onCerrar])
    // Quienes ya son técnicos activos no se ofrecen (por cédula o, si no hay cédula, por nombre)
    const yaSon = useMemo(() => {
        const s = new Set<string>()
        for (const t of technicians) if (t.activo !== false) { if (t.documento) s.add(String(t.documento).trim()); s.add(sinTildes(t.name)) }
        return s
    }, [technicians])
    const opciones = useMemo(() => {
        const t = sinTildes(q.trim())
        return empleados
            .filter(e => e.activo !== false && !yaSon.has(String(e.id).trim()) && !yaSon.has(sinTildes(e.nombreCompleto || '')))
            .filter(e => !t || sinTildes(e.nombreCompleto || '').includes(t) || String(e.id).includes(t) || sinTildes(e.cargo || '').includes(t))
            // Primero los de cargos de mantenimiento
            .sort((a, b) => Number(!/manten/i.test(a.cargo || '')) - Number(!/manten/i.test(b.cargo || '')) || (a.nombreCompleto || '').localeCompare(b.nombreCompleto || '', 'es'))
            .slice(0, 60)
    }, [empleados, yaSon, q])

    return createPortal(
        <div className="fixed inset-0 z-[13000] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5"
            onMouseDown={e => { if (e.target === e.currentTarget && !trabajando) onCerrar() }}>
            <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
                <div className="p-4 border-b border-[#e2ded5] flex items-start justify-between gap-3">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">Agregar técnico</span>
                        <p className="text-[11px] text-gray-500 mt-2">Del listado de empleados activos (Talento Humano). Primero los cargos de mantenimiento.</p>
                    </div>
                    <button onClick={onCerrar} className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                </div>
                <div className="p-3 border-b border-[#e2ded5]">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre, cédula o cargo"
                            className="w-full h-9 pl-9 pr-3 bg-[#F6F3EE] border border-[#e2ded5] rounded-lg font-semibold text-sm outline-none focus:ring-2 focus:ring-[#7B8E90]" />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                    {!empleados.length ? <p className="p-6 text-center text-sm text-slate-400 font-bold">No se pudo cargar el listado de empleados.</p>
                        : !opciones.length ? <p className="p-6 text-center text-sm text-slate-400 font-bold">Nadie coincide con la búsqueda.</p>
                        : opciones.map(e => (
                            <button key={String(e.id)} type="button" disabled={trabajando} onClick={() => onElegir(e)}
                                className="w-full text-left px-4 py-2 hover:bg-[#F6F3EE] disabled:opacity-50 flex items-center gap-3">
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold text-[#324354] truncate">{e.nombreCompleto}</div>
                                    <div className="text-[11px] text-slate-500 truncate">{e.cargo || 'Sin cargo'}{e.planta ? ` · ${e.planta}` : ''} · {e.id}</div>
                                </div>
                                <UserPlus size={15} className="text-[#7B8E90] shrink-0" />
                            </button>
                        ))}
                </div>
            </div>
        </div>, document.body)
}
