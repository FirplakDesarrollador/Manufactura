'use client'

import { moldeDeOtraReferencia, moldeMismaReferencia } from '@/lib/fibra/moldesOrden'
import React, { useState, useEffect, useMemo } from 'react'
import { OrdenFabricacion, Molde, RegistroTrazabilidad } from '@/types/pintura'
import { getOrdenesFabricacion, getMoldesDisponibles, registrarPintura, getRegistrosTrazabilidad, getAllMoldes, getRegistrosTrazabilidadHoy, serialConT, limiteDesmanchado, puedePintarMolde } from '@/lib/supabase/queries/pintura'
import { diaLocal } from '@/lib/utils/date'
import AlertaKilosMs from '@/components/marmol/AlertaKilosMs'
import OrdenCard from './OrdenCard'
import MoldSelector from './MoldSelector'
import { Search, X, Calendar, History, ClipboardList } from 'lucide-react'
import HistorySection from './HistorySection'
import ModalBuscarMolde from './ModalBuscarMolde'



interface PinturaModuleProps {
    userEmail: string
}

export default function PinturaModule({ userEmail }: PinturaModuleProps) {
    // State management
    const [ordenes, setOrdenes] = useState<OrdenFabricacion[]>([])
    const [trazabilidad, setTrazabilidad] = useState<RegistroTrazabilidad[]>([])
    const [loading, setLoading] = useState(true)
    const [searchText, setSearchText] = useState('')
    const [selectedDate, setSelectedDate] = useState<string>('')
    const [selectedOrden, setSelectedOrden] = useState<OrdenFabricacion | null>(null)
    const [selectedLinea, setSelectedLinea] = useState<string>('')
    const [allMoldes, setAllMoldes] = useState<Molde[]>([])
    const [moldesDisponibles, setMoldesDisponibles] = useState<Molde[]>([])
    const [debugInfo, setDebugInfo] = useState<string>('')
    const [selectedMolde, setSelectedMolde] = useState<Molde | null>(null)
    const [moldSearchText, setMoldSearchText] = useState('')
    const [isMoldDropdownOpen, setIsMoldDropdownOpen] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [view, setView] = useState<'report' | 'history'>('report')
    const [isMoldModalOpen, setIsMoldModalOpen] = useState(false)
    const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null)



    const loadOrdenes = React.useCallback(async () => {
        setLoading(true)
        try {
            const [ordenesData, trazaData, moldesData] = await Promise.all([
                getOrdenesFabricacion(),
                getRegistrosTrazabilidadHoy(), // Usar hoy para métricas rápidas
                getAllMoldes()
            ])
            setOrdenes(ordenesData)
            setTrazabilidad(trazaData)
            setAllMoldes(moldesData)
        } catch (error) {
            console.error('Supabase error en registrarPintura:', error)
            throw error
        } finally {
            setLoading(false)
        }
    }, [])

    const loadMoldes = React.useCallback(async (moldeSku: string) => {
        try {
            const data = await getMoldesDisponibles(moldeSku)
            setMoldesDisponibles(data)
        } catch (error) {
            console.error('Error loading moldes:', error)
        }
    }, [])

    // Load ordenes on mount
    useEffect(() => {
        loadOrdenes()
    }, [loadOrdenes])

    // Auto-hide notification
    useEffect(() => {
        if (notification) {
            const timer = setTimeout(() => setNotification(null), 5000)
            return () => clearTimeout(timer)
        }
    }, [notification])

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (isMoldDropdownOpen && !(event.target as Element).closest('.relative')) {
                setIsMoldDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [isMoldDropdownOpen])

    // Load moldes when orden is selected
    useEffect(() => {
        if (selectedOrden) {
            const sku = (selectedOrden.molde_sku || selectedOrden.producto_sku || selectedOrden.sku || '').trim().toLowerCase()
            const targetDesc = (selectedOrden.molde_descripcion || selectedOrden.producto_descripcion || '').trim().toLowerCase()

            // Extract numeric code from PMOL02-0087-000-0000 -> "87", PMOL02-0237-000-0000 -> "237"
            let codeMatch = sku.match(/PMOL\d*-(\d+)/i) || (selectedOrden.molde_sku ? selectedOrden.molde_sku.match(/PMOL\d*-(\d+)/i) : null)
            const targetCode = codeMatch ? codeMatch[1].replace(/^0+/, '') : ''

            // 1) Moldes del tipo de molde de la orden (orden.molde_id = tipos_moldes.id, o el mismo SKU de molde).
            //    Si el tipo tiene moldes, SOLO esos: la comparación por palabras traía moldes de otras referencias
            //    (ej. "MOLDE LAVARROPAS" para cualquier lavarropas).
            const tipoOrden = Number((selectedOrden as any).molde_id) || null
            const skuMolde = (selectedOrden.molde_sku || '').trim().toLowerCase()
            // Sin los moldes cuyo nombre es de otra referencia (asignados por error al tipo)
            const soloTipo = allMoldes.filter(m => !serialConT(m.serial) && !moldeDeOtraReferencia(m) && (
                (tipoOrden != null && Number((m as any).tipo_molde_id) === tipoOrden) ||
                (!!skuMolde && (m.molde_sku || (m as any).tipo_molde_sku || '').trim().toLowerCase() === skuMolde)))
            // Más los de la misma referencia que quedaron en otro tipo (ej. Doha Brillante en una orden con tipo Doha Soft Mate)
            const delTipo = soloTipo.length === 0 ? soloTipo : allMoldes.filter(m => soloTipo.includes(m) || (!serialConT(m.serial) && moldeMismaReferencia(m, selectedOrden)))

            // 2) Respaldo (referencias sin tipo de molde asignado): SKU, prefijo del serial y palabras de la descripción
            // Disponibles, y los Por desmanchar mientras les quede su única vuelta extra (puedePintarMolde)
            const available = (delTipo.length > 0 ? delTipo.filter(m => puedePintarMolde(m).ok) : allMoldes
                .filter(m => {
                    if (!puedePintarMolde(m).ok || serialConT(m.serial)) return false

                    const mSku = (m.molde_sku || (m as any).tipo_molde_sku || '').trim().toLowerCase()
                    const mSerial = (m.serial || '').trim().toLowerCase()
                    const mDesc = (m.molde_descripcion || (m as any).nombre_articulo || '').trim().toLowerCase()

                    // 1. Exact SKU / Serial match
                    if (sku && (mSku === sku || mSerial === sku)) return true

                    // 2. Serial code prefix match (e.g. "0087-10" matches targetCode "87" or "0087", "237-01" matches "237")
                    if (targetCode) {
                        const serialPrefix = mSerial.split('-')[0].replace(/^0+/, '')
                        if (serialPrefix === targetCode) return true
                    }

                    // 3. Description keyword match (bidireccional para soportar referencias nuevas con variantes comerciales)
                    if (targetDesc && mDesc) {
                        const targetKeywords = targetDesc
                            .replace(/molde|blanco|brillante|mate|con|flauta|solo|fregadero|granito|perla|para|sin/gi, '')
                            .split(/\s+/)
                            .filter(w => w.length > 2)

                        const mKeywords = mDesc
                            .replace(/molde|nuevo/gi, '')
                            .split(/\s+/)
                            .filter(w => w.length > 2)

                        // Si las palabras clave del molde están contenidas en la descripción del producto (ej: "lavarropas", "versa", "40x50")
                        if (mKeywords.length > 0 && mKeywords.every(kw => targetDesc.includes(kw))) {
                            return true
                        }

                        // O si las palabras del producto están contenidas en el molde
                        if (targetKeywords.length > 0 && targetKeywords.every(kw => mDesc.includes(kw))) {
                            return true
                        }
                    }

                    return false
                }))
                .sort((a, b) => a.vueltas_actuales - b.vueltas_actuales)

            setMoldesDisponibles(available)
            setSelectedMolde(null)

            if (available.length === 0) {
                setDebugInfo(`No se encontraron moldes Disponibles para la orden: "${sku}" (${selectedOrden.molde_descripcion || selectedOrden.producto_descripcion})`)
            } else {
                setDebugInfo('')
            }
        } else {
            setMoldesDisponibles([])
            setSelectedMolde(null)
            setDebugInfo('')
        }
    }, [selectedOrden, allMoldes])

    // Base filter for metrics (matches Administration)
    const baseFilteredOrdenes = useMemo(() => {
        const search = (searchText || '').toLowerCase()
        return ordenes.filter((orden) => {
            const matchesSearch = !search ||
                (orden.producto_descripcion || '').toLowerCase().includes(search) ||
                (orden.orden_fabricacion || '').toLowerCase().includes(search) ||
                (orden.pedido || '').toLowerCase().includes(search) ||
                (orden.molde_descripcion || '').toLowerCase().includes(search) ||
                (orden.producto_sku || '').toLowerCase().includes(search) ||
                (orden.molde_sku || '').toLowerCase().includes(search) ||
                (orden.cliente || '').toLowerCase().includes(search)

            const matchesDate = !selectedDate ||
                (orden.fecha_ideal_produccion &&
                    orden.fecha_ideal_produccion.includes(selectedDate))

            return matchesSearch && matchesDate
        })
    }, [ordenes, searchText, selectedDate])

    // Filter and sort ordenes based on search and date (Safe from null/undefined)
    const filteredOrdenes = useMemo(() => {
        const filtered = baseFilteredOrdenes.filter((orden) => {
            // En Pintura, solo mostramos lo que realmente tiene piezas pendientes por iniciar
            const hasProgramado = (orden.programado || 0) > 0
            return hasProgramado
        })

        return filtered.sort((a, b) => {
            const dateAStr = a.fecha_ideal_produccion || a.fecha_entrega_estimada
            const dateBStr = b.fecha_ideal_produccion || b.fecha_entrega_estimada
            const dateA = dateAStr ? new Date(dateAStr).getTime() : Infinity
            const dateB = dateBStr ? new Date(dateBStr).getTime() : Infinity
            const valA = isNaN(dateA) ? Infinity : dateA
            const valB = isNaN(dateB) ? Infinity : dateB
            return valA - valB
        })
    }, [ordenes, searchText, selectedDate])

    // Calculate metrics to match reference app (FlutterFlow)
    const metrics = useMemo(() => {
        const today = diaLocal()

        // 1. Quantity & Programmed (Totals for all filtered orders)
        const totalCantidad = baseFilteredOrdenes.reduce((sum, o) => sum + Math.max(0, o.cantidad_programada || o.cantidad || 0), 0)
        const totalProgramado = baseFilteredOrdenes.reduce((sum, o) => sum + Math.max(0, o.programado || 0), 0)

        // 2. Daily Production (From traceability)
        // We look for everything processed today in any stage
        const recordsToday = trazabilidad.filter(t => {
            const vDate = diaLocal(t.vaciado_fecha || t.fecha_vaciado || null)
            const pDate = diaLocal(t.pintura_fecha || null)
            const aDate = diaLocal(t.acabado_fecha || null)
            const dDate = diaLocal(t.digitado_fecha || null)
            
            return vDate === today || pDate === today || aDate === today || dDate === today
        })

        const vaciadoToday = trazabilidad.filter(t => {
            const vDate = diaLocal(t.vaciado_fecha || t.fecha_vaciado || null)
            return vDate === today
        })

        const pinturaToday = trazabilidad.filter(t => {
            const pDate = diaLocal(t.pintura_fecha || null)
            return pDate === today
        })

        const acabadoToday = trazabilidad.filter(t => {
            const aDate = diaLocal(t.acabado_fecha || null)
            return aDate === today
        })
        // Kilograms: Current Transito + Cedi Today (Matches FF logic for 3407.8kg)
        const transitoTotal = trazabilidad.filter(t => t.estado === 'Transito')
        const cediToday = trazabilidad.filter(t => diaLocal(t.cedi_fecha || null) === today)
        
        const totalKilos = [...transitoTotal, ...cediToday]
            .reduce((acc, t) => acc + (Number(t.kilos_vaciados) || 0), 0)

        // Derive transito from filtered orders so it respects the search filter exactly
        const transitoFiltered = baseFilteredOrdenes.reduce((sum, o) => sum + Math.max(0, o.transito || 0), 0)

        return {
            cantidad: totalCantidad,
            programado: totalProgramado,
            pintura: pinturaToday.length,
            desgelcada: 0,
            vaciado: vaciadoToday.length,
            acabado: acabadoToday.length,
            saldo: baseFilteredOrdenes.reduce((sum, o) => sum + Math.max(0, o.saldo || 0), 0),
            digitado: trazabilidad.filter(t => t.estado === 'Digitado').length,
            transito: transitoFiltered,
            cedi: cediToday.length,
            kilogramos: parseFloat(totalKilos.toFixed(1))
        }
    }, [baseFilteredOrdenes, trazabilidad])

    const handleClearFilters = () => {
        setSearchText('')
        setSelectedDate('')
    }

    // Límite de desmanchado (Vueltas_Desmanchado): con vueltas >= límite el molde sale solo a "Por desmanchar"
    const getLimiteMolde = limiteDesmanchado;

    const checkMantenimiento = (molde: Molde) => {
        const limite = getLimiteMolde(molde);
        const threshold = limite > 0 ? limite - 1 : 0;

        if (threshold > 0 && molde.vueltas_actuales >= threshold) {
            const isNew = ((molde as any).vueltas_mtto_atipicas ?? molde.vueltas_mto_atipicas) === 1;
            const title = isNew ? '🆕 Molde nuevo 🆕' : '⚠️ Molde para desmanchar ⚠️';
            const v = molde.vueltas_actuales || 0;
            const message = isNew
                ? `El ${molde.molde_descripcion} # ${molde.serial} Se debe encerar en el puesto`
                : v >= limite
                    // Ya cumplió sus vueltas (Por desmanchar): esta es su única vuelta extra
                    ? `El ${molde.molde_descripcion} # ${molde.serial} YA CUMPLIÓ sus ${limite} vueltas y está POR DESMANCHAR.\n\n` +
                      `Solo se permite 1 vuelta más (quedaría en ${v + 1}). Después el molde queda BLOQUEADO y debe salir a desmanchar.`
                    // Con esta pieza completa sus vueltas: sale a desmanchar cuando se libere (al desmoldar)
                    : `El ${molde.molde_descripcion} # ${molde.serial} lleva ${v} de ${limite} vueltas: con esta pieza completa sus vueltas.\n\n` +
                      `Al desmoldar queda POR DESMANCHAR (se permite 1 vuelta más antes de bloquearlo).`;

            alert(`${title}\n\n${message}`);
            return true;
        }
        return false;
    };

    const handleSubmit = async () => {
        // 1. Validaciones previas
        if (!selectedOrden) {
            alert('Error: Debe seleccionar una Orden de Fabricación.')
            return
        }
        if (!selectedLinea) {
            alert('Error: Debe seleccionar una Línea.')
            return
        }
        if (!selectedMolde) {
            alert('Error: Debe seleccionar un Molde.')
            return
        }
        const sumEtapas = (selectedOrden.pintura || 0) +
            (selectedOrden.pulido || 0) +
            (selectedOrden.reparacion || 0) +
            (selectedOrden.saldo || 0) +
            (selectedOrden.empaque || 0) +
            (selectedOrden.transito || 0) +
            (selectedOrden.vaciado || 0) +
            (selectedOrden.estanteria || 0) +
            (selectedOrden.acabado || 0) +
            (selectedOrden.reparacion_larga || 0) +
            (selectedOrden.digitado || 0) +
            (selectedOrden.cedi || 0)
        const cantidadMax = Math.max(0, selectedOrden.cantidad || selectedOrden.cantidad_programada || 0)

        if (cantidadMax > 0 && sumEtapas >= cantidadMax) {
            alert(`Acción bloqueada: La sumatoria de piezas en etapas (${sumEtapas}) de la orden ${selectedOrden.orden_fabricacion} ya alcanzó la cantidad máxima permitida (${cantidadMax}).`)
            return
        }

        // Molde que ya cumplió sus vueltas: bloqueado si ya usó la vuelta extra; si no, confirmar la última vuelta
        const permiso = puedePintarMolde(selectedMolde)
        if (!permiso.ok) {
            alert(`⛔ Molde bloqueado ⛔\n\n${permiso.motivo || 'Este molde no se puede usar.'}`)
            return
        }
        if (permiso.ultima && !confirm(
            `⚠️ ÚLTIMA VUELTA DEL MOLDE ${selectedMolde.serial} ⚠️\n\n` +
            `Ya cumplió sus ${permiso.limite} vueltas y está por desmanchar. Esta es la única vuelta extra permitida: ` +
            `después el molde queda BLOQUEADO y debe salir a desmanchar.\n\n¿Registrar de todas formas?`)) return

        setSubmitting(true)
        try {
            // 2. Proceso de registro (verificado en el backend)
            const registro = await registrarPintura({
                orden_fabricacion_id: selectedOrden.id,
                molde_id: selectedMolde.id,
                linea: selectedLinea,
                usuario_email: userEmail
            })
            if (registro.aviso_molde) alert(`⚠️ Molde para desmanchar ⚠️\n\n${registro.aviso_molde}`)

            if (registro.aviso_kilos) alert(`⚠️ Pieza sin peso ⚠️\n\n${registro.aviso_kilos}`)

            // 3. Éxito: Notificación, Limpiar campos, Invalidar caché (recargar data)
            setNotification({ message: '¡Registro creado exitosamente!', type: 'success' })
            
            // Actualizar localmente la orden para prevenir spam rápido
            setSelectedOrden(prev => prev ? { ...prev, programado: (prev.programado || 0) - 1 } : null)
            
            // Limpia los campos del formulario (mantiene orden y línea seleccionadas para agilizar procesos)
            setSelectedMolde(null)

            // Recargar datos para actualizar métricas y caché
            loadOrdenes()
        } catch (error: any) {
            console.error('Error detallado registrando pintura:', error)
            const detail = error.message || 'Error desconocido en el servidor'
            // Diálogo de error con el detalle específico del fallo
            alert(`Error al registrar pintura: ${detail}`)
            setNotification({ message: `Fallo: ${detail}`, type: 'error' })
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="h-full flex flex-col bg-slate-50/30 overflow-hidden">
            {/* Summary Cards */}
            <div className="p-4 bg-white border-b border-slate-200">
                <div className="flex flex-nowrap gap-3 overflow-x-auto pb-2 no-scrollbar">
                    <StatCard label="Cantidad" value={metrics.cantidad} color="bg-blue-50 text-blue-600" />
                    <StatCard label="Programado" value={metrics.programado} color="bg-indigo-50 text-indigo-600" />
                    <StatCard label="Pintura Hoy" value={metrics.pintura} color="bg-orange-50 text-orange-600" />
                    <StatCard label="Desgelcada" value={metrics.desgelcada} color="bg-yellow-50 text-yellow-600" />
                    <StatCard label="Vaciado Hoy" value={metrics.vaciado} color="bg-emerald-50 text-emerald-600" />
                    <StatCard label="Acabado Hoy" value={metrics.acabado} color="bg-purple-50 text-purple-600" />
                    <StatCard label="Saldo" value={metrics.saldo} color="bg-rose-50 text-rose-600" />
                    <StatCard label="Digitado" value={metrics.digitado} color="bg-slate-50 text-slate-600" />
                    <StatCard label="Transito" value={metrics.transito} color="bg-amber-50 text-amber-600" />
                    <StatCard label="Cedi Hoy" value={metrics.cedi} color="bg-green-50 text-green-600" />
                    <div className="flex items-center gap-1">
                        <StatCard label="Kg Hoy" value={metrics.kilogramos.toFixed(1)} color="bg-blue-600 text-white" />
                        <AlertaKilosMs version={metrics.kilogramos} />
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="p-4 bg-white border-b border-slate-200 shadow-sm">
                <div className="max-w-7xl mx-auto flex flex-wrap items-end gap-4">
                    <div className="flex-1 min-w-[300px]">
                        <label className="text-[10px] font-black text-cyan-600 uppercase mb-1 block">Búsqueda Global</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                            <input
                                type="text"
                                placeholder="Producto / OF / Pedido / ..."
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-sm outline-none focus:ring-2 focus:ring-cyan-500"
                            />
                        </div>
                    </div>

                    <div className="w-48">
                        <label className="text-[10px] font-black text-cyan-600 uppercase mb-1 block">Filtrar Fecha</label>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                            <input
                                type="date"
                                value={selectedDate || ''}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-sm outline-none focus:ring-2 focus:ring-cyan-500"
                            />
                        </div>
                    </div>

                    <button
                        onClick={handleClearFilters}
                        className="p-2.5 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors shadow-sm"
                        title="Limpiar filtros"
                    >
                        <X size={20} />
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 overflow-y-auto p-4">
                {view === 'history' ? (
                    <HistorySection />
                ) : (
                    <div className="space-y-2">
                        <div className="text-cyan-600 text-xs font-bold mb-2 uppercase">
                            Ordenes encontradas: {filteredOrdenes.length}
                        </div>

                        {loading ? (
                            <div className="text-center py-8 text-gray-500">Cargando órdenes...</div>
                        ) : filteredOrdenes.length === 0 ? (
                            <div className="text-center py-8 text-gray-500">No se encontraron órdenes</div>
                        ) : (
                            filteredOrdenes.map((orden) => (
                                <OrdenCard
                                    key={orden.id}
                                    orden={orden}
                                    isActive={selectedOrden?.id === orden.id}
                                    onClick={() => setSelectedOrden(orden)}
                                    moldes={allMoldes}
                                />
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Bottom Action Bar */}
            <div className="bg-gray-50 p-4 border-t border-gray-200">
                <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-end w-full">
                    <div className="flex flex-col sm:flex-row gap-4 flex-1">
                        {/* Line Selector */}
                        <div className="w-full sm:w-1/2">
                            <label className="md:hidden text-xs font-bold text-cyan-600 uppercase mb-1">Línea</label>
                            <select
                                value={selectedLinea}
                                onChange={(e) => setSelectedLinea(e.target.value)}
                                className="w-full px-4 py-3 bg-white text-gray-900 font-bold border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none shadow-sm"
                            >
                                <option value="">Elija linea</option>
                                <option value="Linea 1">Línea 1</option>
                                <option value="Linea 2">Línea 2</option>
                                <option value="Linea 3">Línea 3</option>
                            </select>
                        </div>

                        {/* Mold Selector with Search */}
                        <div className="w-full sm:w-1/2">
                            <label className="md:hidden text-xs font-bold text-cyan-600 uppercase mb-1">Molde</label>
                            <div className="relative">
                                <div 
                                    onClick={() => !(!selectedOrden || !selectedLinea) && setIsMoldDropdownOpen(!isMoldDropdownOpen)}
                                    className={`w-full px-4 py-3 bg-white text-gray-900 font-bold border border-gray-300 rounded-lg cursor-pointer flex justify-between items-center shadow-sm transition-all
                                        ${!selectedOrden || !selectedLinea ? 'opacity-50 cursor-not-allowed bg-gray-50 border-dashed' : 'hover:border-cyan-500 focus:ring-2 focus:ring-cyan-500'}
                                    `}
                                >
                                    <span className={selectedMolde ? 'text-gray-900' : 'text-gray-400'}>
                                        {selectedMolde 
                                            ? `${selectedMolde.serial} · ${selectedMolde.vueltas_actuales} ${selectedMolde.vueltas_actuales === 1 ? 'vuelta' : 'vueltas'}` 
                                            : !selectedOrden ? '← Seleccione orden' : 'Elija el molde'}
                                    </span>
                                    <Search size={18} className="text-gray-400" />
                                </div>

                                {isMoldDropdownOpen && (
                                    <div className="absolute bottom-full mb-2 w-full min-w-[320px] bg-white border border-gray-200 rounded-xl shadow-2xl z-50 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                        <div className="p-2 border-b border-gray-100 bg-gray-50">
                                            <input
                                                type="text"
                                                autoFocus
                                                placeholder="Buscar molde por serial..."
                                                value={moldSearchText}
                                                onChange={(e) => setMoldSearchText(e.target.value)}
                                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-cyan-500 font-medium"
                                            />
                                        </div>
                                        {/* Encabezado con columna explícita de Vueltas */}
                                        <div className="grid grid-cols-[1fr_auto] gap-2 px-4 py-2 bg-gray-100/80 border-b border-gray-200 text-[11px] font-black uppercase text-gray-500 tracking-wider">
                                            <span>Molde / Serial</span>
                                            <span className="text-right">Vueltas del Molde</span>
                                        </div>
                                        <div className="max-h-[220px] overflow-y-auto divide-y divide-gray-50">
                                            {moldesDisponibles
                                                .filter(m => m.serial.toLowerCase().includes(moldSearchText.toLowerCase()))
                                                .length === 0 ? (
                                                    <div className="px-4 py-6 text-center text-xs text-gray-400 font-medium">
                                                        No se encontraron moldes disponibles
                                                    </div>
                                                ) : (
                                                    moldesDisponibles
                                                        .filter(m => m.serial.toLowerCase().includes(moldSearchText.toLowerCase()))
                                                        .map((molde) => {
                                                            const limite = getLimiteMolde(molde);

                                                            // Semaforización de vueltas:
                                                            // - Rojo: se pasó de las vueltas de mantenimiento (vueltas_actuales >= limite)
                                                            // - Amarillo: ya está cerca al mantenimiento (faltan <= 2 vueltas o >= 85% del límite)
                                                            // - Azul: está bien usar el molde
                                                            const pasadoMtto = limite > 0 && molde.vueltas_actuales >= limite;
                                                            const cercaMtto = limite > 0 && !pasadoMtto && (
                                                                molde.vueltas_actuales >= (limite - 2) || (molde.vueltas_actuales / limite) >= 0.85
                                                            );

                                                            const badgeColor = pasadoMtto
                                                                ? 'bg-red-100 text-red-800 border-red-300'
                                                                : cercaMtto
                                                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                                                : 'bg-blue-100 text-blue-800 border-blue-300';

                                                            return (
                                                                <div
                                                                    key={molde.id}
                                                                    onClick={() => {
                                                                        setSelectedMolde(molde)
                                                                        checkMantenimiento(molde)
                                                                        setIsMoldDropdownOpen(false)
                                                                        setMoldSearchText('')
                                                                    }}
                                                                    className="px-4 py-2.5 hover:bg-cyan-50 cursor-pointer grid grid-cols-[1fr_auto] gap-3 items-center transition-colors group"
                                                                >
                                                                    <div className="min-w-0 flex flex-col">
                                                                        <span className="text-sm font-bold text-gray-900 group-hover:text-cyan-700 truncate">
                                                                            {molde.serial}
                                                                        </span>
                                                                        {molde.molde_descripcion && (
                                                                            <span className="text-[10px] text-gray-400 truncate leading-tight">
                                                                                {molde.molde_descripcion}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex flex-col items-end shrink-0">
                                                                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-black border ${badgeColor}`}>
                                                                            <span>{molde.vueltas_actuales}</span>
                                                                            <span className="font-semibold text-[10px]">
                                                                                {molde.vueltas_actuales === 1 ? 'vuelta' : 'vueltas'}
                                                                            </span>
                                                                        </span>
                                                                        <span className="text-[9px] font-semibold mt-0.5 flex items-center gap-1">
                                                                            {limite > 0 && (
                                                                                <span className="text-gray-400">límite: {limite}</span>
                                                                            )}
                                                                            {pasadoMtto && (
                                                                                <span className="text-red-600 font-bold">(Vencido)</span>
                                                                            )}
                                                                            {cercaMtto && (
                                                                                <span className="text-amber-600 font-bold">(Próximo)</span>
                                                                            )}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })
                                                )}
                                        </div>
                                    </div>
                                )}
                                
                                {debugInfo && (
                                    <div className="text-[10px] text-red-500 font-bold px-1 mt-1 animate-pulse">
                                        {debugInfo}
                                    </div>
                                )}
                                {selectedMolde && (() => {
                                    const lim = getLimiteMolde(selectedMolde);
                                    const pas = lim > 0 && selectedMolde.vueltas_actuales >= lim;
                                    const cer = lim > 0 && !pas && (
                                        selectedMolde.vueltas_actuales >= (lim - 2) || (selectedMolde.vueltas_actuales / lim) >= 0.85
                                    );
                                    const colorStyle = pas 
                                        ? 'bg-red-50 text-red-800 border-red-200' 
                                        : cer 
                                        ? 'bg-amber-50 text-amber-800 border-amber-200' 
                                        : 'bg-blue-50 text-blue-800 border-blue-200';
                                    const estadoTexto = pas 
                                        ? '🚨 Pasado de mantenimiento' 
                                        : cer 
                                        ? '⚠️ Cerca de mantenimiento' 
                                        : '✓ Bien para usar';

                                    return (
                                        <div className={`text-[11px] font-bold px-2.5 py-1 mt-1.5 rounded-lg border flex items-center justify-between ${colorStyle}`}>
                                            <span>Vueltas: {selectedMolde.vueltas_actuales} / {lim > 0 ? lim : 'Sin límite'}</span>
                                            <span>{estadoTexto}</span>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 flex-1 lg:flex-none">
                        {/* Submit Button */}
                        <button
                            onClick={handleSubmit}
                            disabled={!selectedOrden || !selectedLinea || !selectedMolde || submitting || (selectedOrden.programado || 0) <= 0}
                            className="flex-1 lg:min-w-[150px] py-3 bg-cyan-600 text-white rounded-lg font-bold text-lg hover:bg-cyan-700 transition-colors disabled:bg-gray-600 flex items-center justify-center gap-2"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                            {submitting ? 'Reg...' : 'Pintar'}
                        </button>

                        <div className="flex gap-2 w-full lg:w-auto">
                            {/* Moldes Info Button */}
                            <button
                                onClick={() => setIsMoldModalOpen(true)}
                                className="flex-1 lg:flex-none bg-white text-gray-900 font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 border border-gray-300 hover:bg-gray-50 shadow-sm transition-colors whitespace-nowrap"
                            >
                                <Search size={20} className="text-cyan-500" />
                                Moldes
                            </button>

                            {/* Registros / Volver Button */}
                            <button
                                onClick={() => setView(view === 'report' ? 'history' : 'report')}
                                className={`flex-1 lg:flex-none font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 border shadow-sm transition-colors whitespace-nowrap ${view === 'history'
                                    ? 'bg-cyan-600 text-white border-cyan-700 hover:bg-cyan-700'
                                    : 'bg-white text-gray-900 border-gray-300 hover:bg-gray-50'
                                    }`}
                            >
                                {view === 'history' ? (
                                    <>
                                        <ClipboardList size={20} />
                                        Reportar
                                    </>
                                ) : (
                                    <>
                                        <History size={20} className="text-cyan-500" />
                                        Registros
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Notification Snackbar */}
            {notification && (
                <div className={`fixed bottom-24 right-4 z-50 p-4 rounded-lg shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-bottom-4 duration-300 ${
                    notification.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
                }`}>
                    <div className="font-bold text-sm">
                        {notification.message}
                    </div>
                    <button onClick={() => setNotification(null)} className="p-1 hover:bg-black/10 rounded">
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Modals */}
            <ModalBuscarMolde
                isOpen={isMoldModalOpen}
                onClose={() => setIsMoldModalOpen(false)}
            />
        </div>
    )
}

function StatCard({ label, value, color }: { label: string, value: string | number, color: string }) {
    return (
        <div className={`shrink-0 p-3 rounded-xl border border-slate-100 shadow-sm min-w-[100px] flex flex-col items-center justify-center ${color}`}>
            <span className="text-[9px] font-black uppercase opacity-70 mb-1">{label}</span>
            <span className="text-sm font-black tracking-tight">{value}</span>
        </div>
    )
}
