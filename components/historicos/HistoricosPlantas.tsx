'use client'

// Históricos por planta (28/11/2026): de dónde salen las órdenes, cómo se cuenta el avance y qué detalle se abre.
// Todos usan la misma pantalla (components/historicos/HistoricosModule.tsx) y son solo de consulta.

import React, { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import HistoricosModule, { estadoDe, fechaCorta, leerTodo, type ChipAvance, type ConfigHistoricos, type FilaHist } from './HistoricosModule'
import { OrderProcessesPanel as PanelMs } from '@/components/administracion/AdministracionModule'
import { OrderProcessesPanel as PanelFv } from '@/components/fibra/administracion/AdministracionFibraModule'
import HistorialTrazabilidadModal from '@/components/muebles/HistorialTrazabilidadModal'
import { cargarMovimientosRtm, NOMBRE_ESTADO_RTM, type EstadoRtm, type MovimientoRtm } from '@/lib/superficies/datos'
import { tipoDeSku, tipoSemi } from '@/lib/semielaborados/datos'
import { RefreshCw } from 'lucide-react'

const VERDE = 'bg-emerald-50 text-emerald-700'
const AMBAR = 'bg-amber-50 text-amber-700'
const AZUL = 'bg-sky-50 text-sky-700'
const GRIS = 'bg-slate-100 text-slate-700'
const ROJO = 'bg-rose-50 text-rose-700'

const chips = (lista: (ChipAvance | false)[]) => lista.filter((c): c is ChipAvance => !!c && c.n > 0)

/** Avance por pieza/unidad con estado (MS, FV, RTM) */
function chipsPorEstado(c: Record<string, number>, total: number, conTransito = false): ChipAvance[] {
    if (!total) return []
    return [
        { texto: 'CEDI', n: c.cedi || 0, clase: VERDE, title: 'En CEDI' },
        ...chips([
            conTransito && { texto: 'Tránsito', n: c.transito || 0, clase: AZUL, title: 'Digitado, por recibir en CEDI' },
            { texto: 'Proceso', n: c.proceso || 0, clase: AMBAR, title: 'En proceso' },
            { texto: 'Saldo', n: c.saldo || 0, clase: GRIS },
            { texto: 'Destr.', n: c.destruccion || 0, clase: ROJO, title: 'Destrucción' },
        ]),
    ]
}

// ---------------------------------------------------------------------------------------------------------------
// Mármol Sintético (MS): ordenes_fabricacion + query_trazabilidad_ms (una fila por pieza)
// ---------------------------------------------------------------------------------------------------------------
const configMs: ConfigHistoricos = {
    titulo: 'Históricos MS',
    columnaAvance: 'Piezas',
    cargar: async () => {
        const ordenes = await leerTodo<any>((d, h) => supabase.from('ordenes_fabricacion')
            .select('id, created_at, orden_fabricacion, numero_pedido, cliente, producto_sku, producto_descripcion, molde_descripcion, cantidad, fecha_entrega_estimada, pendiente, modificado_por')
            .order('id', { ascending: false }).range(d, h))
        return ordenes.map(o => ({
            id: o.id, orden_fabricacion: String(o.orden_fabricacion || '').trim(), numero_pedido: String(o.numero_pedido || '').trim(),
            cliente: String(o.cliente || '').trim(), producto_sku: String(o.producto_sku || '').trim(),
            descripcion: String(o.producto_descripcion || o.molde_descripcion || ''), cantidad: Number(o.cantidad) || 0,
            liberacion: o.created_at || '', entrega: o.fecha_entrega_estimada || '', estado: estadoDe(o.pendiente, o.modificado_por),
            modificado_por: String(o.modificado_por || ''),
        }))
    },
    avance: async filas => {
        const porOf = new Map(filas.map(f => [f.orden_fabricacion, f.id]))
        const cuenta: Record<number, Record<string, number>> = {}
        const ofs = [...porOf.keys()]
        for (let i = 0; i < ofs.length; i += 100) {
            const { data, error } = await supabase.from('query_trazabilidad_ms').select('orden_fabricacion, estado').in('orden_fabricacion', ofs.slice(i, i + 100)).limit(10000)
            if (error) throw error
            for (const r of (data || []) as any[]) {
                const id = porOf.get(String(r.orden_fabricacion)); if (id == null) continue
                const c = cuenta[id] || (cuenta[id] = { total: 0 })
                c.total++
                const k = r.estado === 'Cedi' ? 'cedi' : r.estado === 'Transito' ? 'transito' : r.estado === 'Saldo' ? 'saldo' : r.estado === 'Destruccion' ? 'destruccion' : 'proceso'
                c[k] = (c[k] || 0) + 1
            }
        }
        return Object.fromEntries(filas.map(f => [f.id, chipsPorEstado(cuenta[f.id] || {}, cuenta[f.id]?.total || 0, true)]))
    },
    detalle: f => <PanelMs orden={{ id: f.id, orden_fabricacion: f.orden_fabricacion } as any} registros={[]} />,
}

// ---------------------------------------------------------------------------------------------------------------
// Fibra de vidrio (FV): ordenes_fabricacion_fibra (productos FV) + trazabilidad_fv
// ---------------------------------------------------------------------------------------------------------------
const PREFIJOS_FV = ['VTIN', 'VHEM', 'VHPT', 'PPRD']
const configFv: ConfigHistoricos = {
    titulo: 'Históricos FV',
    columnaAvance: 'Piezas',
    cargar: async () => {
        const ordenes = await leerTodo<any>((d, h) => supabase.from('ordenes_fabricacion_fibra')
            .select('id, created_at, orden_fabricacion, numero_pedido, cliente, producto_sku, molde_descripcion, cantidad, fecha_entrega_estimada, pendiente, modificado_por')
            .order('id', { ascending: false }).range(d, h))
        // Descripción y planta de cada SKU (productos de la app y, si no está, productos desde SAP)
        const skus = [...new Set(ordenes.map(o => String(o.producto_sku || '').trim()).filter(Boolean))]
        const productos = new Map<string, { desc: string; planta: string | null }>()
        const sap = new Map<string, string>()
        for (let i = 0; i < skus.length; i += 200) {
            const bloque = skus.slice(i, i + 200)
            const [p, ps] = await Promise.all([
                supabase.from('productos').select('producto_sku, producto_descripcion, planta').in('producto_sku', bloque),
                supabase.from('productos desde sap').select('"Producto_Sku", "Producto_Descripcion"').in('Producto_Sku', bloque),
            ])
            for (const r of p.data || []) productos.set(r.producto_sku, { desc: r.producto_descripcion || '', planta: r.planta })
            for (const r of (ps.data || []) as any[]) sap.set(r.Producto_Sku, r.Producto_Descripcion || '')
        }
        return ordenes
            .filter(o => {
                const sku = String(o.producto_sku || '').trim()
                const p = productos.get(sku)
                return p ? p.planta === 'Fibra_de_vidrio' || (p.planta == null && PREFIJOS_FV.some(x => sku.startsWith(x))) : PREFIJOS_FV.some(x => sku.startsWith(x))
            })
            .map(o => {
                const sku = String(o.producto_sku || '').trim()
                return {
                    id: o.id, orden_fabricacion: String(o.orden_fabricacion || '').trim(), numero_pedido: String(o.numero_pedido || '').trim(),
                    cliente: String(o.cliente || '').trim(), producto_sku: sku,
                    descripcion: productos.get(sku)?.desc || sap.get(sku) || String(o.molde_descripcion || ''), cantidad: Number(o.cantidad) || 0,
                    liberacion: o.created_at || '', entrega: o.fecha_entrega_estimada || '', estado: estadoDe(o.pendiente, o.modificado_por),
                    modificado_por: String(o.modificado_por || ''),
                }
            })
    },
    avance: async filas => {
        const ids = filas.map(f => f.id)
        const cuenta: Record<number, Record<string, number>> = {}
        for (let i = 0; i < ids.length; i += 100) {
            const { data, error } = await supabase.from('trazabilidad_fv').select('orden_fabricacion_id, estado').in('orden_fabricacion_id', ids.slice(i, i + 100)).limit(10000)
            if (error) throw error
            for (const r of data || []) {
                const c = cuenta[r.orden_fabricacion_id] || (cuenta[r.orden_fabricacion_id] = { total: 0 })
                c.total++
                const k = r.estado === 'Cedi' ? 'cedi' : r.estado === 'Saldo' ? 'saldo' : r.estado === 'Destruccion' ? 'destruccion' : 'proceso'
                c[k] = (c[k] || 0) + 1
            }
        }
        return Object.fromEntries(filas.map(f => [f.id, chipsPorEstado(cuenta[f.id] || {}, cuenta[f.id]?.total || 0)]))
    },
    detalle: f => <PanelFv orden={{ id: f.id, orden_fabricacion: f.orden_fabricacion } as any} registros={[]} />,
}

// ---------------------------------------------------------------------------------------------------------------
// Muebles (MBL), CEFI y Semielaborados: ordenes_fabricacion_muebles (por planta) + trazabilidad_muebles
// (registros por CANTIDAD de muebles por proceso)
// ---------------------------------------------------------------------------------------------------------------
async function cargarMuebles(planta: 'Muebles' | 'Cefi' | 'Semielaborados'): Promise<FilaHist[]> {
    const ordenes = await leerTodo<any>((d, h) => supabase.from('ordenes_fabricacion_muebles')
        .select('id, created_at, orden_fabricacion, numero_pedido, cliente, producto_sku, producto_descripcion, cantidad, fecha_entrega_estimada, fecha_real_liberacion, pendiente, modificado_por')
        .eq('planta', planta).order('id', { ascending: false }).range(d, h))
    return ordenes.map(o => ({
        id: o.id, orden_fabricacion: String(o.orden_fabricacion || '').trim(), numero_pedido: String(o.numero_pedido || '').trim(),
        cliente: String(o.cliente || '').trim(), producto_sku: String(o.producto_sku || '').trim(),
        descripcion: String(o.producto_descripcion || ''), cantidad: Number(o.cantidad) || 0,
        liberacion: o.fecha_real_liberacion || o.created_at || '', entrega: o.fecha_entrega_estimada || '',
        estado: estadoDe(o.pendiente, o.modificado_por), modificado_por: String(o.modificado_por || ''),
    }))
}

/** Suma de muebles registrados por proceso de cada OF */
async function sumasMuebles(filas: FilaHist[]): Promise<Record<number, Record<string, number>>> {
    const porOf = new Map(filas.map(f => [f.orden_fabricacion, f.id]))
    const ofs = [...porOf.keys()]
    const sumas: Record<number, Record<string, number>> = {}
    for (let i = 0; i < ofs.length; i += 100) {
        const { data, error } = await supabase.from('trazabilidad_muebles').select('orden_fabricacion, proceso, cantidad').in('orden_fabricacion', ofs.slice(i, i + 100)).limit(20000)
        if (error) throw error
        for (const r of (data || []) as any[]) {
            const id = porOf.get(String(r.orden_fabricacion)); if (id == null) continue
            const s = sumas[id] || (sumas[id] = {})
            s[r.proceso] = (s[r.proceso] || 0) + (Number(r.cantidad) || 0)
        }
    }
    return sumas
}

const configMuebles = (planta: 'Muebles' | 'Cefi'): ConfigHistoricos => ({
    titulo: planta === 'Cefi' ? 'Históricos CEFI' : 'Históricos MBL',
    columnaAvance: 'Muebles',
    cargar: () => cargarMuebles(planta),
    avance: async filas => {
        const sumas = await sumasMuebles(filas)
        return Object.fromEntries(filas.map(f => {
            const s = sumas[f.id]
            if (!s) return [f.id, []]
            // Entregados = los que pasaron Tránsito (despacho a CEDI); en proceso = los que arrancaron y aún no se entregan
            const cedi = Math.max(0, s['Transito'] || 0)
            const iniciados = Math.max(0, ...['Corte', 'Enchape', 'Inspeccion', 'Empaque', 'Digitado'].map(p => s[p] || 0))
            return [f.id, [
                { texto: 'CEDI', n: cedi, clase: VERDE, title: 'Muebles despachados a CEDI' },
                ...chips([{ texto: 'Proceso', n: Math.max(0, iniciados - cedi), clase: AMBAR, title: 'Muebles en proceso' }]),
            ]]
        }))
    },
    detalleVentana: (f, cerrar) => <HistorialTrazabilidadModal soloLectura onClose={cerrar}
        orden={{ id: f.id, orden_fabricacion: f.orden_fabricacion, producto_sku: f.producto_sku, producto_descripcion: f.descripcion, cantidad: f.cantidad, numero_pedido: f.numero_pedido, cliente: f.cliente } as any} />,
})

const configSemi: ConfigHistoricos = {
    titulo: 'Históricos Semielaborados',
    columnaAvance: 'Unidades',
    cargar: () => cargarMuebles('Semielaborados'),
    avance: async filas => {
        const sumas = await sumasMuebles(filas)
        return Object.fromEntries(filas.map(f => {
            const s = sumas[f.id]
            if (!s) return [f.id, []]
            const t = tipoSemi(tipoDeSku(f.producto_sku))
            const final = s['Cedi'] || 0
            const primero = s['Corte'] || 0
            return [f.id, [
                { texto: t.procesos.Almacen, n: final, clase: VERDE },
                ...chips([
                    { texto: 'Tránsito', n: Math.max(0, (s['Transito'] || 0) - final), clase: AZUL },
                    { texto: 'Proceso', n: Math.max(0, primero - (s['Transito'] || 0)), clase: AMBAR, title: `${t.procesos.Corte} / Digitado` },
                ]),
            ]]
        }))
    },
    detalleVentana: (f, cerrar) => <HistorialTrazabilidadModal soloLectura onClose={cerrar}
        orden={{ id: f.id, orden_fabricacion: f.orden_fabricacion, producto_sku: f.producto_sku, producto_descripcion: f.descripcion, cantidad: f.cantidad, numero_pedido: f.numero_pedido, cliente: f.cliente } as any} />,
}

// ---------------------------------------------------------------------------------------------------------------
// Superficies (RTM): ordenes_fabricacion_rtm + trazabilidad_rtm (una fila por unidad) + historial movimientos_rtm
// ---------------------------------------------------------------------------------------------------------------
function DetalleRtm({ fila }: { fila: FilaHist }) {
    const [movs, setMovs] = useState<MovimientoRtm[] | null>(null)
    const [unidades, setUnidades] = useState<Record<string, number>>({})
    const [error, setError] = useState<string | null>(null)
    useEffect(() => {
        let vivo = true
        ;(async () => {
            try {
                const [m, u] = await Promise.all([
                    cargarMovimientosRtm(1000, fila.orden_fabricacion),
                    supabase.from('trazabilidad_rtm').select('estado').eq('orden_fabricacion_id', fila.id).limit(5000),
                ])
                if (!vivo) return
                setMovs(m)
                const c: Record<string, number> = {}
                for (const r of (u.data || []) as any[]) c[r.estado] = (c[r.estado] || 0) + 1
                setUnidades(c)
            } catch (e: any) { if (vivo) setError(e?.message || String(e)) }
        })()
        return () => { vivo = false }
    }, [fila])
    const programado = Math.max(0, fila.cantidad - Object.values(unidades).reduce((t, n) => t + n, 0))
    const fechaHora = (v: string) => { const d = new Date(v); return isNaN(d.getTime()) ? v : `${fechaCorta(v)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
    if (error) return <p className="text-sm font-bold text-[#d14747]">{error}</p>
    if (!movs) return <div className="py-8 text-center text-slate-500 flex items-center justify-center gap-2"><RefreshCw size={16} className="animate-spin" /> Cargando trazabilidad…</div>
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
                {(['Programado', 'Pulido', 'Reparacion', 'Transito', 'Cedi', 'Saldo', 'Destruccion'] as EstadoRtm[]).map(e => {
                    const n = e === 'Programado' ? programado : unidades[e] || 0
                    return <span key={e} className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${n ? 'bg-[#F6F3EE] border-[#e2ded5] text-[#324354]' : 'bg-white border-slate-100 text-slate-300'}`}>{NOMBRE_ESTADO_RTM[e]}: {n}</span>
                })}
            </div>
            {movs.length === 0 ? <p className="text-sm text-slate-500 py-6 text-center">Sin movimientos registrados.</p> : (
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-[#F6F3EE] text-[10px] uppercase text-slate-500">
                            <tr><th className="px-2 py-1.5 text-left">Fecha</th><th className="px-2 py-1.5 text-left">Acción</th><th className="px-2 py-1.5 text-left">De → A</th><th className="px-2 py-1.5 text-right">Cant.</th><th className="px-2 py-1.5 text-left">Usuario</th></tr>
                        </thead>
                        <tbody>
                            {movs.map(m => (
                                <tr key={m.id} className="border-t border-slate-100">
                                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-600">{fechaHora(m.created_at)}</td>
                                    <td className="px-2 py-1.5 font-semibold text-[#324354]">{m.accion}</td>
                                    <td className="px-2 py-1.5 text-slate-600 whitespace-nowrap">{m.estado_antes || '—'} → {m.estado_despues || '—'}</td>
                                    <td className="px-2 py-1.5 text-right font-black text-[#324354]">{m.cantidad}</td>
                                    <td className="px-2 py-1.5 text-slate-500">{m.usuario_email}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}

const configRtm: ConfigHistoricos = {
    titulo: 'Históricos RTM',
    columnaAvance: 'Unidades',
    cargar: async () => {
        const ordenes = await leerTodo<any>((d, h) => supabase.from('ordenes_fabricacion_rtm')
            .select('id, created_at, orden_fabricacion, numero_pedido, cliente, producto_sku, producto_descripcion, cantidad, fecha_entrega_estimada, fecha_real_liberacion, pendiente, modificado_por')
            .order('id', { ascending: false }).range(d, h))
        return ordenes.map(o => ({
            id: o.id, orden_fabricacion: String(o.orden_fabricacion || '').trim(), numero_pedido: String(o.numero_pedido || '').trim(),
            cliente: String(o.cliente || '').trim(), producto_sku: String(o.producto_sku || '').trim(),
            descripcion: String(o.producto_descripcion || ''), cantidad: Number(o.cantidad) || 0,
            liberacion: o.fecha_real_liberacion || o.created_at || '', entrega: o.fecha_entrega_estimada || '',
            estado: estadoDe(o.pendiente, o.modificado_por), modificado_por: String(o.modificado_por || ''),
        }))
    },
    avance: async filas => {
        const ids = filas.map(f => f.id)
        const cuenta: Record<number, Record<string, number>> = {}
        for (let i = 0; i < ids.length; i += 100) {
            const { data, error } = await supabase.from('trazabilidad_rtm').select('orden_fabricacion_id, estado').in('orden_fabricacion_id', ids.slice(i, i + 100)).limit(10000)
            if (error) throw error
            for (const r of (data || []) as any[]) {
                const c = cuenta[r.orden_fabricacion_id] || (cuenta[r.orden_fabricacion_id] = { total: 0 })
                c.total++
                const k = r.estado === 'Cedi' ? 'cedi' : r.estado === 'Transito' ? 'transito' : r.estado === 'Saldo' ? 'saldo' : r.estado === 'Destruccion' ? 'destruccion' : 'proceso'
                c[k] = (c[k] || 0) + 1
            }
        }
        return Object.fromEntries(filas.map(f => [f.id, chipsPorEstado(cuenta[f.id] || {}, cuenta[f.id]?.total || 0, true)]))
    },
    detalle: f => <DetalleRtm fila={f} />,
}

// ---------------------------------------------------------------------------------------------------------------
export function HistoricosMs() { return <HistoricosModule config={configMs} /> }
export function HistoricosFv() { return <HistoricosModule config={configFv} /> }
export function HistoricosMuebles({ planta }: { planta: 'Muebles' | 'Cefi' }) {
    const config = useMemo(() => configMuebles(planta), [planta])
    return <HistoricosModule key={planta} config={config} />
}
export function HistoricosSemi() { return <HistoricosModule config={configSemi} /> }
export function HistoricosRtm() { return <HistoricosModule config={configRtm} /> }
