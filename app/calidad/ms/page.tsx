'use client'


import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { Camera, X, Settings, Archive, Trash2, History, ClipboardList, BarChart2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { DefectCard } from '@/components/calidad/DefectCard'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { DefectsSettingsModal } from '@/components/calidad/DefectsSettingsModal'
import { usePermisosCalidadMs } from '@/lib/calidad/usePermisosCalidadMs'
import { HourlyInspectionChart } from '@/components/calidad/HourlyInspectionChart'
import Header from '@/components/opt-sistemica/Header'
import { CalidadMsNavButtons } from '@/components/calidad/CalidadMsNavButtons'
import { BrokenSinkIcon } from '@/components/icons/BrokenSinkIcon'
import { usePlantaCalidad, defectoCuenta } from '@/lib/calidad/plantaCalidad'
import { esGaranteSP } from '@/lib/sistema-produccion/reglas'
import { permisosCalidadRmold } from '@/lib/calidad/permisos'

// Registro de defectos en línea de Calidad MS y de Calidad RMOLD (misma pantalla; la ruta decide la planta).
// RMOLD: la referencia es el tipo de molde y, opcional, el serial del molde.
// Opción al final de la lista de moldes (RMOLD) para escribir el molde a mano
const NO_APARECE = '✍️ No aparece – escribir a mano'

export default function CalidadMsReportPage() {
    const router = useRouter()
    const planta = usePlantaCalidad()
    const [moldesTipo, setMoldesTipo] = useState<{ id: number; serial: string }[]>([])
    const [selectedMolde, setSelectedMolde] = useState<string>('')
    // RMOLD: si el molde no aparece o está mal marcado, se escribe a mano (nombre y serial) o solo el serial
    const [moldeManual, setMoldeManual] = useState(false)
    const [serialManual, setSerialManual] = useState(false)
    const [nombreManual, setNombreManual] = useState('')
    const [serialEscrito, setSerialEscrito] = useState('')
    const [claveSelect, setClaveSelect] = useState(0)
    // FV: línea (L1 / L2) y número de la orden de fabricación (si existe en FV, trae la referencia)
    const [linea, setLinea] = useState('')
    const [ordenFab, setOrdenFab] = useState('')
    const [ifiLineas, setIfiLineas] = useState<{ linea: string; ifi: number; total: number }[]>([])
    const buscarOrdenFv = async (of: string) => {
        const t = of.trim()
        if (!planta.conLinea || !t) return
        const { data } = await supabase.from('ordenes_fabricacion_fv').select('producto_sku').eq('orden_fabricacion', t).limit(1).maybeSingle()
        const sku = (data as { producto_sku?: string } | null)?.producto_sku
        const prod = sku ? products.find(p => (p as { sku?: string }).sku === sku) : null
        if (prod) { setSelectedProduct(prod.id.toString()); setClaveSelect(k => k + 1) }
    }
    const limpiarManual = () => { setMoldeManual(false); setSerialManual(false); setNombreManual(''); setSerialEscrito(''); setClaveSelect(k => k + 1) }
    const [user, setUser] = useState<User | null>(null)

    interface User {
        id: string
        email?: string
        localId?: number
    }
    const [loading, setLoading] = useState(true)
    const [products, setProducts] = useState<ProducloMS[]>([])
    const [defects, setDefects] = useState<DefectoMS[]>([])
    const [todaysReports, setTodaysReports] = useState<Record<string, string | number | null | undefined>[]>([])

    interface ProducloMS {
        id: number
        Referencia: string
    }

    interface DefectoMS {
        id: number
        defecto?: string
        Defecto?: string
        nombre?: string
        Nombre?: string
        Al_amarilla?: number
        Al_roja?: number
        Al_azul?: number
        Requiere_Foto?: boolean
        Requiere_Referencia_Molde?: boolean
    }
    const [stats, setStats] = useState({
        buenos: 0,
        defectuosos: 0,
        total: 0,
        ifi: 0,
        saldos: 0
    })

    const [selectedProduct, setSelectedProduct] = useState<string>('')
    const [selectedDefects, setSelectedDefects] = useState<Record<number, boolean>>({})

    const [photoFile, setPhotoFile] = useState<File | null>(null)
    // FV: varias fotos por pieza (hasta planta.maxFotos) en una ventana antes de guardar
    const [fotosVarias, setFotosVarias] = useState<File[]>([])
    const [ventanaFotos, setVentanaFotos] = useState(false)
    const moldeRefFotos = useRef<string | undefined>(undefined)
    const camaraVariasRef = useRef<HTMLInputElement>(null)
    const adjuntarVariasRef = useRef<HTMLInputElement>(null)
    const agregarFotos = (lista: FileList | null) => {
        if (!lista) return
        const max = planta.maxFotos || 1
        setFotosVarias(prev => [...prev, ...Array.from(lista)].slice(0, max))
    }
    const [isUploading, setIsUploading] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [isSettingsOpen, setIsSettingsOpen] = useState(false)
    const [showHourlyChart, setShowHourlyChart] = useState(false)
    // Permisos por botón: sin "Registro" pero con "Hora a hora" se ve solo la gráfica
    const { permisos: permisosMs } = usePermisosCalidadMs()
    const soloHoraAHora = !!permisosMs && !permisosMs.registro
    const configEditable = permisosMs?.configuracion === 'editar'
    const [hasSettingsPermission, setHasSettingsPermission] = useState(false)
    const [hasSaldosPermission, setHasSaldosPermission] = useState(false)
    
    // New states for custom Molde prompt
    const [isMoldeModalOpen, setIsMoldeModalOpen] = useState(false)
    const [moldeInputValue, setMoldeInputValue] = useState('')

    const fetchData = useCallback(async () => {
        const { data: userData } = await supabase.auth.getUser()
        if (!userData.user) {
            router.push('/login')
            return
        }
        
        const { data: localUser } = await supabase
            .from('usuarios')
            .select('id, permisos, correo, nombre, rol')
            .eq('uuid', userData.user.id)
            .single()

        const permRmold = planta.id === 'rmold' ? permisosCalidadRmold(localUser) : null
        const sinAcceso = permRmold ? !(permRmold.registro || permRmold.hora_a_hora) : !localUser?.permisos?.calidad?.ms
        if (sinAcceso) {
            router.push('/home')
            return
        }

        setUser({
            id: userData.user.id,
            email: userData.user.email,
            localId: localUser?.id
        })

        if (localUser?.permisos?.calidad) {
            setHasSettingsPermission(!!localUser.permisos.calidad.configurar_defectos)
            setHasSaldosPermission(!!localUser.permisos.calidad.saldos_y_destrucciones)
        }

        // FV: productos de las OF nuevas a la lista de referencias (la vista de OF no admite disparadores)
        if (planta.conLinea) { try { await supabase.rpc('fv_referencias_sincronizar') } catch { /* si falla, quedan las referencias que ya había */ } }
        const [productsRes, defectsRes, reportsRes] = await Promise.all([
            supabase.from(planta.tReferencias).select('*').order('Referencia'),
            supabase.from(planta.tDefectos).select('*').order('id'),
            supabase.from(planta.vDia).select('*')
        ])

        if (productsRes.data) setProducts(productsRes.data)
        if (defectsRes.data) setDefects(defectsRes.data)
        if (reportsRes.data) {
            setTodaysReports(reportsRes.data)
            
            // Defectos que no hacen defectuosa la pieza (MS: Opaco y los de logística; RMOLD: ninguno)
            const isIgnoredDefect = (defectName: string) => !defectoCuenta(planta, defectName)
            
            const total = reportsRes.data.length
            const defectuosos = reportsRes.data.filter(r => {
                if (!r.defectos_lista || r.defectos_lista === '') return false
                const defects = String(r.defectos_lista).split(',').map(s => s.trim())
                return defects.some(d => !isIgnoredDefect(d))
            }).length
            const buenos = total - defectuosos
            const ifi = total > 0 ? (buenos / total) * 100 : 0
            // Saldos y destrucciones del día (mismo criterio de la pantalla de Saldos)
            const saldos = reportsRes.data.filter(r => /saldo|destrucci/i.test(String(r.defectos_lista || ''))).length
            setStats({ buenos, defectuosos, total, ifi, saldos })
            if (planta.conLinea) {
                const ids = reportsRes.data.map(r => r.id).filter(Boolean)
                const { data: lineas } = ids.length ? await supabase.from(planta.tReportes).select('id, linea').in('id', ids) : { data: [] }
                const lineaDe = new Map(((lineas || []) as { id: number; linea: string | null }[]).map(x => [x.id, x.linea || '']))
                setIfiLineas(['L1', 'L2'].map(l => {
                    const rs = reportsRes.data.filter(r => lineaDe.get(Number(r.id)) === l)
                    const malas = rs.filter(r => String(r.defectos_lista || '').split(',').map(x => x.trim()).filter(Boolean).some(d => !isIgnoredDefect(d))).length
                    return { linea: l, total: rs.length, ifi: rs.length ? ((rs.length - malas) / rs.length) * 100 : 0 }
                }))
            }
        }

        setLoading(false)
    }, [router, planta])

    useEffect(() => {
        const load = async () => {
            await fetchData()
            if (typeof window !== 'undefined') {
                const params = new URLSearchParams(window.location.search)
                if (params.get('chart') === 'true') {
                    setShowHourlyChart(true)
                }
                if (params.get('settings') === 'true') {
                    setIsSettingsOpen(true)
                }
            }
        }
        void load()
    }, [fetchData])

    const getDefectCount = (defectName: string) => {
        if (!todaysReports || !defectName) return 0
        let count = 0
        todaysReports.forEach(report => {
            const defectos = String(report.defectos_lista || '')
            if (defectos.toLowerCase().includes(defectName.toLowerCase())) {
                count++
            }
        })
        return count
    }

    const handleToggleDefect = (id: number) => {
        setSelectedDefects(prev => ({
            ...prev,
            [id]: !prev[id]
        }))
    }

    const executeSave = async (fileToUpload: File | null = photoFile, moldeRef?: string, variasFotos: File[] = []) => {
        if (!selectedProduct && !moldeManual) return
        
        const selectedDefectsList = defects.filter(d => selectedDefects[d.id])
        const selectedDefectNames = selectedDefectsList.map(d => ({ 
            id: d.id, 
            defecto: d.defecto || d.Defecto || d.nombre || d.Nombre 
        }))

        setIsUploading(true)
        let fotoUrl = null

        if (fileToUpload) {
            const fileName = `${planta.carpetaFotos}/${Date.now()}-${fileToUpload.name.replace(/[^a-zA-Z0-9.\-_]/g, '')}`
            const { error: uploadError } = await supabase.storage
                .from('fichas-media')
                .upload(fileName, fileToUpload)

            if (uploadError) {
                console.error('Error uploading photo:', uploadError)
                alert('Error al subir la foto')
                setIsUploading(false)
                return
            }

            const { data } = supabase.storage.from('fichas-media').getPublicUrl(fileName)
            fotoUrl = data.publicUrl
        }
        // FV: todas las fotos (la primera también queda como foto principal)
        const fotosUrls: string[] = []
        for (const [i, f] of variasFotos.entries()) {
            const nombre = `${planta.carpetaFotos}/${Date.now()}-${i + 1}-${f.name.replace(/[^a-zA-Z0-9.\-_]/g, '')}`
            const { error: eF } = await supabase.storage.from('fichas-media').upload(nombre, f)
            if (eF) { console.error('Error uploading photo:', eF); alert(`Error al subir la foto ${i + 1}`); setIsUploading(false); return }
            fotosUrls.push(supabase.storage.from('fichas-media').getPublicUrl(nombre).data.publicUrl)
        }
        if (fotosUrls.length) fotoUrl = fotosUrls[0]

        const escrito = planta.conSerial && (moldeManual || serialManual)
        const reportData = {
            producto_id: moldeManual ? null : parseInt(selectedProduct),
            create_by: user?.localId,
            defecto: selectedDefectNames,
            created_at: new Date().toISOString(),
            ...(fotoUrl ? { fotoUrl } : {}),
            ...(fotosUrls.length ? { fotos: fotosUrls } : {}),
            // FV: línea y número de la orden
            ...(planta.conLinea ? { linea, orden_fabricacion: ordenFab.trim() || null } : {}),
            ...(moldeRef ? { Molde: moldeRef } : {}),
            // RMOLD: serial del molde revisado (opcional)
            ...(planta.conSerial && selectedMolde && !escrito ? { Molde: moldesTipo.find(m => String(m.id) === selectedMolde)?.serial ?? moldeRef, molde_id: parseInt(selectedMolde) } : {}),
            // Molde escrito a mano (no aparece o está mal marcado): nombre (si no se escogió de la lista) y serial
            ...(escrito ? { Molde: serialEscrito.trim(), molde_id: null, molde_manual: moldeManual ? nombreManual.trim() : null, molde_escrito: true } : {})
        }

        const { error } = await supabase.from(planta.tReportes).insert(reportData)
        
        setIsUploading(false)
        
        if (error) {
            console.error('Error saving report:', error)
            // Mensaje con la causa real (p. ej. una columna nueva que falta crear en la base)
            const falta = /molde_manual|molde_escrito/.test(error.message || '') ? '\n\nFalta ejecutar rmold_molde_manual.sql en Supabase.'
                : /linea|orden_fabricacion|entrega_cedi|fotos/.test(error.message || '') ? '\n\nFalta ejecutar calidad_fv.sql en Supabase.' : ''
            alert(`Error al guardar el reporte: ${error.message}${falta}`)
        } else {
            setLoading(true)
            await fetchData()
            setSelectedDefects({})
            setSelectedProduct('')
            setSelectedMolde('')
            setMoldesTipo([])
            setPhotoFile(null)
            setFotosVarias([])
            setVentanaFotos(false)
            limpiarManual()
            setOrdenFab('')
        }
    }

    const handleSave = async () => {
        if (moldeManual && (!nombreManual.trim() || !serialEscrito.trim())) {
            alert('Escriba el nombre del molde y su serial.')
            return
        }
        if (serialManual && !serialEscrito.trim()) {
            alert('Escriba el serial del molde.')
            return
        }
        if (!selectedProduct && !moldeManual) {
            alert('Por favor selecciona un producto')
            return
        }
        if (planta.conLinea && !linea) {
            alert('Seleccione la línea (L1 o L2).')
            return
        }
        // Molde escrito a mano: ya se tiene el molde, no se pide la referencia
        if (planta.conSerial && (moldeManual || serialManual)) {
            await continueSave(serialEscrito.trim())
            return
        }

        const selectedDefectsList = defects.filter(d => selectedDefects[d.id])
        
        // RMOLD: todo registro exige el molde. Se escoge el serial; si el tipo no tiene seriales, se escribe la referencia.
        if (planta.moldeObligatorio && !selectedMolde && moldesTipo.length > 0) {
            alert('Seleccione el serial del molde revisado: en Reparación de Moldes es obligatorio.')
            return
        }
        // En RMOLD, si ya se escogió el serial no se vuelve a pedir la referencia del molde
        const requiresMolde = planta.moldeObligatorio
            ? !selectedMolde
            : selectedDefectsList.some(d => d.Requiere_Referencia_Molde) && !(planta.conSerial && selectedMolde)
        if (requiresMolde) {
            setMoldeInputValue('')
            setIsMoldeModalOpen(true)
            return
        }

        await continueSave(undefined)
    }

    const continueSave = async (moldeRef?: string) => {
        const selectedDefectsList = defects.filter(d => selectedDefects[d.id])
        const requiresPhoto = selectedDefectsList.some(d => d.Requiere_Foto)
        
        if (requiresPhoto && planta.maxFotos) {
            // FV: ventana para tomar o adjuntar varias fotos antes de guardar
            moldeRefFotos.current = moldeRef
            setFotosVarias([])
            setVentanaFotos(true)
            return
        }
        if (requiresPhoto && !photoFile) {
            // Trigger photo capture automatically instead of alerting
            moldeRefForUpload.current = moldeRef
            fileInputRef.current?.click()
            return
        }

        await executeSave(photoFile, moldeRef)
    }

    const handleMoldeSubmit = () => {
        if (moldeInputValue.trim() === '') {
            alert('La referencia del molde es obligatoria para estos defectos.')
            return
        }
        setIsMoldeModalOpen(false)
        void continueSave(moldeInputValue.trim())
    }

    const moldeRefForUpload = useRef<string | undefined>(undefined)

    const handleSaveSettings = async (updatedDefects: DefectoMS[]) => {
        if (!configEditable) return
        try {
            // Update each defect in supabase.
            // Ideally this would be a bulk upsert.
            const updates = updatedDefects.map(d => ({
                id: d.id,
                Al_amarilla: d.Al_amarilla,
                Al_azul: d.Al_azul,
                Al_roja: d.Al_roja,
                Requiere_Foto: d.Requiere_Foto,
                Requiere_Referencia_Molde: planta.moldeObligatorio ? true : d.Requiere_Referencia_Molde,
            }))
            
            const { error } = await supabase.from(planta.tDefectos).upsert(updates)
            
            if (error) {
                console.error('Error updating defects settings:', error)
                alert('Error al guardar la configuración')
            } else {
                alert('Configuración guardada exitosamente')
                await fetchData()
            }
        } catch (err) {
            console.error(err)
            alert('Error inesperado al guardar')
        }
    }

    if (loading) {
        return (
            <div className="min-h-screen bg-[#254153] flex items-center justify-center">
                <div className="flex flex-col items-center">
                    <div className="w-16 h-16 border-2 border-white/20 border-t-white rounded-full animate-spin mb-4" />
                    <div className="text-white text-xs font-black tracking-[0.5em] uppercase animate-pulse">Initializing System</div>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-white flex flex-col font-sans">
            {/* Header unificado estilo FIRPLAK con altura compacta h-14 */}
            <Header
                title={planta.titulo}
                subtitle=""
                compact={true}
                userEmail={user?.email}
                showLogout={true}
                onLogout={() => supabase.auth.signOut().then(() => router.push('/login'))}
            />

            {/* Barra de controles (nivel 2): una sola fila desde 1200 px (pantallas a zoom 100 % ≈ 1266 px) */}
            {/* En pantallas angostas la barra se divide en filas para no desbordar la página */}
            <div className="bg-gray-50 border-b border-gray-200 py-1.5 min-[1200px]:py-0 min-[1200px]:h-10 sticky top-[48px] z-40 flex items-center shadow-xs">
                <div className="max-w-[1800px] w-full mx-auto px-3 sm:px-4 flex flex-wrap items-center justify-between min-[1200px]:grid min-[1200px]:grid-cols-[minmax(min-content,1fr)_auto_minmax(max-content,1fr)] min-[1200px]:gap-4 gap-2 relative min-[1200px]:h-full">
                    {/* Left: Product Selector & Save button (oculto si el usuario solo ve Hora a hora) */}
                    {soloHoraAHora ? <div /> : (
                    <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto sm:flex-1 min-w-0 sm:min-w-min min-[1200px]:max-w-[520px] 2xl:max-w-[600px]">
                        {planta.conSerial && moldeManual ? (
                            <div className="flex-1 min-w-[160px] flex items-center gap-1">
                                <input value={nombreManual} onChange={e => setNombreManual(e.target.value)} placeholder="Nombre del molde (escrito)" autoFocus
                                    title="El molde no aparece o está mal marcado: escriba su nombre"
                                    className="flex-1 min-w-0 h-7 bg-amber-50 border border-amber-400 rounded px-2.5 text-[#254153] font-bold text-[11px] outline-none focus:ring-2 focus:ring-amber-200" />
                                <button type="button" onClick={limpiarManual} title="Volver a la lista de moldes"
                                    className="h-7 px-1.5 rounded border border-gray-300 bg-white text-gray-500 hover:text-[#254153] text-[11px] font-bold shrink-0">✕</button>
                            </div>
                        ) : (
                        <div className="flex-1 min-w-[160px] [contain:inline-size]">
                            <SearchableSelect
                                key={claveSelect}
                                name="producto"
                                options={planta.conSerial ? [...products.map((p) => p.Referencia), NO_APARECE] : products.map((p) => p.Referencia)}
                                placeholder={planta.placeholderReferencia}
                                defaultValue={products.find(p => p.id.toString() === selectedProduct)?.Referencia || ''}
                                onValueChange={(val) => {
                                    if (planta.conSerial && val === NO_APARECE) {
                                        setSelectedProduct(''); setSelectedMolde(''); setMoldesTipo([]); setSerialManual(false)
                                        setMoldeManual(true)
                                        return
                                    }
                                    const product = products.find(p => p.Referencia === val)
                                    setSerialManual(false); setSerialEscrito('')
                                    setSelectedProduct(product ? product.id.toString() : '')
                                    // RMOLD: seriales del tipo de molde escogido
                                    setSelectedMolde('')
                                    setMoldesTipo([])
                                    if (planta.conSerial && product) {
                                        void supabase.from('moldes').select('id, serial').eq('tipo_molde_id', product.id).neq('estado', 'Destruido').order('serial')
                                            .then(({ data }) => setMoldesTipo((data || []).map(m => ({ id: m.id, serial: String(m.serial ?? '') }))))
                                    }
                                }}
                                className="w-full h-7 bg-white border border-gray-300 rounded px-2.5 text-[#254153] font-bold text-[11px] focus:border-[#254153] outline-none transition-all flex items-center"
                            />
                        </div>
                        )}
                        {planta.conLinea && (<>
                            <select value={linea} onChange={e => setLinea(e.target.value)} title="Línea (obligatoria)"
                                className={`h-7 w-[70px] shrink-0 bg-white border rounded px-1.5 text-[#254153] font-bold text-[11px] outline-none ${linea ? 'border-gray-300' : 'border-amber-400'}`}>
                                <option value="">Línea…</option>
                                <option value="L1">L1</option>
                                <option value="L2">L2</option>
                            </select>
                            <input value={ordenFab} onChange={e => setOrdenFab(e.target.value)} onBlur={e => void buscarOrdenFv(e.target.value)}
                                placeholder="N.º orden" inputMode="numeric" title="Número de la orden de fabricación (si existe en FV, se escoge sola la referencia)"
                                className="h-7 w-[84px] shrink-0 bg-white border border-gray-300 rounded px-2 text-[#254153] font-bold text-[11px] outline-none" />
                        </>)}
                        {planta.conSerial && (moldeManual || serialManual ? (
                            <div className="flex items-center gap-1 shrink-0">
                                <input value={serialEscrito} onChange={e => setSerialEscrito(e.target.value)} placeholder="Serial (escrito)" autoFocus={serialManual}
                                    title="Serial del molde escrito a mano"
                                    className="h-7 w-28 bg-amber-50 border border-amber-400 rounded px-2 text-[#254153] font-bold text-[11px] outline-none focus:ring-2 focus:ring-amber-200" />
                                {serialManual && <button type="button" onClick={() => { setSerialManual(false); setSerialEscrito('') }} title="Volver a la lista de seriales"
                                    className="h-7 px-1.5 rounded border border-gray-300 bg-white text-gray-500 hover:text-[#254153] text-[11px] font-bold">✕</button>}
                            </div>
                        ) : (
                            <select value={selectedMolde} onChange={e => { if (e.target.value === '__escribir') { setSelectedMolde(''); setSerialManual(true); return } setSelectedMolde(e.target.value) }} disabled={!selectedProduct}
                                title={planta.moldeObligatorio ? 'Serial del molde revisado (obligatorio)' : 'Serial del molde revisado (opcional)'}
                                className="h-7 w-28 shrink-0 bg-white border border-gray-300 rounded px-1.5 text-[#254153] font-bold text-[11px] outline-none disabled:opacity-50">
                                <option value="">{selectedProduct && !moldesTipo.length ? 'Sin seriales' : 'Serial…'}</option>
                                {moldesTipo.map(m => <option key={m.id} value={m.id}>{m.serial}</option>)}
                                <option value="__escribir">✍️ No aparece – escribir</option>
                            </select>
                        ))}

                        <button
                            onClick={handleSave}
                            disabled={isUploading}
                            className={`h-7 flex items-center space-x-1.5 px-2.5 text-white font-black uppercase tracking-wider text-[10px] transition-all rounded shadow-sm shrink-0 ${isUploading ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#254153] hover:bg-black'}`}
                        >
                            {isUploading ? (
                                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                            ) : (
                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z" />
                                </svg>
                            )}
                            <span>{isUploading ? 'Guardando...' : 'Ejecutar'}</span>
                        </button>
                    </div>
                    )}

                    {/* Center: Nav Buttons - Exactly Centered with Firplak Logo */}
                    <div className="order-3 min-[1200px]:order-none w-full min-[1200px]:w-auto flex justify-center z-20">
                        <CalidadMsNavButtons
                            activeTab="registro"
                            onOpenSettings={() => setIsSettingsOpen(true)}
                            onToggleChart={() => !soloHoraAHora && setShowHourlyChart(prev => !prev)}
                            hasSettingsPermission={hasSettingsPermission}
                            isChartActive={showHourlyChart || soloHoraAHora}
                            isSettingsActive={isSettingsOpen}
                        />
                    </div>

                    {/* Hidden Photo Upload Input */}
                    <input 
                        type="file" 
                        accept="image/*" 
                        capture="environment" 
                        ref={fileInputRef} 
                        className="hidden" 
                        onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                                const file = e.target.files[0]
                                setPhotoFile(file)
                                // Execute save automatically after picking a photo
                                void executeSave(file, moldeRefForUpload.current)
                                moldeRefForUpload.current = undefined
                            }
                        }}
                    />

                    {/* Right: Quick Metrics */}
                    <div className="order-2 min-[1200px]:order-none flex flex-wrap items-center justify-center sm:justify-end gap-x-2.5 gap-y-1 2xl:gap-x-4 w-full sm:w-auto sm:ml-auto min-[1200px]:ml-0 min-[1200px]:justify-self-end min-w-0">
                        <div className="flex items-center space-x-1">
                            <div className="w-4 h-4 rounded-full bg-[#36A284] flex items-center justify-center text-white">
                                <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                            </div>
                            <span className="text-sm 2xl:text-base font-bold text-[#36A284]">{stats.buenos}</span>
                            <span className="text-[10px] font-medium text-gray-500">Buenos</span>
                        </div>
                        <div className="flex items-center space-x-1">
                            <div className="w-4 h-4 rounded-full bg-[#F24E4E] flex items-center justify-center text-white font-bold text-[10px]">
                                !
                            </div>
                            <span className="text-sm 2xl:text-base font-bold text-[#F24E4E]">{stats.defectuosos}</span>
                            <span className="text-[10px] font-medium text-gray-500">Defectuosos</span>
                        </div>
                        {planta.saldos && (
                        <div className="flex items-center space-x-1" title="Saldos y destrucciones del día">
                            <BrokenSinkIcon className="w-4 h-4" />
                            <span className="text-sm 2xl:text-base font-bold text-[#254153]">{stats.saldos}</span>
                        </div>
                        )}
                        <div className="flex items-center">
                            <span className="text-sm 2xl:text-base font-bold text-[#36A284]">IFI: {stats.ifi.toFixed(1)}%</span>
                            {planta.conLinea && ifiLineas.map(x => <span key={x.linea} className="text-[11px] font-bold text-[#254153] whitespace-nowrap" title={`${x.total} pieza(s) de la línea ${x.linea} hoy`}>{x.linea}: {x.total ? `${x.ifi.toFixed(1)}%` : '—'}</span>)}
                        </div>
                        <div className="flex items-center">
                            <span className="text-sm 2xl:text-base font-bold text-gray-800">Total: {stats.total}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Hour-by-Hour Indicator */}
            {(showHourlyChart || soloHoraAHora) && (
                <HourlyInspectionChart reports={todaysReports} />
            )}

            {/* Grid */}
            {!soloHoraAHora && (
            <main className="flex-1 w-full bg-white p-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                    {defects.map((defect, index) => {
                        const defectName = defect.defecto || defect.Defecto || defect.nombre || defect.Nombre || 'Defecto'
                        const count = getDefectCount(defectName)
                        let alarmColor: 'none' | 'yellow' | 'blue' | 'red' = 'none'
                        if (defect.Al_roja && count >= defect.Al_roja) {
                            alarmColor = 'red'
                        } else if (defect.Al_azul && count >= defect.Al_azul) {
                            alarmColor = 'blue'
                        } else if (defect.Al_amarilla && count >= defect.Al_amarilla) {
                            alarmColor = 'yellow'
                        }

                        return (
                            <DefectCard
                                key={defect.id}
                                index={defect.id || index + 1}
                                title={defectName}
                                count={count}
                                isSelected={!!selectedDefects[defect.id]}
                                onToggle={() => handleToggleDefect(defect.id)}
                                alarmColor={alarmColor}
                            />
                        )
                    })}
                </div>
            </main>
            )}

            <footer className="py-4 px-4 bg-[#254153] text-[9px] font-bold text-white/30 uppercase tracking-[0.5em] flex justify-between items-center">
                <span>© {new Date().getFullYear()} Firplak Engineering</span>
                <span>Secure Terminal v4.0.2</span>
            </footer>

            <DefectsSettingsModal 
                isOpen={isSettingsOpen && !!permisosMs?.configuracion}
                soloLectura={!configEditable}
                moldeObligatorio={planta.moldeObligatorio}
                onClose={() => setIsSettingsOpen(false)} 
                defects={defects}
                onSave={handleSaveSettings}
                onIrSaldos={planta.saldos ? (t) => router.push(`${planta.base}/saldos?settings=true&tipo=${encodeURIComponent(t)}`) : undefined}
                onEliminar={configEditable && esGaranteSP(user?.email) ? async (d) => {
                    const { data, error } = await supabase.from(planta.tDefectos).delete().eq('id', d.id).select('id')
                    if (error) return /row-level security|policy|permission/i.test(error.message)
                        ? 'La base no permite borrar: ejecute calidad_defectos_borrar.sql en Supabase.'
                        : /foreign key|violates/i.test(error.message) ? `El defecto está ligado a otros datos (p. ej. criterios): ${error.message}` : error.message
                    if (!data || !data.length) return 'La base no borró el defecto (falta permiso): ejecute calidad_defectos_borrar.sql en Supabase.'
                    setDefects(prev => prev.filter(x => x.id !== d.id))
                    return null
                } : undefined}
            />

            {/* FV: varias fotos de la pieza (trazabilidad del empaque) */}
            {ventanaFotos && (
                <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto">
                    <div className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-2xl p-4 sm:p-5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                            <h3 className="text-lg font-black text-[#324354]">Fotos de la pieza</h3>
                            <span className="text-xs font-black text-slate-500">{fotosVarias.length} / {planta.maxFotos}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mb-3">Tome al menos una foto (hasta {planta.maxFotos}). Son la trazabilidad del empaque.</p>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-3">
                            {fotosVarias.map((f, i) => (
                                <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-slate-300 bg-slate-100">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={URL.createObjectURL(f)} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                                    <span className="absolute top-1 left-1 text-[9px] font-black bg-white/90 text-[#324354] rounded px-1">{i === 0 ? '★ 1' : i + 1}</span>
                                    <button type="button" onClick={() => setFotosVarias(p => p.filter((_, k) => k !== i))} title="Quitar foto"
                                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white/90 text-[#d14747] text-xs font-black leading-none">×</button>
                                </div>
                            ))}
                            {fotosVarias.length < (planta.maxFotos || 1) && (
                                <button type="button" onClick={() => camaraVariasRef.current?.click()}
                                    className="aspect-square rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 text-amber-800 text-[11px] font-black flex flex-col items-center justify-center gap-1 hover:bg-amber-100">
                                    <span className="text-xl leading-none">📷</span> Tomar foto
                                </button>
                            )}
                        </div>
                        <input ref={camaraVariasRef} type="file" accept="image/*" capture="environment" className="hidden"
                            onChange={e => { agregarFotos(e.target.files); e.target.value = '' }} />
                        <input ref={adjuntarVariasRef} type="file" accept="image/*" multiple className="hidden"
                            onChange={e => { agregarFotos(e.target.files); e.target.value = '' }} />
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#e2ded5]">
                            <button type="button" onClick={() => adjuntarVariasRef.current?.click()} disabled={fotosVarias.length >= (planta.maxFotos || 1)}
                                className="h-9 px-3 rounded-lg bg-[#324354] text-white text-xs font-bold disabled:opacity-40">Adjuntar</button>
                            <div className="flex gap-2">
                                <button type="button" onClick={() => { setVentanaFotos(false); setFotosVarias([]) }}
                                    className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold">Cancelar</button>
                                <button type="button" disabled={!fotosVarias.length || isUploading}
                                    onClick={() => { const fs2 = fotosVarias; void executeSave(null, moldeRefFotos.current, fs2) }}
                                    className="h-9 px-4 rounded-lg bg-amber-500 text-white text-xs font-black disabled:opacity-40">
                                    {isUploading ? 'Guardando…' : `Guardar con ${fotosVarias.length} foto(s)`}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Custom Modal for Molde Reference */}
            {isMoldeModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-sm flex flex-col overflow-hidden">
                        <div className="bg-[#254153] px-4 py-3 flex items-center justify-between">
                            <h3 className="text-white font-bold text-sm uppercase tracking-wider">Referencia de Molde</h3>
                            <button onClick={() => setIsMoldeModalOpen(false)} className="text-white/70 hover:text-white transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6">
                            <p className="text-sm text-gray-600 mb-4">
                                Este defecto requiere que ingreses la Referencia del Molde:
                            </p>
                            <input
                                type="text"
                                autoFocus
                                value={moldeInputValue}
                                onChange={(e) => setMoldeInputValue(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleMoldeSubmit()
                                }}
                                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:border-[#254153] focus:ring-1 focus:ring-[#254153] transition-all"
                                placeholder="Escribe la referencia..."
                            />
                            <div className="flex justify-end space-x-3 mt-6">
                                <button
                                    onClick={() => setIsMoldeModalOpen(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleMoldeSubmit}
                                    className="px-4 py-2 bg-[#36A284] text-white text-sm font-bold rounded hover:bg-[#2b856b] transition-colors"
                                >
                                    Aceptar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
