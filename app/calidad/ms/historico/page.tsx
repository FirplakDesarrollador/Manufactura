'use client'

import { usePlantaCalidad, defectoCuenta } from '@/lib/calidad/plantaCalidad'
import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { 
    History, 
    ArrowLeft, 
    Search, 
    Download, 
    X, 
    Calendar as CalendarIcon, 
    ChevronLeft, 
    ChevronRight, 
    AlertTriangle, 
    PackageX, 
    CheckCircle2, 
    Image as ImageIcon, 
    Filter, 
    RefreshCw,
    ArrowUp,
    ArrowDown,
    ArrowUpDown,
    Edit,
    Trash2,
    ZoomIn,
    Camera,
    Plus
} from 'lucide-react'
import { BrokenSinkIcon } from '@/components/icons/BrokenSinkIcon'
import Header from '@/components/opt-sistemica/Header'
import { resumenChecklist, type ChecklistEnsayo } from '@/lib/calidad/checklistEnsayoFv'
import { CalidadMsNavButtons } from '@/components/calidad/CalidadMsNavButtons'

interface HistoricoReporte {
    id: number
    created_at: string
    create_by: number
    producto_id: number
    molde_manual?: string | null   // RMOLD: molde escrito a mano (no aparecía o estaba mal marcado)
    molde_escrito?: boolean | null
    linea?: string | null               // FV
    orden_fabricacion?: string | null   // FV
    entrega_cedi?: boolean | null       // FV: pieza entregada a CEDI
    fotos?: string[] | null             // FV: todas las fotos de la pieza (la primera es fotoUrl)
    etapa?: number | null               // FV por etapas: 1 Acabado 1 · 2 Ensayo · 3 Huacales
    registrer?: string | null           // FV: la pieza (trazabilidad_fv)
    destino?: string | null             // FV: lo que decidió el inspector
    molde_serial?: string | null        // FV: serial del molde de la pieza
    checklist?: ChecklistEnsayo | null  // FV: checklist del ensayo (Inspección 2)
    defecto: any
    Molde?: string
    molde?: string
    fotoUrl?: string
    producto?: {
        Referencia: string
    }
    usuario_nombre?: string
}

type SortColumn = 'id' | 'created_at' | 'tipo' | 'producto' | 'defecto' | 'molde' | 'usuario' | 'foto'

export default function HistoricoDefectosPage() {
    const router = useRouter()
    const planta = usePlantaCalidad()
    const [loading, setLoading] = useState(true)
    const [userEmail, setUserEmail] = useState<string | undefined>()
    const [reports, setReports] = useState<HistoricoReporte[]>([])
    // FV: marcar o desmarcar la pieza como entregada a CEDI (como el botón "Entrega CEDI" de Power Apps)
    const alternarCedi = async (r: HistoricoReporte) => {
        const nuevo = !r.entrega_cedi
        const { error } = await supabase.from(planta.tReportes).update({ entrega_cedi: nuevo }).eq('id', r.id)
        if (error) { alert(`No se pudo marcar la entrega a CEDI: ${error.message}`); return }
        setReports(prev => prev.map(x => (x.id === r.id ? { ...x, entrega_cedi: nuevo } : x)))
    }
    const [searchTerm, setSearchTerm] = useState('')
    const [typeFilter, setTypeFilter] = useState<'TODOS' | 'LINEA' | 'SALDO' | 'DESTRUCCION' | 'SALDO_DESTRUCCION' | 'MOLDE'>('TODOS')
    const [selectedImage, setSelectedImage] = useState<string | null>(null)
    
    // Catalogs for Edit
    const [productsCatalog, setProductsCatalog] = useState<{ id: number; Referencia: string }[]>([])
    const [defectsCatalog, setDefectsCatalog] = useState<{ id: number; Defecto?: string; defecto?: string; nombre?: string; Nombre?: string }[]>([])

    // Detail & Edit Modals
    const [selectedDetailReport, setSelectedDetailReport] = useState<HistoricoReporte | null>(null)
    const [isEditing, setIsEditing] = useState(false)
    const [editProductId, setEditProductId] = useState<number>(0)
    const [editMolde, setEditMolde] = useState<string>('')
    const [editDefectsList, setEditDefectsList] = useState<string[]>([])
    const [editSelectedDefectInput, setEditSelectedDefectInput] = useState<string>('')
    const [editPhotoFile, setEditPhotoFile] = useState<File | null>(null)
    const [isSavingEdit, setIsSavingEdit] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [deleteConfirmReport, setDeleteConfirmReport] = useState<HistoricoReporte | null>(null)
    const editFileInputRef = useRef<HTMLInputElement>(null)

    // Sorting
    const [sortColumn, setSortColumn] = useState<SortColumn>('created_at')
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')

    // Pagination
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(50)
    const [totalDbCount, setTotalDbCount] = useState(0)

    // Default to Colombia local date (America/Bogota, UTC-5)
    const getColombiaToday = () => {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
    }

    const [startDate, setStartDate] = useState(getColombiaToday())
    const [endDate, setEndDate] = useState(getColombiaToday())

    // Fetch Catalogs
    useEffect(() => {
        const loadCatalogs = async () => {
            const [prodRes, defRes] = await Promise.all([
                supabase.from(planta.tReferencias).select('id, Referencia').order('Referencia'),
                supabase.from(planta.tDefectos).select('id, Defecto, defecto, nombre, Nombre').order('id')
            ])
            if (prodRes.data) setProductsCatalog(prodRes.data)
            if (defRes.data) setDefectsCatalog(defRes.data)
        }
        void loadCatalogs()
    }, [])

    const fetchHistorico = useCallback(async () => {
        setLoading(true)
        try {
            let query = supabase
                .from(planta.tReportes)
                // String(): con el nombre de la tabla en una variable, el tipo del select no se puede deducir
                .select(String(`
                    id,
                    created_at,
                    create_by,
                    producto_id,
                    defecto,
                    Molde,
                    fotoUrl,${planta.conSerial ? ' molde_manual, molde_escrito,' : ''}${planta.conLinea ? ' linea, orden_fabricacion, entrega_cedi, fotos,' : ''}${planta.conOf ? ' etapa, registrer, destino, molde_serial, checklist,' : ''}
                    producto:${planta.tReferencias} (Referencia)
                `), { count: 'exact' })
                .order('created_at', { ascending: false })

            if (startDate) {
                const startIso = new Date(`${startDate}T00:00:00-05:00`).toISOString()
                query = query.gte('created_at', startIso)
            }
            if (endDate) {
                const endIso = new Date(`${endDate}T23:59:59.999-05:00`).toISOString()
                query = query.lte('created_at', endIso)
            }

            const queryLimit = (startDate || endDate) ? 5000 : 1000
            query = query.limit(queryLimit)

            const { data: dataRaw, count, error } = await query
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const data = dataRaw as unknown as any[] | null

            if (error) {
                console.error('Error fetching defects history:', error)
            } else if (data) {
                if (count !== null) setTotalDbCount(count)

                const userIds = [...new Set(data.map(r => r.create_by))].filter(Boolean)
                const usersMap: Record<number, string> = {}
                if (userIds.length > 0) {
                    const { data: usersData } = await supabase
                        .from('usuarios')
                        .select('id, nombre')
                        .in('id', userIds)
                    if (usersData) {
                        usersData.forEach(u => {
                            usersMap[u.id] = u.nombre
                        })
                    }
                }

                const mapped: HistoricoReporte[] = data.map((item: any) => ({
                    ...item,
                    usuario_nombre: usersMap[item.create_by] || `Usuario #${item.create_by}`
                }))

                setReports(mapped)
                setCurrentPage(1)
            }
        } catch (err) {
            console.error('Unexpected error fetching history:', err)
        } finally {
            setLoading(false)
        }
    }, [startDate, endDate])

    useEffect(() => {
        fetchHistorico()
        const getAuth = async () => {
            const { data: authData } = await supabase.auth.getUser()
            if (authData?.user?.email) {
                setUserEmail(authData.user.email)
            }
        }
        void getAuth()
    }, [fetchHistorico])

    // Helper functions for defect parsing
    const getDefectNames = (report: HistoricoReporte) => {
        const defectItems = Array.isArray(report.defecto) 
            ? report.defecto 
            : (typeof report.defecto === 'string' ? [report.defecto] : [])
        return defectItems.map((d: any) => 
            typeof d === 'string' ? d : (d.defecto || d.Defecto || d.nombre || d.Nombre || '')
        ).filter(Boolean)
    }

    const getDefectNamesString = (report: HistoricoReporte) => {
        return getDefectNames(report).join(', ')
    }

    const getTipo = (report: HistoricoReporte): 'DESTRUCCION' | 'SALDO' | 'LINEA' => {
        const defectStr = getDefectNamesString(report).toLowerCase()
        if (defectStr.includes('destrucción') || defectStr.includes('destruccion')) return 'DESTRUCCION'
        if (defectStr.includes('saldo')) return 'SALDO'
        return 'LINEA'
    }

    const handleSort = (col: SortColumn) => {
        if (sortColumn === col) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
        } else {
            setSortColumn(col)
            setSortDirection(col === 'created_at' || col === 'id' ? 'desc' : 'asc')
        }
    }

    // Filter and search
    const filteredReports = useMemo(() => {
        return reports.filter(r => {
            const defectNames = getDefectNamesString(r)
            const tipo = getTipo(r)

            if (typeFilter === 'LINEA' && tipo !== 'LINEA') return false
            if (typeFilter === 'SALDO' && tipo !== 'SALDO') return false
            if (typeFilter === 'DESTRUCCION' && tipo !== 'DESTRUCCION') return false
            if (typeFilter === 'SALDO_DESTRUCCION' && tipo === 'LINEA') return false
            if (typeFilter === 'MOLDE') {
                const moldeVal = (r.Molde || r.molde || '').toString().trim()
                if (!moldeVal || moldeVal === '-' || moldeVal.toLowerCase() === 'n/a' || moldeVal === '0') return false
            }

            if (!searchTerm.trim()) return true

            const term = searchTerm.toLowerCase().trim()
            const matchId = r.id.toString().includes(term)
            const matchRef = (r.producto?.Referencia || '').toLowerCase().includes(term)
            const matchDefecto = defectNames.toLowerCase().includes(term)
            const matchMolde = (r.Molde || r.molde || '').toLowerCase().includes(term)
            const matchUser = (r.usuario_nombre || '').toLowerCase().includes(term)

            return matchId || matchRef || matchDefecto || matchMolde || matchUser
        })
    }, [reports, typeFilter, searchTerm])

    // Sorted reports
    const sortedReports = useMemo(() => {
        return [...filteredReports].sort((a, b) => {
            let valA: any = ''
            let valB: any = ''

            switch (sortColumn) {
                case 'id':
                    return sortDirection === 'asc' ? a.id - b.id : b.id - a.id
                case 'created_at':
                    valA = new Date(a.created_at).getTime()
                    valB = new Date(b.created_at).getTime()
                    return sortDirection === 'asc' ? valA - valB : valB - valA
                case 'tipo':
                    valA = getTipo(a)
                    valB = getTipo(b)
                    break
                case 'producto':
                    valA = a.producto?.Referencia || ''
                    valB = b.producto?.Referencia || ''
                    break
                case 'defecto':
                    valA = getDefectNamesString(a)
                    valB = getDefectNamesString(b)
                    break
                case 'molde':
                    valA = a.Molde || a.molde || ''
                    valB = b.Molde || b.molde || ''
                    break
                case 'usuario':
                    valA = a.usuario_nombre || ''
                    valB = b.usuario_nombre || ''
                    break
                case 'foto':
                    valA = a.fotoUrl ? 1 : 0
                    valB = b.fotoUrl ? 1 : 0
                    return sortDirection === 'asc' ? valA - valB : valB - valA
            }

            const cmp = String(valA).localeCompare(String(valB), 'es', { sensitivity: 'base' })
            return sortDirection === 'asc' ? cmp : -cmp
        })
    }, [filteredReports, sortColumn, sortDirection])

    // Pagination
    // FV (03/12/2026): una fila por pieza (OF y descripción) con sus 3 inspecciones
    type GrupoFv = { clave: string; of: string; ref: string; molde: string; ultima: string; etapas: Record<number, HistoricoReporte[]> }
    const gruposFv = useMemo<GrupoFv[]>(() => {
        if (!planta.conOf) return []
        const m = new Map<string, GrupoFv>()
        for (const r of filteredReports) {
            const clave = r.registrer ? `p:${r.registrer}` : r.orden_fabricacion ? `of:${r.orden_fabricacion}` : `r:${r.id}`
            let g = m.get(clave)
            if (!g) { g = { clave, of: r.orden_fabricacion || '', ref: r.producto?.Referencia || '', molde: r.molde_serial || '', ultima: r.created_at, etapas: {} }; m.set(clave, g) }
            const e = r.etapa || 0
            ;(g.etapas[e] ||= []).push(r)
            if (r.created_at > g.ultima) g.ultima = r.created_at
            if (!g.molde && r.molde_serial) g.molde = r.molde_serial
        }
        const out = [...m.values()]
        out.forEach(g => Object.values(g.etapas).forEach(l => l.sort((a, b) => a.created_at.localeCompare(b.created_at))))
        return out.sort((a, b) => b.ultima.localeCompare(a.ultima))
    }, [filteredReports, planta.conOf])
    const fechaCortaFv = (iso: string) => new Date(iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z').toLocaleString('es-CO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'America/Bogota' })
    const DESTINO_FV: Record<string, string> = { Continua: 'Continúa', Guacales: 'Pasó a Huacales', Empaque: 'Guacal registrado', Reparacion: 'Enviada a Reparación', Destruccion: 'Destrucción' }

    const totalPages = Math.ceil((planta.conOf ? gruposFv.length : sortedReports.length) / pageSize) || 1
    const paginatedReports = useMemo(() => {
        const start = (currentPage - 1) * pageSize
        return sortedReports.slice(start, start + pageSize)
    }, [sortedReports, currentPage, pageSize])

    // Export to CSV
    const exportToCSV = () => {
        if (sortedReports.length === 0) {
            alert('No hay datos para exportar')
            return
        }

        const headers = ['ID', 'Fecha_Hora', 'Tipo', 'Referencia_Producto', 'Defectos', 'Molde', 'Registrado_Por', 'Tiene_Evidencia']
        const rows = sortedReports.map(r => {
            const defectNames = getDefectNamesString(r)
            const tipo = getTipo(r)
            const dateStr = new Date(r.created_at.endsWith('Z') || r.created_at.includes('+') ? r.created_at : r.created_at + 'Z').toLocaleString('es-CO', {
                dateStyle: 'short',
                timeStyle: 'medium',
                timeZone: 'America/Bogota'
            })

            return [
                r.id,
                `"${dateStr}"`,
                `"${tipo}"`,
                `"${r.producto?.Referencia || (r.molde_manual ? `${r.molde_manual} (escrito)` : 'Sin Referencia')}"`,
                `"${defectNames.replace(/"/g, '""')}"`,
                `"${r.Molde || r.molde || '-'}"`,
                `"${r.usuario_nombre || '-'}"`,
                r.fotoUrl ? 'SI' : 'NO'
            ].join(',')
        })

        const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n')
        const encodedUri = encodeURI(csvContent)
        const link = document.createElement('a')
        link.setAttribute('href', encodedUri)
        link.setAttribute('download', `historico_defectos_ms_${new Date().toISOString().split('T')[0]}.csv`)
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
    }

    // Handle Edit / Delete Actions
    const handleStartEdit = (report: HistoricoReporte) => {
        setEditProductId(report.producto_id || 0)
        setEditMolde(report.Molde || report.molde || '')
        setEditDefectsList(getDefectNames(report))
        setEditPhotoFile(null)
        setEditSelectedDefectInput('')
        setIsEditing(true)
    }

    const handleSaveEdit = async () => {
        if (!selectedDetailReport) return
        setIsSavingEdit(true)
        try {
            let uploadedPhotoUrl = selectedDetailReport.fotoUrl
            if (editPhotoFile) {
                const fileName = `${planta.carpetaFotos}/${Date.now()}-${editPhotoFile.name.replace(/[^a-zA-Z0-9.\-_]/g, '')}`
                const { error: uploadError } = await supabase.storage
                    .from('fichas-media')
                    .upload(fileName, editPhotoFile)
                if (uploadError) {
                    console.error('Error uploading photo:', uploadError)
                    alert('Error al subir la nueva foto')
                    setIsSavingEdit(false)
                    return
                }
                const { data } = supabase.storage.from('fichas-media').getPublicUrl(fileName)
                uploadedPhotoUrl = data.publicUrl
            }

            const updatedDefects = editDefectsList.map(name => ({ defecto: name }))

            const updatePayload: any = {
                producto_id: editProductId,
                defecto: updatedDefects,
                Molde: editMolde.trim() || null,
                fotoUrl: uploadedPhotoUrl
            }

            const { error: updateError } = await supabase
                .from(planta.tReportes)
                .update(updatePayload)
                .eq('id', selectedDetailReport.id)

            if (updateError) {
                alert('Error al actualizar registro: ' + updateError.message)
            } else {
                alert('Registro actualizado exitosamente')
                setIsEditing(false)
                setSelectedDetailReport(null)
                await fetchHistorico()
            }
        } catch (err) {
            console.error('Error in handleSaveEdit:', err)
            alert('Error inesperado al guardar')
        } finally {
            setIsSavingEdit(false)
        }
    }

    const handleDeleteReport = (report: HistoricoReporte) => {
        setDeleteConfirmReport(report)
    }

    const confirmDeleteReport = async () => {
        if (!deleteConfirmReport) return
        setIsDeleting(true)
        try {
            const { error } = await supabase
                .from(planta.tReportes)
                .delete()
                .eq('id', deleteConfirmReport.id)
            if (error) {
                alert('Error al eliminar: ' + error.message)
            } else {
                setDeleteConfirmReport(null)
                setSelectedDetailReport(null)
                setIsEditing(false)
                await fetchHistorico()
            }
        } catch (err) {
            console.error('Error in confirmDeleteReport:', err)
            alert('Error inesperado al eliminar')
        } finally {
            setIsDeleting(false)
        }
    }

    const renderSortHeader = (label: string, col: SortColumn, align: 'left' | 'center' = 'left') => {
        const isActive = sortColumn === col
        return (
            <th
                scope="col"
                onClick={() => handleSort(col)}
                className={`px-4 py-3 text-[10px] font-black text-white uppercase tracking-wider cursor-pointer hover:bg-slate-700 select-none transition-colors ${align === 'center' ? 'text-center' : 'text-left'}`}
                title={`Ordenar por ${label}`}
            >
                <div className={`inline-flex items-center gap-1.5 ${align === 'center' ? 'justify-center' : 'justify-start'}`}>
                    <span>{label}</span>
                    <span className="text-[10px]">
                        {isActive ? (
                            sortDirection === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-300" /> : <ArrowDown className="w-3 h-3 text-blue-300" />
                        ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30 hover:opacity-100" />
                        )}
                    </span>
                </div>
            </th>
        )
    }

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
            {/* Header unificado estilo FIRPLAK con altura compacta h-14 */}
            <Header
                title={planta.titulo}
                subtitle=""
                compact={true}
                userEmail={userEmail}
                showLogout={true}
                onLogout={() => supabase.auth.signOut().then(() => router.push('/login'))}
            />

            {/* Sticky Search & Filter Toolbar - EXACT SAME HEIGHT (h-14 / 56px) AS MAIN HEADER */}
            <div className="bg-white border-b border-gray-200 px-3 sm:px-4 py-2 2xl:py-0 2xl:h-14 sticky top-[48px] z-40 shadow-xs flex items-center">
                <div className="max-w-[1800px] w-full mx-auto flex flex-wrap items-center justify-between 2xl:grid 2xl:grid-cols-[minmax(min-content,1fr)_auto_minmax(max-content,1fr)] 2xl:gap-4 relative 2xl:h-full gap-2">
                    {/* Left: Search input & Type Filter - Ampliado para aprovechar el espacio antes de los botones */}
                    <div className="flex items-center gap-2 w-full sm:w-auto sm:flex-1 min-w-0 sm:min-w-[320px] 2xl:max-w-[520px]">
                        {/* Search Input: mismo ancho que el selector de referencia del registro */}
                        <div className="relative flex-1 min-w-[180px] [contain:inline-size]">
                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="BUSCAR REF, DEFECTO, INSPECTOR..."
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value)
                                    setCurrentPage(1)
                                }}
                                className="w-full pl-8 pr-2 py-1.5 bg-gray-50 border border-gray-300 rounded text-xs font-bold text-[#254153] focus:outline-none focus:border-[#254153] uppercase placeholder-gray-400 h-9"
                            />
                        </div>

                        {/* Filter by Type (lista desplegable) */}
                        <div className="flex items-center gap-1 h-9 bg-white border border-gray-300 rounded px-2 shrink-0">
                            <span className="text-[10px] font-bold text-gray-400 uppercase">Tipo</span>
                            <select
                                value={typeFilter}
                                onChange={(e) => { setTypeFilter(e.target.value as typeof typeFilter); setCurrentPage(1); }}
                                className="bg-transparent font-black text-[#254153] text-xs outline-none cursor-pointer"
                                title="Filtrar por tipo de registro"
                            >
                                <option value="TODOS">Todos</option>
                                <option value="LINEA">En línea</option>
                                <option value="SALDO">Saldos</option>
                                <option value="DESTRUCCION">Destrucciones</option>
                                <option value="SALDO_DESTRUCCION">Saldos y destrucciones</option>
                                <option value="MOLDE">Con molde</option>
                            </select>
                        </div>
                    </div>

                    {/* Center: Nav Buttons - EXACTLY CENTERED WITH FIRPLAK LOGO */}
                    <div className="order-3 2xl:order-none w-full 2xl:w-auto flex justify-center z-20">
                        <CalidadMsNavButtons activeTab="historico" hasSettingsPermission={true} />
                    </div>

                    {/* Right: Date Range, Actualizar, Exportar CSV, Total BD */}
                    <div className="order-2 2xl:order-none flex flex-wrap items-center justify-center sm:justify-end gap-1.5 w-full sm:w-auto sm:ml-auto 2xl:ml-0 2xl:justify-self-end min-w-0 z-10">
                        {/* Date Filters */}
                        <div className="flex items-center gap-1">
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value)
                                    setCurrentPage(1)
                                }}
                                className="w-[116px] px-1.5 py-1 bg-gray-50 border border-gray-300 rounded text-[11px] font-bold text-[#254153] h-9"
                                title="Fecha Inicio"
                            />
                            <span className="text-gray-400 text-xs">a</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => {
                                    setEndDate(e.target.value)
                                    setCurrentPage(1)
                                }}
                                className="w-[116px] px-1.5 py-1 bg-gray-50 border border-gray-300 rounded text-[11px] font-bold text-[#254153] h-9"
                                title="Fecha Fin"
                            />
                            {(startDate || endDate) && (
                                <button
                                    onClick={() => {
                                        setStartDate('')
                                        setEndDate('')
                                        setCurrentPage(1)
                                    }}
                                    className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded h-9 flex items-center justify-center"
                                    title="Ver todo (sin filtro de fecha)"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Actualizar Button */}
                        <button
                            onClick={fetchHistorico}
                            className="bg-white border border-gray-300 hover:bg-gray-100 text-[#254153] px-2.5 py-1.5 rounded font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all active:scale-95 h-9"
                            title="Actualizar datos"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            <span className="hidden 2xl:inline">Actualizar</span>
                        </button>

                        {/* Export CSV */}
                        <button
                            onClick={exportToCSV}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all active:scale-95 h-9"
                            title="Descargar datos filtrados en CSV"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden 2xl:inline">Exportar</span>
                        </button>

                        {/* Counter Badge */}
                        <div className="bg-[#254153] text-white px-2.5 py-1.5 rounded flex items-center gap-1 shadow-xs whitespace-nowrap h-9 text-xs font-black">
                            <span className="text-[10px] font-bold text-gray-300 uppercase tracking-wider">
                                Total:
                            </span>
                            <span>{filteredReports.length.toLocaleString('es-CO')}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Table Content */}
            <main className="flex-1 p-4 max-w-full overflow-hidden flex flex-col">
                {loading ? (
                    <div className="flex-1 flex items-center justify-center py-20">
                        <div className="flex flex-col items-center">
                            <div className="w-10 h-10 border-3 border-[#254153] border-t-transparent rounded-full animate-spin mb-3" />
                            <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Cargando histórico de defectos...</span>
                        </div>
                    </div>
                ) : filteredReports.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white rounded-lg border border-dashed border-gray-300">
                        <History className="w-12 h-12 text-gray-300 mb-2" />
                        <h3 className="text-sm font-black text-gray-700 uppercase tracking-wider">Sin Registros Encontrados</h3>
                        <p className="text-xs text-gray-500 mt-1 max-w-sm">No hay registros que coincidan con la fecha y filtros aplicados.</p>
                    </div>
                ) : (
                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto flex-1 flex flex-col justify-between">
                        {planta.conOf ? (
                        <table className="min-w-full divide-y divide-gray-200 text-left">
                            <thead className="bg-[#254153]">
                                <tr>
                                    {['OF · Descripción', 'Inspección 1 · Acabado 1', 'Inspección 2 · Ensayo', 'Inspección 3 · Huacales'].map(h => (
                                        <th key={h} className="px-4 py-3 text-[10px] font-black text-white uppercase tracking-wider whitespace-nowrap">{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-100">
                                {gruposFv.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(g => (
                                    <tr key={g.clave} className="align-top hover:bg-slate-50/60">
                                        <td className="px-4 py-3 min-w-[260px] max-w-[380px]">
                                            <p className="text-xs font-black text-[#254153]">OF {g.of || '—'}{g.molde && <span className="ml-1.5 text-[10px] font-bold text-slate-500">· Molde {g.molde}</span>}</p>
                                            <p className="text-[12px] font-bold text-slate-800 leading-snug uppercase">{g.ref || '—'}</p>
                                            {g.etapas[0]?.length ? <p className="text-[10px] text-slate-400 mt-0.5">{g.etapas[0].length} registro(s) anterior(es) sin etapa: {g.etapas[0].map(r => getDefectNames(r).join(', ') || 'sin defectos').join(' · ')}</p> : null}
                                        </td>
                                        {[1, 2, 3].map(e => (
                                            <td key={e} className="px-3 py-3 min-w-[220px]">
                                                {!g.etapas[e]?.length ? (
                                                    <span className="text-[11px] font-bold text-slate-300">Pendiente</span>
                                                ) : g.etapas[e].map(r => {
                                                    const defs = getDefectNames(r)
                                                    return (
                                                        <button key={r.id} type="button" onClick={() => setSelectedDetailReport(r)} title="Ver el detalle de la inspección"
                                                            className={`w-full text-left rounded-lg border p-2 mb-1.5 last:mb-0 flex gap-2 hover:shadow-sm transition ${defs.length ? 'bg-rose-50/60 border-rose-200' : 'bg-emerald-50/60 border-emerald-200'}`}>
                                                            {r.fotoUrl && (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <span className="relative shrink-0"><img src={r.fotoUrl} alt="" className="w-11 h-11 rounded object-cover border border-white shadow-xs" />
                                                                    {(r.fotos?.length || 0) > 1 && <span className="absolute -bottom-1 -right-1 text-[9px] font-black bg-[#254153] text-white rounded px-1">{r.fotos!.length}</span>}</span>
                                                            )}
                                                            <span className="min-w-0 flex-1">
                                                                {defs.length
                                                                    ? <span className="flex flex-wrap gap-1">{defs.map(d => <span key={d} className="text-[10px] font-bold bg-white border border-rose-200 text-rose-800 rounded px-1.5 py-0.5 leading-tight">{d}</span>)}</span>
                                                                    : <span className="text-[11px] font-black text-emerald-700">✓ Sin defectos</span>}
                                                                <span className="block text-[10px] text-slate-500 mt-1">{fechaCortaFv(r.created_at)} · {r.usuario_nombre}</span>
                                                                {r.checklist && (() => { const c = resumenChecklist(r.checklist); return (
                                                                    <span className={`block text-[10px] font-black mt-0.5 ${c.no ? 'text-rose-700' : 'text-emerald-700'}`} title={c.puntosNo.length ? 'Puntos en NO: ' + c.puntosNo.join(' · ') : 'Checklist del ensayo sin puntos en NO'}>
                                                                        Checklist: {c.si} SI · {c.no} NO{c.no ? ` (${c.corregidos} corregido${c.corregidos === 1 ? '' : 's'})` : ''} · {c.na} N.A.{r.checklist.hora_inicial ? ` · ${r.checklist.hora_inicial}–${r.checklist.hora_final || ''}` : ''}
                                                                    </span>) })()}
                                                                {r.destino && <span className={`block text-[10px] font-black ${r.destino === 'Reparacion' ? 'text-orange-700' : r.destino === 'Destruccion' ? 'text-red-700' : 'text-[#254153]'}`}>{DESTINO_FV[r.destino] || r.destino}</span>}
                                                            </span>
                                                        </button>
                                                    )
                                                })}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        ) : (
                        <table className="min-w-full divide-y divide-gray-200 text-left">
                            <thead className="bg-[#254153]">
                                <tr>
                                    {renderSortHeader('# ID', 'id')}
                                    {renderSortHeader('Fecha y Hora', 'created_at')}
                                    {renderSortHeader('Tipo', 'tipo', 'center')}
                                    {renderSortHeader('Referencia Producto', 'producto')}
                                    {renderSortHeader('Defecto(s) Registrado(s)', 'defecto')}
                                    {renderSortHeader('Molde', 'molde', 'center')}
                                    {renderSortHeader('Registrado Por', 'usuario')}
                                    {renderSortHeader('Evidencia', 'foto', 'center')}
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-100">
                                {paginatedReports.map((report) => {
                                    const defectNamesList = getDefectNames(report)
                                    const tipo = getTipo(report)

                                    let tipoBadge = (
                                        <span className="px-2 py-0.5 inline-flex text-[10px] font-black uppercase tracking-wider rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                                            En Línea
                                        </span>
                                    )
                                    if (tipo === 'DESTRUCCION') {
                                        tipoBadge = (
                                            <span className="px-2 py-0.5 inline-flex text-[10px] font-black uppercase tracking-wider rounded-full bg-red-100 text-red-800 border border-red-200">
                                                Destrucción
                                            </span>
                                        )
                                    } else if (tipo === 'SALDO') {
                                        tipoBadge = (
                                            <span className="px-2 py-0.5 inline-flex text-[10px] font-black uppercase tracking-wider rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                Saldo
                                            </span>
                                        )
                                    }

                                    // Format Colombia Date
                                    const dateObj = new Date(report.created_at.endsWith('Z') || report.created_at.includes('+') ? report.created_at : report.created_at + 'Z')
                                    const fechaFormateada = dateObj.toLocaleDateString('es-CO', {
                                        year: 'numeric',
                                        month: 'short',
                                        day: '2-digit',
                                        timeZone: 'America/Bogota'
                                    })
                                    const horaFormateada = dateObj.toLocaleTimeString('es-CO', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        second: '2-digit',
                                        hour12: true,
                                        timeZone: 'America/Bogota'
                                    })

                                    const moldeVal = report.Molde || report.molde

                                    return (
                                        <tr 
                                            key={report.id} 
                                            onClick={() => setSelectedDetailReport(report)}
                                            className="hover:bg-blue-50/60 cursor-pointer transition-colors group select-none"
                                            title="Clic para abrir detalle, editar o eliminar"
                                        >
                                            {/* ID */}
                                            <td className="px-4 py-3 whitespace-nowrap text-xs font-mono font-bold text-gray-500 group-hover:text-blue-600">
                                                #{report.id}
                                            </td>

                                            {/* Fecha y Hora */}
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="text-xs font-bold text-gray-800">{fechaFormateada}</div>
                                                <div className="text-[10px] font-mono text-gray-500">{horaFormateada}</div>
                                            </td>

                                            {/* Tipo de Registro */}
                                            <td className="px-4 py-3 whitespace-nowrap text-center">
                                                {tipoBadge}
                                            </td>

                                            {/* Referencia Producto */}
                                            <td className="px-5 py-3 whitespace-nowrap text-xs font-black text-[#254153]">
                                                {report.producto?.Referencia || (report.molde_manual ? `${report.molde_manual} (escrito)` : 'Sin Referencia')}{report.molde_escrito && <span className="ml-1 text-[9px] font-black uppercase text-amber-800 bg-amber-100 border border-amber-300 rounded px-1" title="Molde escrito a mano (no aparecía o estaba mal marcado)">Manual</span>}
                                                {planta.conLinea && (
                                                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold text-gray-500" onClick={e => e.stopPropagation()}>
                                                        {report.linea && <span>{report.linea}</span>}
                                                        {report.orden_fabricacion && <span>· OF {report.orden_fabricacion}</span>}
                                                        <button type="button" onClick={() => void alternarCedi(report)}
                                                            title={report.entrega_cedi ? 'Entregada a CEDI (clic para desmarcar)' : 'Marcar como entregada a CEDI'}
                                                            className={`px-1.5 rounded border text-[9px] font-black uppercase ${report.entrega_cedi ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-white text-gray-400 border-gray-300 hover:text-[#254153]'}`}>
                                                            {report.entrega_cedi ? '✓ CEDI' : 'CEDI'}
                                                        </button>
                                                    </div>
                                                )}
                                            </td>

                                            {/* Defectos */}
                                            <td className="px-5 py-3 text-xs">
                                                <div className="flex flex-wrap gap-1 max-w-md">
                                                    {defectNamesList.length > 0 ? (
                                                        defectNamesList.map((dName, idx) => (
                                                            <span 
                                                                key={idx} 
                                                                className="px-2 py-0.5 bg-gray-100 text-gray-800 rounded text-[11px] font-bold border border-gray-200"
                                                            >
                                                                {dName}
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span className="text-gray-400 italic text-xs">Sin especificar</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Molde */}
                                            <td className="px-4 py-3 whitespace-nowrap text-center text-xs font-bold">
                                                {moldeVal ? (
                                                    <span className="px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded text-[11px] font-black tracking-wide">
                                                        {moldeVal}
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-300">-</span>
                                                )}
                                            </td>

                                            {/* Registrado Por */}
                                            <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-600 font-semibold">
                                                {report.usuario_nombre}
                                            </td>

                                            {/* Evidencia Fotográfica */}
                                            <td className="px-4 py-3 whitespace-nowrap text-center" onClick={(e) => e.stopPropagation()}>
                                                {report.fotoUrl ? (
                                                    <button
                                                        onClick={() => setSelectedImage(report.fotoUrl || null)}
                                                        className="group relative inline-block w-9 h-9 rounded overflow-hidden border border-gray-300 hover:border-[#254153] shadow-xs transition-all"
                                                        title="Ver foto en tamaño completo"
                                                    >
                                                        <img
                                                            src={report.fotoUrl}
                                                            alt="Evidencia"
                                                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                                                        />
                                                        {(report.fotos?.length || 0) > 1 && <span className="absolute bottom-0 right-0 text-[9px] font-black bg-[#254153] text-white rounded-tl px-1">{report.fotos!.length}</span>}
                                                    </button>
                                                ) : (
                                                    <span className="text-gray-300 text-xs">-</span>
                                                )}
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                        )}

                        {/* Pagination Footer */}
                        <div className="bg-gray-50 border-t border-gray-200 px-4 py-3 flex items-center justify-between sm:px-6">
                            <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                                <div>
                                    <p className="text-xs text-gray-600">
                                        Mostrando página <span className="font-black text-[#254153]">{currentPage}</span> de{' '}
                                        <span className="font-black text-[#254153]">{totalPages}</span> ({planta.conOf ? `${gruposFv.length.toLocaleString('es-CO')} pieza(s) · ${sortedReports.length.toLocaleString('es-CO')} inspecciones` : `${sortedReports.length.toLocaleString('es-CO')} registros filtrados`})
                                    </p>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                        disabled={currentPage === 1}
                                        className="px-3 py-1.5 bg-white border border-gray-300 rounded text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shadow-2xs"
                                    >
                                        <ChevronLeft className="w-3.5 h-3.5" />
                                        Anterior
                                    </button>
                                    <span className="text-xs font-bold text-gray-500 px-2">
                                        {currentPage} / {totalPages}
                                    </span>
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                        disabled={currentPage === totalPages}
                                        className="px-3 py-1.5 bg-white border border-gray-300 rounded text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shadow-2xs"
                                    >
                                        Siguiente
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </main>

            {/* DETAIL MODAL */}
            {selectedDetailReport && !isEditing && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-gray-200">
                        {/* Header */}
                        <div className="bg-[#254153] text-white p-4 rounded-t-xl flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <History className="w-5 h-5 text-blue-300" />
                                <h3 className="font-black text-base uppercase tracking-wider">
                                    Detalle de Registro #{selectedDetailReport.id}
                                </h3>
                            </div>
                            <button
                                onClick={() => setSelectedDetailReport(null)}
                                className="text-gray-300 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-6 space-y-4">
                            {/* Product & Type */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-gray-100">
                                <div>
                                    <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider">Referencia de Producto</span>
                                    <span className="text-base font-black text-[#254153]">
                                        {selectedDetailReport.producto?.Referencia || (selectedDetailReport.molde_manual ? `${selectedDetailReport.molde_manual} (escrito a mano)` : `ID: ${selectedDetailReport.producto_id}`)}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider">Tipo de Evento</span>
                                    <span className="text-sm font-black">
                                        {getTipo(selectedDetailReport) === 'DESTRUCCION' ? (
                                            <span className="text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">Destrucción</span>
                                        ) : getTipo(selectedDetailReport) === 'SALDO' ? (
                                            <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">Saldo</span>
                                        ) : (
                                            <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">Defecto en Línea</span>
                                        )}
                                    </span>
                                </div>
                            </div>

                            {/* Defectos */}
                            <div>
                                <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider mb-2">Defecto(s) Registrado(s)</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {getDefectNames(selectedDetailReport).map((dName, idx) => (
                                        <span key={idx} className="px-3 py-1 bg-gray-100 text-[#254153] rounded text-xs font-bold border border-gray-300">
                                            {dName}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {/* Molde & Inspector */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2 border-y border-gray-100">
                                <div>
                                    <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider">Molde</span>
                                    <span className="text-sm font-bold text-gray-800">
                                        {selectedDetailReport.Molde || selectedDetailReport.molde || 'No especificado'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider">Registrado Por</span>
                                    <span className="text-sm font-bold text-gray-800">
                                        {selectedDetailReport.usuario_nombre}
                                    </span>
                                </div>
                            </div>

                            {/* Fecha y Hora */}
                            <div>
                                <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider">Fecha y Hora de Registro</span>
                                <span className="text-xs font-mono font-bold text-gray-600">
                                    {new Date(selectedDetailReport.created_at.endsWith('Z') || selectedDetailReport.created_at.includes('+') ? selectedDetailReport.created_at : selectedDetailReport.created_at + 'Z').toLocaleString('es-CO', {
                                        dateStyle: 'full',
                                        timeStyle: 'medium',
                                        timeZone: 'America/Bogota'
                                    })}
                                </span>
                            </div>

                            {/* Foto de Evidencia */}
                            {selectedDetailReport.fotoUrl && (
                                <div>
                                    <span className="text-[10px] font-black uppercase text-gray-400 block tracking-wider mb-2">Evidencia Fotográfica</span>
                                    <div 
                                        onClick={() => setSelectedImage(selectedDetailReport.fotoUrl || null)}
                                        className="relative rounded-lg overflow-hidden border border-gray-300 bg-gray-100 max-h-64 flex items-center justify-center cursor-pointer group"
                                    >
                                        <img
                                            src={selectedDetailReport.fotoUrl}
                                            alt="Evidencia"
                                            className="max-h-64 object-contain group-hover:scale-105 transition-transform"
                                        />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1">
                                            <ZoomIn className="w-4 h-4" /> Ampliar foto
                                        </div>
                                    </div>
                                    {(selectedDetailReport.fotos?.length || 0) > 1 && (
                                        <div className="mt-2 grid grid-cols-5 gap-1.5">
                                            {selectedDetailReport.fotos!.map((u, i) => (
                                                <button key={i} type="button" onClick={() => setSelectedImage(u)} title={`Foto ${i + 1}`}
                                                    className="aspect-square rounded overflow-hidden border border-gray-300 hover:border-[#254153]">
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={u} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Actions Footer: EDIT & DELETE */}
                        <div className="bg-gray-50 px-6 py-4 rounded-b-xl border-t border-gray-200 flex items-center justify-between gap-3">
                            <button
                                onClick={() => handleDeleteReport(selectedDetailReport)}
                                disabled={isDeleting}
                                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                            >
                                <Trash2 className="w-4 h-4" />
                                <span>Eliminar Registro</span>
                            </button>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => handleStartEdit(selectedDetailReport)}
                                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all"
                                >
                                    <Edit className="w-4 h-4" />
                                    <span>Editar Registro</span>
                                </button>
                                <button
                                    onClick={() => setSelectedDetailReport(null)}
                                    className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 rounded font-black text-xs uppercase tracking-wider shadow-2xs transition-all"
                                >
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* EDIT MODAL */}
            {selectedDetailReport && isEditing && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto border border-gray-200">
                        {/* Header */}
                        <div className="bg-[#254153] text-white p-4 rounded-t-xl flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Edit className="w-5 h-5 text-blue-300" />
                                <h3 className="font-black text-base uppercase tracking-wider">
                                    Editar Registro #{selectedDetailReport.id}
                                </h3>
                            </div>
                            <button
                                onClick={() => setIsEditing(false)}
                                className="text-gray-300 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Form */}
                        <div className="p-6 space-y-4">
                            {/* Product Reference */}
                            <div>
                                <label className="text-[11px] font-black uppercase text-gray-700 block mb-1">
                                    Referencia de Producto
                                </label>
                                <select
                                    value={editProductId}
                                    onChange={(e) => setEditProductId(Number(e.target.value))}
                                    className="w-full bg-white border border-gray-300 rounded px-3 py-2 text-xs font-bold text-[#254153] focus:border-[#254153] outline-none"
                                >
                                    <option value={0}>-- Seleccionar Referencia --</option>
                                    {productsCatalog.map(p => (
                                        <option key={p.id} value={p.id}>{p.Referencia}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Molde */}
                            <div>
                                <label className="text-[11px] font-black uppercase text-gray-700 block mb-1">
                                    Referencia de Molde
                                </label>
                                <input
                                    type="text"
                                    value={editMolde}
                                    onChange={(e) => setEditMolde(e.target.value)}
                                    placeholder="Ej: M-102"
                                    className="w-full bg-white border border-gray-300 rounded px-3 py-2 text-xs font-bold text-[#254153] focus:border-[#254153] outline-none uppercase"
                                />
                            </div>

                            {/* Defectos */}
                            <div>
                                <label className="text-[11px] font-black uppercase text-gray-700 block mb-1">
                                    Defectos Asignados
                                </label>
                                <div className="flex flex-wrap gap-1.5 mb-2 p-2 bg-gray-50 border border-gray-200 rounded min-h-[40px]">
                                    {editDefectsList.length === 0 ? (
                                        <span className="text-xs text-gray-400 italic">No hay defectos asignados</span>
                                    ) : (
                                        editDefectsList.map((dName, idx) => (
                                            <span key={idx} className="px-2.5 py-1 bg-white border border-gray-300 rounded text-xs font-bold text-[#254153] flex items-center gap-1 shadow-2xs">
                                                <span>{dName}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setEditDefectsList(prev => prev.filter((_, i) => i !== idx))}
                                                    className="text-red-500 hover:text-red-700"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </span>
                                        ))
                                    )}
                                </div>

                                {/* Add defect from catalog */}
                                <div className="flex gap-2">
                                    <select
                                        value={editSelectedDefectInput}
                                        onChange={(e) => setEditSelectedDefectInput(e.target.value)}
                                        className="flex-1 bg-white border border-gray-300 rounded px-2.5 py-1.5 text-xs font-medium text-gray-700"
                                    >
                                        <option value="">-- Agregar defecto del catálogo --</option>
                                        {defectsCatalog.map(d => {
                                            const name = d.defecto || d.Defecto || d.nombre || d.Nombre || ''
                                            return <option key={d.id} value={name}>{name}</option>
                                        })}
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (editSelectedDefectInput && !editDefectsList.includes(editSelectedDefectInput)) {
                                                setEditDefectsList(prev => [...prev, editSelectedDefectInput])
                                                setEditSelectedDefectInput('')
                                            }
                                        }}
                                        className="px-3 py-1.5 bg-[#254153] text-white text-xs font-bold rounded hover:bg-black transition-colors"
                                    >
                                        Agregar
                                    </button>
                                </div>
                            </div>

                            {/* Foto */}
                            <div>
                                <label className="text-[11px] font-black uppercase text-gray-700 block mb-1">
                                    Foto de Evidencia
                                </label>
                                <input
                                    type="file"
                                    accept="image/*"
                                    ref={editFileInputRef}
                                    className="hidden"
                                    onChange={(e) => {
                                        if (e.target.files && e.target.files[0]) {
                                            setEditPhotoFile(e.target.files[0])
                                        }
                                    }}
                                />
                                <div className="flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => editFileInputRef.current?.click()}
                                        className="px-3 py-2 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded text-xs font-bold text-[#254153] flex items-center gap-1.5"
                                    >
                                        <Camera className="w-4 h-4" />
                                        <span>{editPhotoFile ? 'Cambiar archivo seleccionado' : 'Subir / Tomar nueva foto'}</span>
                                    </button>
                                    {editPhotoFile ? (
                                        <span className="text-xs font-bold text-green-600 truncate max-w-xs">
                                            {editPhotoFile.name}
                                        </span>
                                    ) : selectedDetailReport.fotoUrl ? (
                                        <span className="text-xs text-gray-500">Conserva la foto actual</span>
                                    ) : (
                                        <span className="text-xs text-gray-400">Sin foto actualmente</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="bg-gray-50 px-6 py-4 rounded-b-xl border-t border-gray-200 flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setIsEditing(false)}
                                className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 rounded font-black text-xs uppercase tracking-wider shadow-2xs"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveEdit}
                                disabled={isSavingEdit}
                                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-black text-xs uppercase tracking-wider shadow-sm transition-all disabled:opacity-50"
                            >
                                {isSavingEdit ? 'Guardando...' : 'Guardar Cambios'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* FULLSCREEN IMAGE MODAL */}
            {selectedImage && (
                <div 
                    className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 cursor-pointer"
                    onClick={() => setSelectedImage(null)}
                >
                    <div className="relative max-w-3xl max-h-[85vh] w-full flex flex-col items-center">
                        <button
                            onClick={() => setSelectedImage(null)}
                            className="absolute -top-10 right-0 text-white hover:text-gray-300 p-1"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <img 
                            src={selectedImage} 
                            alt="Evidencia fotográfica ampliada" 
                            className="max-h-[80vh] max-w-full object-contain rounded-lg shadow-2xl" 
                            onClick={(e) => e.stopPropagation()}
                        />
                    </div>
                </div>
            )}

            {/* POPUP DE CONFIRMACIÓN DE ELIMINACIÓN */}
            {deleteConfirmReport && (
                <div className="fixed inset-0 bg-black/60 z-[70] backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
                    <div className="bg-white rounded-xl shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-150">
                        <div className="p-6">
                            <div className="flex items-start gap-4">
                                <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shrink-0 text-red-600">
                                    <AlertTriangle className="w-6 h-6" />
                                </div>
                                <div className="flex-1">
                                    <h3 className="text-base font-black text-[#254153] uppercase tracking-wide">
                                        ¿Eliminar este registro?
                                    </h3>
                                    <p className="text-xs text-gray-600 mt-2 leading-relaxed">
                                        ¿Estás seguro de que deseas eliminar permanentemente el registro{' '}
                                        <span className="font-black text-red-600">#{deleteConfirmReport.id}</span>
                                        {deleteConfirmReport.producto?.Referencia && (
                                            <> ({deleteConfirmReport.producto.Referencia})</>
                                        )}? Esta acción removerá el reporte de la base de datos y no se puede deshacer.
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDeleteConfirmReport(null)}
                                disabled={isDeleting}
                                className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 rounded font-black text-xs uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={confirmDeleteReport}
                                disabled={isDeleting}
                                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isDeleting ? 'Eliminando...' : 'Sí, Eliminar'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
