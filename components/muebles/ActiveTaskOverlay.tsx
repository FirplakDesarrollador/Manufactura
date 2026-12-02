'use client'

import React, { useState, useEffect } from 'react'
import { Timer, CheckCircle2, AlertCircle, Loader2, Play, User, AlertTriangle, Layers, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { registrarTrazabilidadMueble, getComponentesByOF } from '@/lib/supabase/queries/muebles'
import { setTareaActiva } from '@/lib/supabase/queries/usuarios'
import { TareaMuebleActiva, TareaMuebleActivaOrden } from '@/types/muebles'
import ModalReportarDefectoMueble from './ModalReportarDefectoMueble'
import { toast } from 'sonner'
import InputNumero from '@/components/ui/InputNumero'

interface ActiveTaskOverlayProps {
    tarea: TareaMuebleActiva
    userEmail: string
    usuarioNombre: string
    onFinished: () => void
}

export default function ActiveTaskOverlay({ tarea, userEmail, usuarioNombre, onFinished }: ActiveTaskOverlayProps) {
    const [elapsedTime, setElapsedTime] = useState('')
    const [isFinishing, setIsFinishing] = useState(false)
    const [isDefectoModalOpen, setIsDefectoModalOpen] = useState(false)
    const [cantidades, setCantidades] = useState<Record<string, number>>({})
    const [loading, setLoading] = useState(false)
    const [despieceMap, setDespieceMap] = useState<Record<string, Array<{ sku: string; componente: string; cantidad: number }>>>({})
    const [cantidadesPorPieza, setCantidadesPorPieza] = useState<Record<string, Record<string, number>>>({})
    const [despieceVisible, setDespieceVisible] = useState<Record<string, boolean>>({})

    const taskOrders = React.useMemo<TareaMuebleActivaOrden[]>(() => {
        if (tarea.ordenes?.length) return tarea.ordenes
        return [{
            of: tarea.of,
            producto_descripcion: tarea.producto_descripcion,
            available: tarea.available
        }]
    }, [tarea])

    useEffect(() => {
        const initialQuantities = taskOrders.reduce<Record<string, number>>((acc, item) => {
            acc[item.of] = item.available && item.available > 0 ? 1 : 0
            return acc
        }, {})
        setCantidades(initialQuantities)
    }, [taskOrders])

    // Cargar despiece de cada OF (componentes de tipo pieza CMPD09)
    useEffect(() => {
        let isMounted = true
        async function loadDespieces() {
            const newMap: Record<string, Array<{ sku: string; componente: string; cantidad: number }>> = {}
            for (const item of taskOrders) {
                try {
                    const comps = await getComponentesByOF(item.of)
                    const despiece = comps
                        .filter((c: any) => c.sku && c.sku.toUpperCase().startsWith('CMPD09'))
                        .map((c: any) => ({
                            sku: c.sku,
                            componente: c.componente || 'Pieza',
                            cantidad: Number(c.cantidad) || 0
                        }))
                    if (despiece.length > 0) {
                        newMap[item.of] = despiece
                    }
                } catch (err) {
                    console.error('Error cargando despiece para OF:', item.of, err)
                }
            }
            if (isMounted) {
                setDespieceMap(newMap)
                const initialVis: Record<string, boolean> = {}
                Object.keys(newMap).forEach(of => { initialVis[of] = true })
                setDespieceVisible(initialVis)
            }
        }
        loadDespieces()
        return () => { isMounted = false }
    }, [taskOrders])

    const handleUpdatePieza = (of: string, compName: string, delta: number, maxReq: number) => {
        const currentPiezas = { ...(cantidadesPorPieza[of] || {}) }
        const currentVal = currentPiezas[compName] || 0
        let nextVal = currentVal + delta
        if (nextVal < 0) nextVal = 0
        if (nextVal > maxReq) nextVal = maxReq
        currentPiezas[compName] = nextVal
        
        const totalPieces = Object.values(currentPiezas).reduce((a, b) => a + b, 0)
        setCantidadesPorPieza(prev => ({ ...prev, [of]: currentPiezas }))
        setCantidadForOrder(of, totalPieces, taskOrders.find(o => o.of === of)?.available)
    }

    const handleSetPiezaDirect = (of: string, compName: string, val: number, maxReq: number) => {
        let nextVal = Number.isFinite(val) ? val : 0
        if (nextVal < 0) nextVal = 0
        if (nextVal > maxReq) nextVal = maxReq
        const currentPiezas = { ...(cantidadesPorPieza[of] || {}) }
        currentPiezas[compName] = nextVal
        
        const totalPieces = Object.values(currentPiezas).reduce((a, b) => a + b, 0)
        setCantidadesPorPieza(prev => ({ ...prev, [of]: currentPiezas }))
        setCantidadForOrder(of, totalPieces, taskOrders.find(o => o.of === of)?.available)
    }

    const handleCompletarTodasPiezas = (of: string) => {
        const piezas = despieceMap[of] || []
        const updated: Record<string, number> = {}
        let total = 0
        piezas.forEach(p => {
            updated[p.componente] = p.cantidad
            total += p.cantidad
        })
        const maxAvail = taskOrders.find(o => o.of === of)?.available || total
        const finalTotal = Math.min(total, maxAvail)
        setCantidadesPorPieza(prev => ({ ...prev, [of]: updated }))
        setCantidadForOrder(of, finalTotal, maxAvail)
    }

    // Cronometro
    useEffect(() => {
        const interval = setInterval(() => {
            const start = new Date(tarea.inicio).getTime()
            const now = new Date().getTime()
            const diff = now - start

            const hours = Math.floor(diff / (1000 * 60 * 60))
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
            const seconds = Math.floor((diff % (1000 * 60)) / 1000)

            setElapsedTime(
                `${hours > 0 ? `${hours}h ` : ''}${minutes}m ${seconds}s`
            )
        }, 1000)

        return () => clearInterval(interval)
    }, [tarea.inicio])

    const setCantidadForOrder = (of: string, value: number, max?: number) => {
        let next = Number.isFinite(value) ? value : 0
        if (next < 0) next = 0
        if (max !== undefined && next > max) next = max
        setCantidades((current) => ({ ...current, [of]: next }))
    }

    const totalCantidad = taskOrders.reduce((sum, item) => sum + (cantidades[item.of] || 0), 0)
    const totalDisponible = taskOrders.reduce((sum, item) => sum + (item.available || 0), 0)

    const handleFinalizar = async () => {
        const invalidOrder = taskOrders.find((item) => {
            const cantidad = cantidades[item.of] || 0
            return item.available !== undefined && cantidad > item.available
        })

        if (invalidOrder) {
            toast.error(`La cantidad de la OF ${invalidOrder.of} no puede exceder el disponible (${invalidOrder.available})`)
            return
        }

        setLoading(true)
        try {
            const registros = taskOrders
                .map((item) => ({ item, cantidad: cantidades[item.of] || 0 }))
                .filter(({ cantidad }) => cantidad > 0)

            if (registros.length > 0) {
                await Promise.all(registros.map(({ item, cantidad }) =>
                    registrarTrazabilidadMueble({
                        orden_fabricacion: item.of,
                        cantidad,
                        creado_por: `${usuarioNombre} - ID: ${tarea.operario_cedula}`,
                        proceso: tarea.proceso,
                        cedula_operario: tarea.operario_cedula,
                        nombre_operario: tarea.operario_nombre,
                        fecha_inicio: tarea.inicio,
                        taladro: tarea.taladro
                    })
                ))
                toast.success('Proceso finalizado con exito')
            } else {
                toast.info('Proceso liberado sin registrar piezas')
            }

            await setTareaActiva(userEmail, null)
            onFinished()
        } catch (error: any) {
            console.error('Error finishing task:', error)
            const errorMsg = error?.message || error?.details || 'Error al finalizar la tarea'
            toast.error(errorMsg)
        } finally {
            setLoading(false)
        }
    }

    const ordenDataMemo = React.useMemo(() => ({
        orden_fabricacion: taskOrders[0]?.of || tarea.of,
        producto_descripcion: taskOrders[0]?.producto_descripcion || tarea.producto_descripcion
    }), [taskOrders, tarea.of, tarea.producto_descripcion])

    if (tarea.proceso === 'Inspeccion' || tarea.proceso === 'Inspección') {
        return (
            <ModalReportarDefectoMueble
                isOpen={true}
                onClose={async () => {
                    await setTareaActiva(userEmail, null)
                    onFinished()
                }}
                ordenFabricacion={taskOrders[0]?.of || tarea.of}
                ordenData={ordenDataMemo}
                usuarioNombre={usuarioNombre}
                operarioCedula={tarea.operario_cedula}
                operarioNombre={tarea.operario_nombre}
                taladro={tarea.taladro}
                onSuccess={() => onFinished()}
                onFinishInspectionTask={handleFinalizar}
            />
        )
    }

    return (
        <div className="fixed inset-0 z-[200] bg-[#254153] flex items-center justify-center p-4 md:p-8 overflow-hidden">
            <div className="relative w-full max-w-4xl bg-white rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col md:flex-row animate-in fade-in zoom-in duration-500 max-h-[92vh]">
                <div className="w-full md:w-5/12 bg-gray-50 p-6 md:p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r border-gray-100 overflow-y-auto max-h-[92vh]">
                    <div className="space-y-6">
                        <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-100 text-blue-600 rounded-full text-[10px] font-bold uppercase tracking-widest">
                            <span className="w-2 h-2 bg-blue-600 rounded-full animate-ping" />
                            Trabajo en curso
                        </div>

                        <div className="space-y-1">
                            <h2 className="text-4xl font-black text-gray-900 leading-tight">
                                {tarea.proceso}
                            </h2>
                            <p className="text-blue-600 font-bold text-lg">
                                {taskOrders.length > 1 ? `${taskOrders.length} OF seleccionadas` : `OF #${taskOrders[0].of}`}
                            </p>
                        </div>

                        <div className="p-4 bg-white rounded-2xl shadow-sm border border-gray-100 space-y-3">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-500">
                                    <User size={16} />
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Operario</span>
                                    <span className="text-sm font-bold text-gray-700">{tarea.operario_nombre}</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-blue-50 rounded-full flex items-center justify-center text-blue-500">
                                    <Timer size={16} />
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Tiempo transcurrido</span>
                                    <span className="text-xl font-black text-blue-600 tabular-nums">{elapsedTime}</span>
                                </div>
                            </div>
                        </div>

                        {/* Desglose de piezas informativo en el panel lateral */}
                        {taskOrders.length === 1 && despieceMap[taskOrders[0].of] && despieceMap[taskOrders[0].of].length > 0 && (
                            <div className="p-3.5 bg-white rounded-2xl border border-gray-100 shadow-2xs space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-bold text-gray-700">
                                    <span className="flex items-center gap-1.5 uppercase tracking-wider text-[10px] text-gray-500">
                                        <Layers size={13} className="text-blue-600" />
                                        Despiece ({despieceMap[taskOrders[0].of].reduce((s, p) => s + p.cantidad, 0)} piezas)
                                    </span>
                                    <span className="text-[10px] text-blue-600 font-black">{despieceMap[taskOrders[0].of].length} partes</span>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                                    {despieceMap[taskOrders[0].of].map(p => (
                                        <div key={p.componente} className="bg-gray-50 px-2 py-1 rounded-lg border border-gray-100 flex items-center justify-between text-[10px]">
                                            <span className="font-semibold text-gray-700 truncate pr-1">{p.componente}</span>
                                            <span className="font-black text-blue-600 shrink-0">{p.cantidad}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="mt-8 pt-6 border-t border-gray-100">
                        {taskOrders.length > 1 && (
                            <div className="mb-4 max-h-32 overflow-y-auto rounded-xl bg-white border border-gray-100 divide-y divide-gray-100">
                                {taskOrders.map((item) => (
                                    <div key={item.of} className="px-3 py-2 text-left">
                                        <div className="flex justify-between gap-2 text-[10px] font-black">
                                            <span className="text-blue-600">OF #{item.of}</span>
                                            <span className="text-gray-400">{item.available || 0} disp.</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <p className="text-[10px] text-gray-400 font-medium leading-relaxed uppercase tracking-tighter">
                            La aplicacion permanecera bloqueada hasta que finalices este proceso para garantizar la precision de los tiempos.
                        </p>
                    </div>
                </div>

                <div className="w-full md:w-7/12 p-6 md:p-8 flex flex-col justify-center items-center text-center space-y-6 bg-white overflow-y-auto max-h-[92vh]">
                    {!isFinishing ? (
                        <>
                            <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 shadow-inner">
                                <Play size={36} className="animate-pulse" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-2xl font-bold text-gray-900">Proceso en marcha</h3>
                                <p className="text-gray-500 text-sm max-w-[280px] mx-auto">
                                    {taskOrders.length > 1 
                                        ? `${tarea.proceso === 'Enchape' ? 'Enchapa' : tarea.proceso === 'Corte' ? 'Corta' : tarea.proceso === 'Empaque' ? 'Empaca' : 'Procesa'} las piezas de cada orden seleccionada antes de registrar.` 
                                        : (taskOrders[0].producto_descripcion && taskOrders[0].producto_descripcion !== 'Sin descripcion' ? taskOrders[0].producto_descripcion : `ORDEN DE FABRICACIÓN #${taskOrders[0].of}`)}
                                </p>
                            </div>
                            <div className="w-full flex flex-col gap-3">
                                <button
                                    onClick={() => setIsFinishing(true)}
                                    className="group relative w-full h-16 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-lg shadow-xl shadow-blue-200 transition-all hover:-translate-y-1 active:scale-95 flex items-center justify-center gap-3 overflow-hidden"
                                >
                                    <span>FINALIZAR {(tarea.proceso || 'PROCESO').toUpperCase()}</span>
                                    <CheckCircle2 size={24} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsDefectoModalOpen(true)}
                                    className="w-full py-3.5 px-4 bg-amber-50 hover:bg-amber-100 text-amber-900 border-2 border-amber-300 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
                                >
                                    <AlertTriangle size={18} className="text-amber-600" />
                                    <span>REPORTAR DEFECTO / HALLAZGO</span>
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="w-full space-y-5 animate-in slide-in-from-bottom-4 duration-300">
                            <div className="space-y-1">
                                <h3 className="text-xl font-bold text-gray-900">Cuantas piezas terminaste?</h3>
                                <p className="text-xs text-gray-400 uppercase font-bold tracking-widest">Registrar cantidad por orden</p>
                            </div>

                            <div className="w-full max-h-[380px] overflow-y-auto pr-1 space-y-3">
                                {taskOrders.map((item) => {
                                    const cantidad = cantidades[item.of] || 0
                                    const descriptionText = item.producto_descripcion && item.producto_descripcion !== 'Sin descripcion'
                                        ? item.producto_descripcion
                                        : `ORDEN DE FABRICACIÓN #${item.of}`
                                    const piezasDespiece = despieceMap[item.of] || []
                                    const hasDespiece = piezasDespiece.length > 0
                                    const isExpanded = despieceVisible[item.of] ?? true

                                    return (
                                        <div key={item.of} className="rounded-2xl border border-gray-100 bg-gray-50/60 p-3.5">
                                            <div className="flex items-start justify-between gap-3 mb-2.5 text-left">
                                                <div className="min-w-0">
                                                    <div className="text-blue-600 text-xs font-black">OF #{item.of}</div>
                                                    <p className="text-[10px] text-gray-500 font-bold uppercase leading-tight line-clamp-2">
                                                        {descriptionText}
                                                    </p>
                                                </div>
                                                <span className="shrink-0 text-[10px] text-gray-400 font-black uppercase">{item.available || 0} disp.</span>
                                            </div>

                                            {/* Selector principal de cantidad total */}
                                            <div className="flex items-center justify-center gap-4 py-1">
                                                <button
                                                    type="button"
                                                    onClick={() => setCantidadForOrder(item.of, cantidad - 1, item.available)}
                                                    className={`w-11 h-11 bg-white rounded-xl flex items-center justify-center transition-colors shadow-2xs ${cantidad <= 0 ? 'text-gray-200 cursor-not-allowed' : 'text-red-500 hover:bg-red-50'}`}
                                                    disabled={cantidad <= 0}
                                                >
                                                    <span className="text-xl font-bold">-</span>
                                                </button>
                                                <InputNumero
                                                    type="number"
                                                    value={cantidad === 0 ? '' : cantidad}
                                                    placeholder="0"
                                                    onChange={(e) => {
                                                        const raw = e.target.value.trim()
                                                        const parsed = raw === '' ? 0 : parseInt(raw, 10)
                                                        setCantidadForOrder(item.of, isNaN(parsed) ? 0 : parsed, item.available)
                                                    }}
                                                    onFocus={(e) => e.target.select()}
                                                    className="w-24 h-12 text-center text-2xl font-black text-gray-900 border-b-4 border-blue-500 focus:outline-none bg-white rounded-t-xl shadow-2xs"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setCantidadForOrder(item.of, cantidad + 1, item.available)}
                                                    className={`w-11 h-11 bg-white rounded-xl flex items-center justify-center text-gray-400 hover:bg-emerald-50 hover:text-emerald-500 transition-colors shadow-2xs ${item.available !== undefined && cantidad >= item.available ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                    disabled={item.available !== undefined && cantidad >= item.available}
                                                >
                                                    <span className="text-xl font-bold">+</span>
                                                </button>
                                            </div>

                                            {/* Desglose interactivo por pieza */}
                                            {hasDespiece && (
                                                <div className="mt-3 pt-3 border-t border-gray-200/60 text-left">
                                                    <div className="flex items-center justify-between mb-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setDespieceVisible(prev => ({ ...prev, [item.of]: !isExpanded }))}
                                                            className="flex items-center gap-1.5 text-xs font-bold text-slate-800 hover:text-blue-600 transition-colors"
                                                        >
                                                            <Layers size={14} className="text-blue-600" />
                                                            <span>Desglose de piezas ({piezasDespiece.length} tipos · {piezasDespiece.reduce((s, p) => s + p.cantidad, 0)} total)</span>
                                                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCompletarTodasPiezas(item.of)}
                                                            className="text-[10px] font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-lg transition-colors flex items-center gap-1"
                                                        >
                                                            <Sparkles size={11} />
                                                            <span>Completar todas</span>
                                                        </button>
                                                    </div>

                                                    {isExpanded && (
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                                                             {piezasDespiece.map((p) => {
                                                                const piezaVal = cantidadesPorPieza[item.of]?.[p.componente] ?? 0
                                                                return (
                                                                    <div 
                                                                        key={p.componente} 
                                                                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-xs transition-all ${
                                                                            piezaVal >= p.cantidad 
                                                                                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950 font-bold' 
                                                                                : piezaVal > 0 
                                                                                ? 'bg-blue-50/70 border-blue-200 text-blue-950' 
                                                                                : 'bg-white border-gray-200/70 text-gray-700'
                                                                        }`}
                                                                    >
                                                                        <div className="min-w-0 pr-2">
                                                                            <p className="font-bold truncate text-[11px] uppercase tracking-tight text-gray-800">{p.componente}</p>
                                                                            <span className="text-[9px] text-gray-400 font-semibold">{p.cantidad} req.</span>
                                                                        </div>
                                                                        <div className="flex items-center gap-1 shrink-0">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleUpdatePieza(item.of, p.componente, -1, p.cantidad)}
                                                                                disabled={piezaVal <= 0}
                                                                                className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center font-bold text-xs active:scale-95 transition-all"
                                                                                title="Restar 1"
                                                                            >
                                                                                -
                                                                            </button>
                                                                            <InputNumero
                                                                                type="number"
                                                                                min={0}
                                                                                max={p.cantidad}
                                                                                value={piezaVal === 0 ? '' : piezaVal}
                                                                                placeholder="0"
                                                                                onChange={(e) => {
                                                                                    const raw = e.target.value.trim()
                                                                                    const parsed = raw === '' ? 0 : parseInt(raw, 10)
                                                                                    handleSetPiezaDirect(item.of, p.componente, isNaN(parsed) ? 0 : parsed, p.cantidad)
                                                                                }}
                                                                                onFocus={(e) => e.target.select()}
                                                                                className="w-12 h-7 text-center font-black text-xs text-gray-900 bg-white border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none shadow-xs"
                                                                                title="Digitar cantidad de piezas"
                                                                            />
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleUpdatePieza(item.of, p.componente, 1, p.cantidad)}
                                                                                disabled={piezaVal >= p.cantidad}
                                                                                className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center font-bold text-xs active:scale-95 transition-all"
                                                                                title="Sumar 1"
                                                                            >
                                                                                +
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>

                            {totalDisponible > 0 && (
                                <p className="text-[10px] text-gray-400 font-bold">
                                    TOTAL DISPONIBLE: {totalDisponible} PIEZAS
                                </p>
                            )}

                            {totalCantidad === 0 && (
                                <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-xl px-4 py-2.5 animate-in fade-in duration-200">
                                    <AlertCircle size={18} className="text-orange-500 shrink-0" />
                                    <p className="text-orange-700 text-xs font-bold leading-tight">
                                        Con 0 piezas solo se libera el bloqueo.<br />
                                        <span className="font-normal text-orange-500">No se registrara ningun movimiento.</span>
                                    </p>
                                </div>
                            )}

                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={handleFinalizar}
                                    disabled={loading}
                                    className={`w-full h-16 text-white rounded-2xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-3 disabled:opacity-50 ${
                                        totalCantidad === 0
                                            ? 'bg-orange-500 hover:bg-orange-600 shadow-orange-200'
                                            : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'
                                    }`}
                                >
                                    {loading ? <Loader2 className="animate-spin" /> : (
                                        totalCantidad === 0 ? (
                                             <><span>LIBERAR SIN REGISTRAR</span><CheckCircle2 size={24} /></>
                                        ) : (
                                            <><span>REGISTRAR Y LIBERAR</span><CheckCircle2 size={24} /></>
                                        )
                                    )}
                                </button>
                                <button
                                    onClick={() => setIsFinishing(false)}
                                    disabled={loading}
                                    className="text-gray-400 font-bold text-xs uppercase hover:text-gray-600 transition-colors"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Defect Reporting Modal inside Task */}
            {isDefectoModalOpen && (
                <ModalReportarDefectoMueble
                    isOpen={isDefectoModalOpen}
                    onClose={() => setIsDefectoModalOpen(false)}
                    ordenFabricacion={taskOrders[0]?.of || tarea.of}
                    ordenData={{
                        orden_fabricacion: taskOrders[0]?.of || tarea.of,
                        producto_descripcion: taskOrders[0]?.producto_descripcion || tarea.producto_descripcion
                    }}
                    usuarioNombre={usuarioNombre}
                    operarioCedula={tarea.operario_cedula}
                    operarioNombre={tarea.operario_nombre}
                    taladro={tarea.taladro}
                    onFinishInspectionTask={handleFinalizar}
                />
            )}
        </div>
    )
}
