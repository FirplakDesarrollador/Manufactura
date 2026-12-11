'use client'

import { createClient } from '@/lib/supabase/client'
import { avisarMovimientoRepuesto } from '@/lib/mantenimiento/avisoRepuesto'
import { useEffect, useState, useMemo } from 'react'
import InputNumero from '@/components/ui/InputNumero'
import FiltroColumnaExcel, { type Orden } from '@/components/ui/FiltroColumnaExcel'
import DetalleRepuesto from '@/components/almacen/DetalleRepuesto'
import NuevoRepuestoModal from '@/components/almacen/NuevoRepuestoModal'
import * as XLSX from 'xlsx'
import ConfirmarMovimiento, { type TipoMovimiento } from '@/components/almacen/ConfirmarMovimiento'

interface SparePart {
    Modified: number
    ID: string
    Descripcion: string
    Maquina: string
    Subconjunto: string
    'Sku/Modelo': string
    Marca: string
    Ubicación: string
    Minimo: string
    'Stock actual': string
    Imagen?: string
    [key: string]: any
}

// Columnas de la base (vienen de la lista de SharePoint; algunas traen espacios o saltos de línea en el nombre)
const campo = (p: SparePart, nombre: string) => {
    if (p[nombre] != null) return p[nombre]
    const k = Object.keys(p).find(x => x.replace(/\s+/g, ' ').trim().toLowerCase().startsWith(nombre.toLowerCase()))
    return k ? p[k] : null
}
const texto = (v: unknown) => (v == null || String(v).trim() === '' ? '' : String(v).trim())
// Por pedir: cuando el stock llega al mínimo, lo que falta para el máximo
const porPedir = (stock: number, min: number, max: number) => (max > 0 && stock <= min ? Math.max(0, max - stock) : 0)
const DETALLE: { k: string; t: string }[] = [
    { k: 'Subconjunto', t: 'Subconjunto' }, { k: 'Tipo', t: 'Tipo' }, { k: 'Almacén', t: 'Almacén' },
    { k: 'Otros proveedores', t: 'Otros proveedores' }, { k: 'Costo unitario', t: 'Costo unitario' },
    { k: 'Lead Time', t: 'Lead time (días)' }, { k: 'Frecuencia de cambio', t: 'Frecuencia de cambio' }, { k: 'Observacion', t: 'Observación' },
]

interface UnifiedInventoryTableProps {
    externalPlantFilter?: string | null
    onClearPlantFilter?: () => void
    /** Catálogo de máquinas del Gestor (mantenimiento_maquinas_equipos) para asignarlas a los repuestos */
    maquinasCatalogo?: any[]
    /** Permiso "Repuestos (asignar máquinas)" */
    puedeAsignarMaquinas?: boolean
    /** Texto para el buscador al llegar desde otra pantalla (p. ej. la ficha de una máquina) */
    busquedaInicial?: string
}
export type MaquinaCat = { id: number; codigo_equipo?: string; nombre_equipo: string; nombre_alterno?: string; planta?: string }
export const etiquetaMaquina = (m: MaquinaCat) => [m.codigo_equipo, m.nombre_equipo].filter(Boolean).join(' · ')

export default function UnifiedInventoryTable({ externalPlantFilter, onClearPlantFilter, maquinasCatalogo = [], puedeAsignarMaquinas = false, busquedaInicial = '' }: UnifiedInventoryTableProps) {
    const [parts, setParts] = useState<SparePart[]>([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState(busquedaInicial)
    useEffect(() => { if (busquedaInicial) setSearchTerm(busquedaInicial) }, [busquedaInicial])
    const [updatingId, setUpdatingId] = useState<string | null>(null)
    const [successId, setSuccessId] = useState<string | null>(null)
    const [localStocks, setLocalStocks] = useState<Record<number, string>>({})
    const [showLowStockOnly, setShowLowStockOnly] = useState(false)
    const [showMinOnly, setShowMinOnly] = useState(false)
    const [detalle, setDetalle] = useState<SparePart | null>(null)
    const [creando, setCreando] = useState(false)
    // Filtros y orden por columna (estilo Excel)
    const [filtrosCol, setFiltrosCol] = useState<Record<string, string[]>>({})
    const [orden, setOrden] = useState<Orden>(null)
    // Cambio de stock pendiente de confirmar y usuario que lo hace (para el histórico de movimientos)
    const [pendiente, setPendiente] = useState<{ part: SparePart; anterior: number; nuevo: number } | null>(null)
    const [usuario, setUsuario] = useState<{ nombre: string; email: string | null }>({ nombre: '', email: null })
    // Máquinas del catálogo asignadas a cada repuesto (como los planes PMP)
    const [asignaciones, setAsignaciones] = useState<Map<number, number[]>>(new Map())
    const maqPorId = useMemo(() => new Map<number, MaquinaCat>((maquinasCatalogo || []).map((m: any) => [Number(m.id), m as MaquinaCat])), [maquinasCatalogo])
    const maquinasDe = (p: SparePart) => (asignaciones.get(Number(p.Modified)) || []).map(id => maqPorId.get(id)).filter(Boolean) as MaquinaCat[]

    // Sync external filter with internal low stock display
    useEffect(() => {
        if (externalPlantFilter) {
            setShowLowStockOnly(true)
        }
    }, [externalPlantFilter])

    const supabase = createClient()

    useEffect(() => {
        supabase.auth.getSession().then(async ({ data }) => {
            const email = data.session?.user?.email || null
            let nombre = email || 'Usuario'
            if (email) {
                const { data: u } = await supabase.from('usuarios').select('nombre').ilike('correo', email).maybeSingle()
                if (u?.nombre) nombre = u.nombre
            }
            setUsuario({ nombre, email })
        })
    }, [supabase])

    useEffect(() => {
        async function fetchAllParts() {
            setLoading(true)
            let { data, error } = await supabase
                .from('mantenimiento_repuestos')
                .select('*')
                .order('Maquina', { ascending: true })

            if (error) {
                const res = await supabase
                    .from('REPUESTOS_MANTENIMIENTO')
                    .select('*')
                    .order('Maquina', { ascending: true })
                data = res.data
                error = res.error
            }

            if (!error && data) {
                console.log('Primer elemento de los datos:', data[0])
                setParts(data)
                const initialStocks: Record<number, string> = {}
                data.forEach(p => {
                    initialStocks[p.Modified] = p['Stock actual'] || '0'
                })
                setLocalStocks(initialStocks)
            } else {
                console.error('Error fetching parts:', error)
            }
            setLoading(false)
        }

        fetchAllParts()
        supabase.from('mantenimiento_repuestos_maquinas').select('repuesto_id, maquina_id').then(({ data, error }) => {
            if (error) { console.warn('Máquinas asignadas a repuestos:', error.message); return }
            const m = new Map<number, number[]>()
            ;(data || []).forEach((r: any) => { const k = Number(r.repuesto_id); m.set(k, [...(m.get(k) || []), Number(r.maquina_id)]) })
            setAsignaciones(m)
        })
    }, [supabase])

    const asignarMaquina = async (repuestoId: number, maquinaId: number) => {
        const { error } = await supabase.from('mantenimiento_repuestos_maquinas').insert({ repuesto_id: repuestoId, maquina_id: maquinaId, asignado_por: usuario.nombre || usuario.email })
        if (error && !/duplicate/i.test(error.message)) { alert(/relation|schema cache/i.test(error.message) ? 'Falta crear la tabla: ejecute mantenimiento_repuestos_maquinas.sql en Supabase.' : `No se pudo asignar la máquina: ${error.message}`); return }
        setAsignaciones(prev => { const m = new Map(prev); const l = m.get(repuestoId) || []; if (!l.includes(maquinaId)) m.set(repuestoId, [...l, maquinaId]); return m })
    }
    // Editar la ficha: guarda solo las columnas cambiadas (y la foto nueva, si la hay)
    const guardarRepuesto = async (p: SparePart, cambios: Record<string, string | null>, foto: File | null): Promise<boolean> => {
        const id = Number(p.Modified)
        const datos: Record<string, any> = { ...cambios }
        if (foto) {
            const nombre = `${id}_${Date.now()}.jpg`
            const { error: eImg } = await supabase.storage.from('Repuestos').upload(nombre, foto, { contentType: foto.type || 'image/jpeg', upsert: false })
            if (eImg) { alert(`No se pudo subir la foto: ${eImg.message}. Ejecute mantenimiento_repuestos_crear.sql en Supabase.`); return false }
            datos.Imagen = nombre
        }
        const { error } = await supabase.from('mantenimiento_repuestos').update(datos).eq('Modified', id)
        if (error) { alert(`No se guardaron los cambios: ${error.message}`); return false }
        const nuevo = { ...p, ...datos } as SparePart
        setParts(prev => prev.map(x => (Number(x.Modified) === id ? nuevo : x)))
        setDetalle(nuevo)
        return true
    }
    // Eliminar un repuesto: deja un último movimiento (stock → 0) en el histórico y quita sus máquinas asignadas
    const eliminarRepuesto = async (p: SparePart) => {
        const id = Number(p.Modified)
        const stock = Number(localStocks[p.Modified] ?? p['Stock actual'] ?? 0)
        const { error } = await supabase.from('mantenimiento_repuestos').delete().eq('Modified', id)
        if (error) { alert(/row-level security|permission/i.test(error.message) ? 'No tiene permiso para eliminar repuestos: ejecute mantenimiento_repuestos_eliminar.sql en Supabase.' : `No se pudo eliminar: ${error.message}`); return }
        const movElim = {
            repuesto_id: id, descripcion: p.Descripcion, maquina: p.Maquina || null, sku: p['Sku/Modelo'] || null,
            stock_anterior: stock, stock_nuevo: 0, tipo: 'ajuste', referencia: 'Repuesto eliminado del inventario',
            usuario_nombre: usuario.nombre, usuario_email: usuario.email,
        }
        await supabase.from('mantenimiento_repuestos_movimientos').insert(movElim)
        avisarMovimientoRepuesto(movElim)
        await supabase.from('mantenimiento_repuestos_maquinas').delete().eq('repuesto_id', id)
        setParts(prev => prev.filter(x => Number(x.Modified) !== id))
        setAsignaciones(prev => { const m = new Map(prev); m.delete(id); return m })
        setDetalle(null)
    }
    const quitarMaquina = async (repuestoId: number, maquinaId: number) => {
        const { error } = await supabase.from('mantenimiento_repuestos_maquinas').delete().eq('repuesto_id', repuestoId).eq('maquina_id', maquinaId)
        if (error) { alert(`No se pudo quitar la máquina: ${error.message}`); return }
        setAsignaciones(prev => { const m = new Map(prev); m.set(repuestoId, (m.get(repuestoId) || []).filter(x => x !== maquinaId)); return m })
    }

    const basePartes = useMemo(() => {
        const lowerSearch = searchTerm.toLowerCase()
        return parts.filter(p => {
            // Filter by external plant if provided
            if (externalPlantFilter && p.Taller !== externalPlantFilter) {
                return false
            }

            const matchesSearch = p.Descripcion?.toLowerCase().includes(lowerSearch) ||
                p.Maquina?.toLowerCase().includes(lowerSearch) ||
                p.Subconjunto?.toLowerCase().includes(lowerSearch) ||
                p.ID?.toLowerCase().includes(lowerSearch) ||
                ['Sku/Modelo', 'Marca', 'Proveedor', 'Ubicación', 'Taller'].some(k => texto(p[k]).toLowerCase().includes(lowerSearch)) ||
                maquinasDe(p).some(m => etiquetaMaquina(m).toLowerCase().includes(lowerSearch))

            if (!matchesSearch) return false

            // If no filters are active, show everything that matches search
            if (!showLowStockOnly && !showMinOnly) return true

            const currentStock = Number(localStocks[p.Modified] || 0)
            const minStock = Number(p.Minimo || 0)
            const isLow = currentStock < minStock
            const isMin = currentStock === minStock && minStock !== 0

            // If both filters are active, show items that are low OR at min
            if (showLowStockOnly && showMinOnly) return isLow || isMin
            if (showLowStockOnly) return isLow
            if (showMinOnly) return isMin

            return true
        })
    }, [parts, searchTerm, showLowStockOnly, showMinOnly, localStocks, externalPlantFilter])

    // Valor de cada columna (para filtrar, contar y ordenar)
    const stockDe = (p: SparePart) => Number(localStocks[p.Modified] || 0)
    const COLS: { k: string; t: string; num?: boolean; centro?: boolean; v: (p: SparePart) => string; ayuda?: string }[] = [
        { k: 'stock', t: 'Stock', num: true, centro: true, v: p => String(stockDe(p)) },
        { k: 'min', t: 'Mín', num: true, centro: true, v: p => texto(p.Minimo) || '0' },
        { k: 'max', t: 'Máx', num: true, centro: true, v: p => texto(campo(p, 'Maximo')) || '—' },
        { k: 'pedir', t: 'Pedir', num: true, centro: true, v: p => String(porPedir(stockDe(p), Number(p.Minimo || 0), Number(campo(p, 'Maximo')) || 0)), ayuda: 'Por pedir: cuando el stock llega al mínimo, lo que falta para el máximo' },
        { k: 'desc', t: 'Descripción · SKU', v: p => texto(p.Descripcion) },
        { k: 'marca', t: 'Marca', v: p => texto(p.Marca) || '—' },
        { k: 'planta', t: 'Planta', v: p => texto(p.Taller) || '—' },
        { k: 'maquina', t: 'Máquina', v: p => { const l = maquinasDe(p); return l.length ? l.map(m => m.nombre_equipo).filter((x, i, a) => a.indexOf(x) === i).join(', ') : (texto(p.Maquina) || '—') } },
        { k: 'ubic', t: 'Ubicación', v: p => texto(p.Ubicación) || '—' },
        { k: 'prov', t: 'Proveedor', v: p => texto(p.Proveedor) || '—' },
        { k: 'crit', t: 'Criticidad', v: p => texto(campo(p, 'Criticidad')) || '—' },
    ]
    const pasaCols = (p: SparePart, excepto?: string) => COLS.every(c => c.k === excepto || !(filtrosCol[c.k]?.length) || filtrosCol[c.k].includes(c.v(p)))
    const filteredParts = (() => {
        const l = basePartes.filter(p => pasaCols(p))
        if (!orden) return l
        const c = COLS.find(x => x.k === orden.col)
        if (!c) return l
        const sg = orden.dir === 'asc' ? 1 : -1
        return [...l].sort((a, b) => {
            const va = c.v(a), vb = c.v(b)
            const na = Number(va), nb = Number(vb)
            if (c.num && !isNaN(na) && !isNaN(nb)) return (na - nb) * sg
            return va.localeCompare(vb, 'es', { numeric: true, sensitivity: 'base' }) * sg
        })
    })()
    const valoresCol = (k: string) => {
        const c = COLS.find(x => x.k === k)!
        const m = new Map<string, number>()
        basePartes.filter(p => pasaCols(p, k)).forEach(p => { const v = c.v(p); m.set(v, (m.get(v) || 0) + 1) })
        return [...m.entries()].map(([valor, n]) => ({ valor, n })).sort((a, b) => (c.num && !isNaN(Number(a.valor)) && !isNaN(Number(b.valor)) ? Number(a.valor) - Number(b.valor) : a.valor.localeCompare(b.valor, 'es', { numeric: true })))
    }
    const encabezado = (k: string) => {
        const c = COLS.find(x => x.k === k)!
        return <FiltroColumnaExcel col={k} titulo={c.t} ayuda={c.ayuda} alinear={c.centro ? 'center' : 'left'} valores={valoresCol(k)} seleccion={filtrosCol[k] || []}
            onSeleccion={v => setFiltrosCol(prev => ({ ...prev, [k]: v }))} orden={orden} onOrden={setOrden} />
    }
    // Excel con TODOS los repuestos y todas sus columnas útiles (sin las columnas internas de SharePoint)
    const descargarExcel = async () => {
        const filas = parts.map(p => {
            const stock = Number(localStocks[p.Modified] ?? p['Stock actual'] ?? 0)
            const min = Number(p.Minimo || 0), max = Number(campo(p, 'Maximo')) || 0
            return {
                'Descripción': texto(p.Descripcion), 'SKU / Modelo': texto(p['Sku/Modelo']), 'Máquina': texto(p.Maquina), 'Subconjunto': texto(p.Subconjunto),
                'Planta': texto(p.Taller), 'Tipo': texto(p.Tipo), 'Marca': texto(p.Marca), 'Proveedor': texto(p.Proveedor), 'Otros proveedores': texto(campo(p, 'Otros proveedores')),
                'Stock actual': stock, 'Mínimo': min, 'Máximo': max || '', 'Por pedir': porPedir(stock, min, max),
                'Ubicación': texto(p['Ubicación']), 'Almacén': texto(campo(p, 'Almacén')), 'Criticidad': texto(campo(p, 'Criticidad')),
                'Costo unitario': texto(campo(p, 'Costo unitario')), 'Lead time (días)': texto(campo(p, 'Lead Time')), 'Frecuencia de cambio': texto(campo(p, 'Frecuencia de cambio')),
                'Observación': texto(campo(p, 'Observacion')), 'Imagen': texto(p.Imagen),
            }
        }).sort((a, b) => a['Máquina'].localeCompare(b['Máquina'], 'es') || a['Descripción'].localeCompare(b['Descripción'], 'es'))
        const hoja = XLSX.utils.json_to_sheet(filas)
        hoja['!cols'] = Object.keys(filas[0] || {}).map(k => ({ wch: Math.min(45, Math.max(10, k.length + 2, ...filas.map(f => String((f as any)[k] ?? '').length))) }))
        const libro = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(libro, hoja, 'Repuestos')
        // Segunda hoja: histórico de movimientos (consumos, entradas, ajustes)
        const movs: any[] = []
        for (let i = 0; ; i += 1000) {
            const { data, error } = await supabase.from('mantenimiento_repuestos_movimientos').select('*').order('created_at', { ascending: false }).range(i, i + 999)
            if (error) break
            movs.push(...(data || []))
            if (!data || data.length < 1000) break
        }
        const filasMov = movs.map(m => ({ 'Fecha': new Date(m.created_at).toLocaleString('es-CO'), 'Repuesto': m.descripcion, 'SKU': m.sku, 'Máquina': m.maquina, 'Tipo': m.tipo, 'Stock antes': Number(m.stock_anterior), 'Stock después': Number(m.stock_nuevo), 'Cantidad': Number(m.cantidad), 'Referencia': m.referencia, 'Usuario': m.usuario_nombre }))
        const hojaMov = filasMov.length ? XLSX.utils.json_to_sheet(filasMov) : XLSX.utils.aoa_to_sheet([['Aún no hay movimientos registrados']])
        hojaMov['!cols'] = [{ wch: 20 }, { wch: 40 }, { wch: 16 }, { wch: 18 }, { wch: 10 }, { wch: 11 }, { wch: 13 }, { wch: 10 }, { wch: 28 }, { wch: 28 }]
        XLSX.utils.book_append_sheet(libro, hojaMov, 'Movimientos')
        XLSX.writeFile(libro, `Repuestos_mantenimiento_${new Date().toISOString().slice(0, 10)}.xlsx`)
    }
    const hayFiltrosCol = Object.values(filtrosCol).some(v => v.length) || !!orden

    const handleStockUpdate = async (modified: number, newStock: string, mov?: { anterior: number; tipo: TipoMovimiento; referencia: string }) => {
        setUpdatingId(modified.toString())

        let { error } = await supabase
            .from('mantenimiento_repuestos')
            .update({ 'Stock actual': newStock })
            .eq('Modified', modified)

        if (error) {
            const res = await supabase
                .from('REPUESTOS_MANTENIMIENTO')
                .update({ 'Stock actual': newStock })
                .eq('Modified', modified)
            error = res.error
        }

        if (error) {
            console.error('Error updating stock:', error)
            alert('Error al actualizar el stock. Verifica tu conexión.')
            // Revert local stock
            const original = parts.find(p => p.Modified === modified)
            if (original) {
                setLocalStocks(prev => ({ ...prev, [modified]: original['Stock actual'] }))
            }
        } else {
            // Update master state
            setParts(prev => prev.map(p => p.Modified === modified ? { ...p, 'Stock actual': newStock } : p))
            // El stock que se ve (tabla y ficha) sale de localStocks: desde la ficha no se había escrito en la tabla
            setLocalStocks(prev => ({ ...prev, [modified]: newStock }))
            // Histórico de movimientos (insumo para control de inventario y consumos)
            if (mov) {
                const p = parts.find(x => x.Modified === modified)
                const movimiento = {
                    repuesto_id: modified, descripcion: p?.Descripcion || null, maquina: p?.Maquina || null, sku: p?.['Sku/Modelo'] || null,
                    stock_anterior: mov.anterior, stock_nuevo: Number(newStock), tipo: mov.tipo, referencia: mov.referencia || null,
                    usuario_nombre: usuario.nombre, usuario_email: usuario.email,
                }
                const { error: em } = await supabase.from('mantenimiento_repuestos_movimientos').insert(movimiento)
                avisarMovimientoRepuesto(movimiento)
                if (em) {
                    console.error('Movimiento no registrado:', em)
                    alert(/relation|schema cache/i.test(em.message)
                        ? 'El stock se guardó, pero falta crear el histórico de movimientos: ejecute mantenimiento_repuestos_movimientos.sql en Supabase.'
                        : `El stock se guardó, pero el movimiento no quedó en el histórico: ${em.message}`)
                }
            }
            // Show success feedback
            setSuccessId(modified.toString())
            setTimeout(() => setSuccessId(null), 2000)
        }
        setUpdatingId(null)
    }

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                <div className="w-12 h-12 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
                <p className="animate-pulse">Cargando inventario completo...</p>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Search and Filters */}
            <div className="flex flex-col md:flex-row gap-4 items-center">
                <div className="relative flex-1 w-full">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </div>
                    <input
                        type="text"
                        placeholder="Buscar por descripción, máquina, SKU, marca, proveedor o ubicación..."
                        className="block w-full pl-11 pr-11 py-2.5 text-sm bg-white border border-gray-200 rounded-xl shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') setSearchTerm('') }}
                    />
                    {searchTerm && (
                        <button type="button" onClick={() => setSearchTerm('')} title="Borrar búsqueda" aria-label="Borrar búsqueda"
                            className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-[#324354]">
                            <span className="w-6 h-6 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center">
                                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                            </span>
                        </button>
                    )}
                </div>

                {externalPlantFilter && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-xl">
                        <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Planta: {externalPlantFilter}</span>
                        <button 
                            onClick={onClearPlantFilter}
                            className="text-indigo-400 hover:text-indigo-600 transition-colors"
                            title="Quitar filtro de planta"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                )}

                <div className="flex w-full md:w-auto gap-2">
                    <button type="button" onClick={descargarExcel} title="Descargar en Excel: hoja Repuestos (todos, con todas sus columnas) y hoja Movimientos (histórico)"
                        className="flex-1 md:flex-none justify-center h-auto self-stretch px-2 md:px-4 py-2.5 rounded-xl text-xs md:text-sm shadow-sm bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-bold flex items-center gap-1.5">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" /></svg>
                        Excel
                    </button>
                    {puedeAsignarMaquinas && (
                        <button type="button" onClick={() => setCreando(true)} title="Registrar un repuesto nuevo"
                            className="flex-1 md:flex-none justify-center h-auto self-stretch px-2 md:px-4 py-2.5 rounded-xl text-xs md:text-sm shadow-sm bg-[#324354] hover:bg-[#25323f] text-white font-bold flex items-center gap-1.5 whitespace-nowrap">
                            <span className="text-base leading-none">+</span> <span className="hidden sm:inline">Nuevo repuesto</span><span className="sm:hidden">Nuevo</span>
                        </button>
                    )}
                    <button
                        onClick={() => setShowLowStockOnly(!showLowStockOnly)}
                        className={`flex-1 md:flex-none justify-center flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-2.5 text-xs md:text-sm rounded-xl font-bold transition-all shadow-sm border ${showLowStockOnly
                            ? 'bg-red-500 text-white border-red-600 ring-4 ring-red-100'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-red-200 hover:bg-red-50/50'
                            }`}
                    >
                        <svg className={`h-4 w-4 md:h-5 md:w-5 shrink-0 ${showLowStockOnly ? 'text-white' : 'text-red-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span className="hidden lg:inline">{showLowStockOnly ? 'Mostrando bajo stock' : 'Ver bajo stock'}</span>
                        <span className="lg:hidden">Bajo</span>
                        {showLowStockOnly && (
                            <span className="ml-1 px-2 py-0.5 bg-white/20 rounded-lg text-xs">
                                {parts.filter(p => Number(localStocks[p.Modified] || 0) < Number(p.Minimo || 0)).length}
                            </span>
                        )}
                    </button>

                    <button
                        onClick={() => setShowMinOnly(!showMinOnly)}
                        className={`flex-1 md:flex-none justify-center flex items-center gap-1.5 md:gap-2 px-2 md:px-4 py-2.5 text-xs md:text-sm rounded-xl font-bold transition-all shadow-sm border ${showMinOnly
                            ? 'bg-amber-500 text-white border-amber-600 ring-4 ring-amber-100'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-amber-200 hover:bg-amber-50/50'
                            }`}
                    >
                        <svg className={`h-4 w-4 md:h-5 md:w-5 shrink-0 ${showMinOnly ? 'text-white' : 'text-amber-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span className="hidden lg:inline">{showMinOnly ? 'Mostrando en mínimo' : 'Ver en mínimo'}</span>
                        <span className="lg:hidden">Mín</span>
                        {showMinOnly && (
                            <span className="ml-1 px-2 py-0.5 bg-white/20 rounded-lg text-xs">
                                {parts.filter(p => {
                                    const curr = Number(localStocks[p.Modified] || 0)
                                    const min = Number(p.Minimo || 0)
                                    return curr === min && min !== 0
                                }).length}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Table Container */}
            {hayFiltrosCol && (
                <div className="flex items-center gap-2 text-xs -mt-3">
                    <span className="font-bold text-slate-500">{filteredParts.length} de {basePartes.length} repuestos</span>
                    <button type="button" onClick={() => { setFiltrosCol({}); setOrden(null) }} className="font-bold text-[#324354] underline">Quitar filtros y orden de columnas</button>
                </div>
            )}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-xl overflow-hidden min-h-[400px]">
                {/* Celular: una tarjeta por repuesto (como Órdenes); el stock se cambia en el detalle */}
                <div className="md:hidden divide-y divide-gray-100">
                    {filteredParts.length === 0 ? (
                        <p className="py-10 text-center text-gray-400 text-sm">No hay repuestos con estos filtros{searchTerm ? ` para "${searchTerm}"` : ''}</p>
                    ) : filteredParts.map(part => {
                        const st = Number(localStocks[part.Modified] || 0)
                        const mn = Number(part.Minimo || 0)
                        const mx = Number(campo(part, 'Maximo')) || 0
                        const color = st > mn ? 'text-green-700 border-green-200 bg-green-50' : st === mn && mn !== 0 ? 'text-amber-600 border-amber-200 bg-amber-50' : st < mn ? 'text-red-600 border-red-200 bg-red-50' : 'text-gray-900 border-gray-200 bg-white'
                        const l = maquinasDe(part)
                        const pedir = porPedir(st, mn, mx)
                        return (
                            <button key={`m_${part.Modified}`} type="button" onClick={() => setDetalle(part)} className="w-full text-left px-3 py-2.5 flex gap-3 active:bg-indigo-50/40">
                                {part.Imagen
                                    // eslint-disable-next-line @next/next/no-img-element
                                    ? <img src={`https://vuiuorjzonpyobpelyld.supabase.co/storage/v1/object/public/Repuestos/${encodeURIComponent(part.Imagen)}`} alt="" loading="lazy" className="w-14 h-14 rounded-full object-cover border border-gray-200 shrink-0 bg-gray-50" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
                                    : <div className="w-14 h-14 rounded-full bg-gray-50 border border-gray-200 shrink-0" />}
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold text-gray-900 leading-snug">{part.Descripcion}</p>
                                    {texto(part['Sku/Modelo']) && <p className="text-[10px] font-mono text-gray-400">{part['Sku/Modelo']}</p>}
                                    <p className="text-[11px] mt-0.5 flex flex-wrap gap-x-2 text-slate-600">
                                        <span className="font-semibold text-[#324354]">{l.length ? etiquetaMaquina(l[0]) + (l.length > 1 ? ` +${l.length - 1}` : '') : (part.Maquina || '—')}</span>
                                        {texto(part.Proveedor) && <span>{texto(part.Proveedor)}</span>}
                                        <span className="font-bold text-indigo-500">{part.Ubicación || '-'}</span>
                                    </p>
                                </div>
                                <div className="shrink-0 flex flex-col items-end gap-1">
                                    <span className={`min-w-[44px] text-center px-2 py-1 rounded-lg border text-sm font-black ${color}`}>{localStocks[part.Modified] || '0'}</span>
                                    <span className="text-[10px] text-gray-500 font-bold whitespace-nowrap">{mn || 0} – {mx || '—'}</span>
                                    {pedir > 0 && <span className="px-1.5 py-0.5 rounded-md bg-red-50 text-red-700 text-[10px] font-black border border-red-200">Pedir {pedir}</span>}
                                </div>
                            </button>
                        )
                    })}
                </div>
                <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-[#324354]">
                            <tr>
                                <th className="px-1.5 py-2.5 text-center text-[10px] font-bold text-white uppercase tracking-wider">Img</th>
                                <th className="px-2 py-2 text-left w-[32%] min-w-[300px]">{encabezado('desc')}</th>
                                <th className="px-2 py-2 text-left ">{encabezado('maquina')}</th>
                                <th className="px-2 py-2 text-left ">{encabezado('prov')}</th>
                                <th className="px-1.5 py-2 text-center ">{encabezado('stock')}</th>
                                <th className="px-1.5 py-2 text-center ">{encabezado('min')}</th>
                                <th className="px-1.5 py-2 text-center ">{encabezado('max')}</th>
                                <th className="px-1.5 py-2 text-center ">{encabezado('pedir')}</th>
                                <th className="px-2 py-2 text-left w-[1%] whitespace-nowrap">{encabezado('ubic')}</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-50">
                            {filteredParts.length > 0 ? (
                                filteredParts.map((part) => {
                                    const currentStock = Number(localStocks[part.Modified] || 0)
                                    const minStock = Number(part.Minimo || 0)

                                    let stockColorClass = 'text-gray-900 border-gray-200 focus:ring-indigo-500'
                                    if (currentStock > minStock) {
                                        stockColorClass = 'text-green-700 border-green-200 bg-green-50 focus:ring-green-500'
                                    } else if (currentStock === minStock && minStock !== 0) {
                                        stockColorClass = 'text-amber-600 border-amber-200 bg-amber-50 focus:ring-amber-500'
                                    } else if (currentStock < minStock) {
                                        stockColorClass = 'text-red-600 border-red-200 bg-red-50 focus:ring-red-500'
                                    }

                                    const isUpdating = updatingId === part.Modified.toString()
                                    const isSuccess = successId === part.Modified.toString()

                                    return (
                                        <tr key={part.Modified} onClick={() => setDetalle(part)} title="Clic para ver el detalle del repuesto" className="cursor-pointer hover:bg-indigo-50/40 transition-colors border-b border-gray-100 last:border-0">
                                            <td className="px-1.5 py-1.5 whitespace-nowrap text-center">
                                                {part.Imagen ? (
                                                    <a href={`https://vuiuorjzonpyobpelyld.supabase.co/storage/v1/object/public/Repuestos/${encodeURIComponent(part.Imagen)}`} target="_blank" rel="noopener noreferrer" onClick={e => e.preventDefault()}>
                                                        <img 
                                                            src={`https://vuiuorjzonpyobpelyld.supabase.co/storage/v1/object/public/Repuestos/${encodeURIComponent(part.Imagen)}`} 
                                                            alt=""
                                                            onError={e => { const i = e.currentTarget; i.onerror = null; i.src = "data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2764%27 height=%2764%27><rect width=%2764%27 height=%2764%27 fill=%27%23f1f5f9%27/></svg>"; i.title = "La imagen no se encontró en el almacenamiento" }}
                                                            className="w-20 h-20 object-cover rounded-full ring-2 ring-white border border-gray-200 inline-block shadow-md hover:scale-[1.8] hover:relative hover:z-20 transition-transform bg-white"
                                                            loading="lazy"
                                                        />
                                                    </a>
                                                ) : (
                                                    <div className="w-20 h-20 bg-gray-50 rounded-full border border-gray-200 mx-auto flex items-center justify-center text-[9px] text-gray-400 font-bold uppercase">
                                                        Sin
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-2 py-1.5">
                                                <div className="text-xs font-bold text-gray-900 max-w-[480px] whitespace-normal break-words leading-snug hover:text-indigo-600 hover:underline">{part.Descripcion}</div>
                                                {texto(part['Sku/Modelo']) && <div className="text-[10px] font-mono text-gray-400">{part['Sku/Modelo']}</div>}
                                            </td>
                                            <td className="px-2 py-1.5">
                                                {(() => {
                                                    const l = maquinasDe(part)
                                                    if (!l.length) return <span className="inline-block max-w-[150px] whitespace-normal break-words leading-tight align-middle px-1.5 py-0.5 bg-gray-50 text-gray-400 rounded text-[9px] font-bold border border-dashed border-gray-200 uppercase" title={`${part.Maquina || ''} (sin máquina del catálogo asignada)`}>{part.Maquina}</span>
                                                    return (
                                                        <span className="inline-flex flex-wrap items-center gap-1" title={l.map(etiquetaMaquina).join('\n')}>
                                                            <span className="max-w-[160px] whitespace-normal break-words leading-tight px-1.5 py-0.5 bg-[#324354]/10 text-[#324354] rounded text-[9px] font-black uppercase">{etiquetaMaquina(l[0])}</span>
                                                            {l.length > 1 && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-black">+{l.length - 1}</span>}
                                                        </span>
                                                    )
                                                })()}
                                            </td>
                                            <td className="px-2 py-1.5 text-[11px] font-semibold text-gray-600 max-w-[130px] whitespace-normal break-words leading-tight" title={texto(part.Proveedor)}>{texto(part.Proveedor) || '—'}</td>
                                            <td className="px-1.5 py-1.5 whitespace-nowrap text-center">
                                                <div className="relative inline-block group" onClick={e => e.stopPropagation()}>
                                                    <InputNumero
                                                        type="number"
                                                        value={localStocks[part.Modified] || ''}
                                                        disabled={isUpdating}
                                                        onChange={(e) => setLocalStocks(prev => ({ ...prev, [part.Modified]: e.target.value }))}
                                                        onBlur={(e) => {
                                                            const original = parts.find(p => p.Modified === part.Modified)?.['Stock actual']
                                                            const anterior = Number(original || 0)
                                                            const nuevo = Number(e.target.value)
                                                            if (e.target.value === '' || isNaN(nuevo) || nuevo < 0) {
                                                                setLocalStocks(prev => ({ ...prev, [part.Modified]: original || '0' }))
                                                                return
                                                            }
                                                            // Sin cambio real: nada que confirmar
                                                            if (nuevo === anterior) return
                                                            setPendiente({ part, anterior, nuevo })
                                                        }}
                                                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                                                        className={`w-16 px-1.5 py-1 text-center text-sm font-black rounded-lg border transition-all focus:outline-none focus:ring-2 ${stockColorClass} ${isUpdating ? 'opacity-50 animate-pulse' : ''} ${isSuccess ? 'ring-2 ring-green-500 border-green-500 bg-green-50' : ''
                                                            } hover:border-indigo-300 shadow-sm`}
                                                    />
                                                    {isSuccess && (
                                                        <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-green-500 text-white text-[10px] px-2 py-0.5 rounded-md animate-bounce">
                                                            ¡Guardado!
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-1.5 py-1.5 whitespace-nowrap text-center">
                                                <span className="text-[11px] font-bold text-gray-500">{part.Minimo || '0'}</span>
                                            </td>
                                            <td className="px-1.5 py-1.5 whitespace-nowrap text-center">
                                                <span className="text-[11px] font-bold text-gray-500">{texto(campo(part, 'Maximo')) || '—'}</span>
                                            </td>
                                            <td className="px-1.5 py-1.5 whitespace-nowrap text-center">
                                                {(() => { const n = porPedir(currentStock, minStock, Number(campo(part, 'Maximo')) || 0); return n > 0 ? <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 text-[11px] font-black border border-red-200">{n}</span> : <span className="text-[11px] text-gray-300">—</span> })()}
                                            </td>
                                            <td className="px-2 py-1.5 whitespace-nowrap">
                                                <div className="text-[11px] font-bold text-indigo-500">{part.Ubicación || '-'}</div>
                                            </td>
                                        </tr>
                                    )
                                })
                            ) : (
                                <tr>
                                    <td colSpan={9} className="px-6 py-20 text-center text-gray-400 font-medium">
                                        No hay repuestos con estos filtros{searchTerm ? ` para "${searchTerm}"` : ''}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {creando && (
                <NuevoRepuestoModal siguienteId={Math.max(0, ...parts.map(p => Number(p.Modified) || 0)) + 1} usuario={usuario}
                    onClose={() => setCreando(false)}
                    onCreado={fila => {
                        setParts(prev => [...prev, fila as SparePart])
                        setLocalStocks(prev => ({ ...prev, [fila.Modified]: fila['Stock actual'] }))
                        setCreando(false)
                        setDetalle(fila as SparePart)   // abre su ficha para asignar máquinas
                    }} />
            )}
            {pendiente && (
                <ConfirmarMovimiento descripcion={pendiente.part.Descripcion} anterior={pendiente.anterior} nuevo={pendiente.nuevo}
                    onCancelar={() => { setLocalStocks(prev => ({ ...prev, [pendiente.part.Modified]: String(pendiente.anterior) })); setPendiente(null) }}
                    onConfirmar={(tipo, referencia) => {
                        const p = pendiente; setPendiente(null)
                        handleStockUpdate(p.part.Modified, String(p.nuevo), { anterior: p.anterior, tipo, referencia })
                    }} />
            )}
            {detalle && (
                <DetalleRepuesto repuestoId={detalle.Modified} repuesto={detalle}
                    maquinasAsignadas={maquinasDe(detalle)} catalogo={maquinasCatalogo as MaquinaCat[]} puedeAsignar={puedeAsignarMaquinas}
                    onAsignarMaquina={id => asignarMaquina(Number(detalle.Modified), id)} onQuitarMaquina={id => quitarMaquina(Number(detalle.Modified), id)} onEliminar={() => eliminarRepuesto(detalle)} onGuardar={(cambios, foto) => guardarRepuesto(detalle, cambios, foto)} stock={localStocks[detalle.Modified] ?? detalle['Stock actual']} campo={n => campo(detalle, n)} onClose={() => setDetalle(null)}
                    onCambiarStock={nuevo => { const anterior = Number(localStocks[detalle.Modified] ?? detalle['Stock actual'] ?? 0); if (nuevo !== anterior) setPendiente({ part: detalle, anterior, nuevo }) }} />
            )}
        </div>
    )
}
