'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Home, ChevronDown, Save, Info, Paperclip, Camera, X, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react'
import { matchesLabor, normalizeString } from '@/lib/hdt/indicadores'
import { createOPTObservation } from '../actions'
import { supabase } from '@/lib/supabase'
import { SearchableSelect } from '@/components/opt/ui/SearchableSelect'
import { ScoreModal, ScoreData } from '@/components/opt/ui/ScoreModal'
import { ListChecks } from 'lucide-react'
import { crearTarjetaTpm, NOMBRE_COLOR_TPM, type ColorTpm } from '@/lib/mantenimiento/crearTarjetaTpm'

interface OPTFormProps {
    empleados: { nombreCompleto: string, foto?: string | null }[] | null
    cargos: { cargo: string }[] | null
    realizadoPorList?: { nombreCompleto: string }[] | null
    initialData?: any
    isReadOnly?: boolean
}

export default function OPTForm({ empleados, cargos, realizadoPorList, initialData, isReadOnly = false }: OPTFormProps) {
    const [elementosSeguridad, setElementosSeguridad] = useState(initialData?.['Elementos de seguridad'] ?? false)
    const [puestoErgonomia, setPuestoErgonomia] = useState(initialData?.['Puesto con ergonomía'] ?? false)
    const [cumplePuestaPunto, setCumplePuestaPunto] = useState(initialData?.['Cumple puesta a punto / plan de control'] ?? false)
    const [cumpleHdt, setCumpleHdt] = useState(initialData?.['Cumple HDT'] ?? false)
    const [cumple5s, setCumple5s] = useState(initialData?.['Cumple 5S'] ?? false)
    const [herramientasEstado, setHerramientasEstado] = useState(initialData?.['Herramientas en buen estado'] ?? false)
    const [conoceDefectos, setConoceDefectos] = useState(initialData?.['Operario conoce los defectos de calidad'] ?? false)
    const [conoceIndicadores, setConoceIndicadores] = useState(initialData?.['Operario conoce sus indicadores'] ?? false)
    const [productoConforme, setProductoConforme] = useState(initialData?.['Producto conforme'] ?? false)

    // States for controlled text areas
    const [obsSeguridad, setObsSeguridad] = useState(initialData?.['Observaciones seguridad'] ?? '')
    const [obsErgonomia, setObsErgonomia] = useState(initialData?.['Observaciones de ergonomía'] ?? '')
    const [obsHdt, setObsHdt] = useState(initialData?.['Observaciones HDT'] ?? '')
    const [obs5s, setObs5s] = useState(initialData?.['Observaciones 5S'] ?? '')
    const [obsPlanControl, setObsPlanControl] = useState(initialData?.['Observaciones plan control'] ?? '')
    const [obsHerramientas, setObsHerramientas] = useState(initialData?.['Observaciones herramientas'] ?? '')
    const [obsDefectos, setObsDefectos] = useState(initialData?.['Observaciones defectos calidad'] ?? '')
    const [obsIndicadores, setObsIndicadores] = useState(initialData?.['Observaciones indicadores'] ?? '')
    const [obsProductoConforme, setObsProductoConforme] = useState(initialData?.['Observaciones producto conforme'] ?? '')
    const [emociones, setEmociones] = useState(initialData?.['Emociones'] ?? '')

    // VA/NVA con cronómetro (28/12/2026): un solo tiempo de observación que se reparte entre VA y NVA.
    // Se guarda en segundos en las mismas columnas VA y NVA (el % sale igual que antes: NVA / (VA + NVA)).
    const [vaMs, setVaMs] = useState(parseInt(initialData?.['VA'] || '0') * 1000)
    const [nvaMs, setNvaMs] = useState(parseInt(initialData?.['NVA'] || '0') * 1000)
    const [modoCrono, setModoCrono] = useState<'va' | 'nva' | null>(null)
    const [cronoDesde, setCronoDesde] = useState(0)
    const [cronoAhora, setCronoAhora] = useState(0)
    useEffect(() => {
        if (!modoCrono) return
        const t = setInterval(() => setCronoAhora(Date.now()), 250)
        return () => clearInterval(t)
    }, [modoCrono])
    const enCurso = modoCrono ? Math.max(0, cronoAhora - cronoDesde) : 0
    const vaCount = Math.round((vaMs + (modoCrono === 'va' ? enCurso : 0)) / 1000)
    const nvaCount = Math.round((nvaMs + (modoCrono === 'nva' ? enCurso : 0)) / 1000)
    const cambiarCrono = (nuevo: 'va' | 'nva' | null) => {
        if (isReadOnly) return
        const ahora = Date.now()
        if (modoCrono === 'va') setVaMs(v => v + (ahora - cronoDesde))
        if (modoCrono === 'nva') setNvaMs(v => v + (ahora - cronoDesde))
        setModoCrono(nuevo)
        setCronoDesde(ahora)
        setCronoAhora(ahora)
    }
    const reiniciarCrono = () => {
        if (isReadOnly || !confirm('¿Reiniciar el cronómetro? Se borran los tiempos de VA y NVA.')) return
        setModoCrono(null); setVaMs(0); setNvaMs(0)
    }
    const formatoCrono = (seg: number) => {
        const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), x = seg % 60
        const dd = (n: number) => String(n).padStart(2, '0')
        return h > 0 ? `${h}:${dd(m)}:${dd(x)}` : `${dd(m)}:${dd(x)}`
    }
    const [obsVaNva, setObsVaNva] = useState(initialData?.['Observaciones VA/NVA'] ?? '')

    // Tarjetas TPM desde la OPT (28/12/2026): cada observación se puede marcar como tarea pendiente; al guardar
    // la OPT se crea una tarjeta de anomalía TPM por cada una (y su orden en el Planificador de Mantenimiento).
    const ETIQUETAS_TAREA: Record<string, string> = {
        seguridad: 'Seguridad', ergonomia: 'Ergonomía', hdt: 'HDT', '5s': '5S (orden y aseo)',
        plan_control: 'Puesta a punto / plan de control', herramientas: 'Herramientas', defectos: 'Defectos de calidad',
        indicadores: 'Indicadores', producto_conforme: 'Producto conforme', va_nva: 'VA/NVA',
    }
    type PrioridadTarea = 'Alta' | 'Media' | 'Baja'
    const ORDEN_PRIORIDAD: Record<PrioridadTarea, number> = { Alta: 0, Media: 1, Baja: 2 }
    type TareaForm = { descripcion: string; editada?: boolean; prioridad: PrioridadTarea; orden: number; color: ColorTpm; conMaquina: boolean; maquina: string }
    // Tipo de tarjeta sugerido por observación (se puede cambiar); lo demás arranca como "otros" (verde)
    const DEFECTO_TPM: Record<string, ColorTpm> = { seguridad: 'amarilla', '5s': 'amarilla', herramientas: 'roja', plan_control: 'azul', ergonomia: 'amarilla' }
    const [maquinas, setMaquinas] = useState<string[]>([])
    useEffect(() => {
        if (isReadOnly) return
        ;(async () => {
            const todas: string[] = []
            for (let desde = 0; desde < 20000; desde += 1000) {
                const { data, error } = await supabase.from('mantenimiento_maquinas_equipos').select('nombre_equipo, codigo_equipo, estado').order('nombre_equipo').range(desde, desde + 999)
                if (error || !data) break
                data.filter(m => !/BAJA|OBSOLET/i.test(String(m.estado || ''))).forEach(m => m.nombre_equipo && todas.push(m.codigo_equipo ? `${m.nombre_equipo} (${m.codigo_equipo})` : m.nombre_equipo))
                if (data.length < 1000) break
            }
            setMaquinas(['Equipo General', ...Array.from(new Set(todas))])
        })()
    }, [isReadOnly])
    const [tareas, setTareas] = useState<Record<string, TareaForm>>({})
    const alternarTarea = (campo: string, texto: string) => setTareas(prev => {
        const n = { ...prev }
        if (n[campo]) delete n[campo]
        else n[campo] = { descripcion: texto || '', prioridad: campo === 'seguridad' ? 'Alta' : 'Media', orden: Date.now(),
            color: DEFECTO_TPM[campo] || 'verde', conMaquina: false, maquina: '' }
        return n
    })
    const editarTarea = (campo: string, cambios: Partial<TareaForm>) => setTareas(prev => prev[campo] ? { ...prev, [campo]: { ...prev[campo], ...cambios } } : prev)
    const obsPorCampo: Record<string, string> = {
        seguridad: obsSeguridad, ergonomia: obsErgonomia, hdt: obsHdt, '5s': obs5s, plan_control: obsPlanControl,
        herramientas: obsHerramientas, defectos: obsDefectos, indicadores: obsIndicadores, producto_conforme: obsProductoConforme, va_nva: obsVaNva,
    }
    // Sin observación no hay tarea (29/12/2026): si se borra el texto de la observación, la tarea se quita
    useEffect(() => {
        setTareas(prev => {
            const vacias = Object.keys(prev).filter(c => !(obsPorCampo[c] || '').trim())
            if (!vacias.length) return prev
            const n = { ...prev }
            vacias.forEach(c => delete n[c])
            return n
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [obsSeguridad, obsErgonomia, obsHdt, obs5s, obsPlanControl, obsHerramientas, obsDefectos, obsIndicadores, obsProductoConforme, obsVaNva])
    // Mientras no se edite en el resumen, la tarea toma el texto de su observación
    const textoTarea = (campo: string, t: TareaForm) => t.editada ? t.descripcion : (obsPorCampo[campo] || '')
    const listaTareas = Object.entries(tareas).sort((a, b) => ORDEN_PRIORIDAD[a[1].prioridad] - ORDEN_PRIORIDAD[b[1].prioridad] || a[1].orden - b[1].orden)
    const casillaTarea = (campo: string, texto: string) => {
        const vacia = !texto.trim()
        return (
        <label className={`flex items-center gap-2 text-sm font-semibold select-none -mt-1 ${vacia ? 'text-gray-400 cursor-not-allowed' : 'text-[#254153] cursor-pointer'}`}
            title={vacia ? 'Escribe primero la observación para poder marcarla como tarea' : undefined}>
            <input type="checkbox" className="w-4 h-4 accent-[#254153] disabled:cursor-not-allowed" disabled={vacia} checked={!vacia && !!tareas[campo]} onChange={() => alternarTarea(campo, texto)} />
            <ListChecks size={16} /> Es tarea pendiente
            {vacia && <span className="text-xs font-normal italic">(escribe primero la observación)</span>}
            {!vacia && tareas[campo] && <span className="text-xs font-normal text-gray-500 italic">(se crea como tarjeta TPM; complétala en "Tarjetas TPM que deja esta OPT", al final)</span>}
        </label>
        )
    }
    const [selectedFile, setSelectedFile] = useState<File | null>(null)

    const [selectedOperatorPhoto, setSelectedOperatorPhoto] = useState<string | null>(
        initialData?.['Operario']
            ? empleados?.find(e => e.nombreCompleto === initialData['Operario'])?.foto || null
            : null
    )
    const [puestoValue, setPuestoValue] = useState(initialData?.['Puesto'] ?? '')
    const [plantaValue, setPlantaValue] = useState<string>(initialData?.['Planta'] ?? 'Marmol sintetico')

    // HDT vigentes: al elegir el puesto se muestran las que coinciden con él (misma regla de Estadísticas HDT)
    type HdtPuesto = { id: string; codigo: string | null; labor: string | null; proceso: string | null; planta: string | null; version: number | null }
    const [hdts, setHdts] = useState<HdtPuesto[] | null>(null)
    const [errorHdts, setErrorHdts] = useState('')
    useEffect(() => {
        let vivo = true
        supabase.from('hdts').select('id, codigo, labor, proceso, planta, version').eq('is_current', true).limit(5000)
            .then(({ data, error }) => { if (!vivo) return; if (error) setErrorHdts(error.message); setHdts((data as HdtPuesto[]) || []) })
        return () => { vivo = false }
    }, [])
    const hdtsPuesto = useMemo(() => {
        if (!hdts || !puestoValue.trim()) return []
        const cargo = normalizeString(puestoValue)
        // Planta del puesto: la sigla del cargo manda (Vaciador FV → Fibra de Vidrio); si no tiene, la planta elegida
        const sigla = puestoValue.toLowerCase().split(/[^a-z]+/)
        const planta = sigla.includes('fv') ? 'fibra' : sigla.includes('ms') ? 'marmo' : sigla.includes('cefi') ? 'cefi'
            : sigla.includes('mbl') || sigla.includes('muebles') ? 'muebl' : normalizeString(plantaValue).slice(0, 5)
        const coinciden = hdts.filter(h => matchesLabor(h.labor, puestoValue, h.proceso))
        // Si hay HDT de esa planta solo se muestran esas; si no, las de cualquier planta
        const dePlanta = coinciden.filter(h => normalizeString(h.planta || '').startsWith(planta))
        const nivel = (h: HdtPuesto) => { const l = normalizeString(h.labor || ''); return l === cargo ? 0 : l.includes(cargo) || cargo.includes(l) ? 1 : 2 }
        return (dePlanta.length ? dePlanta : coinciden)
            .sort((a, b) => nivel(a) - nivel(b) || (a.labor || '').localeCompare(b.labor || ''))
            .slice(0, 8)
    }, [hdts, puestoValue, plantaValue])

    const [activePopup, setActivePopup] = useState<string | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [scoreData, setScoreData] = useState<ScoreData | null>(null)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    const togglePopup = (name: string) => {
        setActivePopup(activePopup === name ? null : name)
    }

    const helpTexts = {
        seguridad: "¿El operario del puesto se encuentra usando todos los elementos de proteccion personal asignados al puesto? \n\n¿Existe alguna condición insegura asociada al almacenamiento, manipulación o exposición a sustancias químicas?",
        ergonomia: "¿El trabajador mantiene una postura adecuada? ¿Las alturas de trabajo son correctas? ¿Tiene los apoyos necesarios?",
        planControl: "¿Se realizaron los ajustes previos? ¿Se están siguiendo los parámetros definidos en el plan de control?",
        hdt: "¿Se cuenta con la Hoja de División de Trabajo o documentación necesaria? ¿Está actualizada y disponible?",
        s5: "¿Se aplica Sentido de Utilización, Orden, Limpieza, Estandarización y Disciplina en el puesto? ¿El área está libre de obstáculos, los materiales están en su lugar y se evidencia limpieza en la zona de trabajo?",
        herramientas: "¿Las herramientas están limpias y funcionales? ¿Cuentan con sus protecciones? ¿Se evidencia algún daño que represente riesgo?",
        defectos: "¿El operario puede identificar los defectos más comunes? ¿Sabe cómo actuar al detectarlos?",
        indicadores: "¿El operario conoce su meta diaria? ¿Sabe cuál es su desempeño actual vs la meta?",
        productoConforme: "¿El producto actual cumple con todas las especificaciones de calidad?"
    }

    const InfoPopup = ({ name, text }: { name: string, text: string }) => (
        <div className="flex items-center gap-2 relative">
            <span className="text-lg font-medium text-[#254153]">{name}</span>
            <button
                type="button"
                onClick={() => togglePopup(name)}
                className="text-[#749094] hover:opacity-70 transition-opacity"
            >
                <Info size={22} />
            </button>
            {activePopup === name && (
                <div className="absolute left-0 top-full mt-2 w-72 p-4 bg-white border-2 border-secondary rounded-sm shadow-xl z-10 text-sm text-primary italic">
                    {text.split('\n\n').map((p, i) => (
                        <React.Fragment key={i}>
                            {i > 0 && <div className="my-2 border-t border-gray-100" />}
                            <p>{p}</p>
                        </React.Fragment>
                    ))}
                </div>
            )}
        </div>
    )

    // Helper to handle toggle changes without auto-clear
    const handleToggleChange = (setter: (v: boolean) => void, clearObs: () => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
        const checked = e.target.checked
        setter(checked)
    }

    const compressImage = (file: File): Promise<File> => {
        return new Promise((resolve, reject) => {
            if (!file.type.startsWith('image/')) {
                return resolve(file)
            }

            const reader = new FileReader()
            reader.readAsDataURL(file)
            reader.onload = (event) => {
                const img = new Image()
                img.src = event.target?.result as string
                img.onload = () => {
                    const canvas = document.createElement('canvas')
                    let width = img.width
                    let height = img.height

                    const MAX_WIDTH = 1600
                    const MAX_HEIGHT = 1600

                    if (width > height) {
                        if (width > MAX_WIDTH) {
                            height = Math.round((height * MAX_WIDTH) / width)
                            width = MAX_WIDTH
                        }
                    } else {
                        if (height > MAX_HEIGHT) {
                            width = Math.round((width * MAX_HEIGHT) / height)
                            height = MAX_HEIGHT
                        }
                    }

                    canvas.width = width
                    canvas.height = height

                    const ctx = canvas.getContext('2d')
                    if (!ctx) {
                        return resolve(file)
                    }

                    ctx.drawImage(img, 0, 0, width, height)

                    canvas.toBlob(
                        (blob) => {
                            if (!blob) {
                                return resolve(file)
                            }
                            // Force filename to have .jpg extension since we output jpeg format
                            let newName = file.name
                            if (!newName.toLowerCase().endsWith('.jpg') && !newName.toLowerCase().endsWith('.jpeg')) {
                                const baseName = newName.substring(0, newName.lastIndexOf('.')) || newName
                                newName = `${baseName}.jpg`
                            }
                            const compressedFile = new File([blob], newName, {
                                type: 'image/jpeg',
                                lastModified: Date.now()
                            })
                            resolve(compressedFile)
                        },
                        'image/jpeg',
                        0.75
                    )
                }
                img.onerror = (err) => reject(err)
            }
            reader.onerror = (err) => reject(err)
        })
    }

    const uploadImageToSupabase = async (file: File) => {
        let fileToUpload = file
        
        try {
            if (file.type.startsWith('image/')) {
                fileToUpload = await compressImage(file)
            }
        } catch (compressionError) {
            console.error('Error compressing image, uploading original file instead:', compressionError)
        }

        const fileExt = fileToUpload.name.split('.').pop() || 'jpg'
        const fileName = `opt-attachments/opt-${Date.now()}.${fileExt}`
        const { error: uploadError } = await supabase.storage
            .from('fichas-media')
            .upload(fileName, fileToUpload)

        if (uploadError) {
            throw new Error(`Error al subir el archivo: ${uploadError.message}`)
        }

        const { data } = supabase.storage.from('fichas-media').getPublicUrl(fileName)
        return data.publicUrl
    }

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setErrorMessage(null)

        const form = e.currentTarget;
        if (!form.checkValidity()) {
            for (const elem of Array.from(form.elements) as any[]) {
                if (!elem.validity.valid) {
                    const name = elem.name || elem.id || 'un campo';
                    const friendlyName = name.replace(/_/g, ' ');
                    setErrorMessage(`Falta completar el campo obligatorio: ${friendlyName}. \n\nRecuerde que si marca "No", las observaciones son obligatorias.`);
                    elem.focus();
                    elem.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    return;
                }
            }
            return;
        }

        for (const [campo, t] of listaTareas) {
            if (!textoTarea(campo, t).trim()) {
                setErrorMessage(`En la tarjeta TPM de ${ETIQUETAS_TAREA[campo] || campo} falta escribir qué hay que hacer.`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
                return
            }
            if (t.conMaquina && !t.maquina.trim()) {
                setErrorMessage(`En la tarjeta TPM de ${ETIQUETAS_TAREA[campo] || campo} falta escoger la máquina (o marca "No" en "¿Asociada a una máquina?").`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
                return
            }
        }

        setIsSubmitting(true)
        try {
            let fileUrl = null
            if (selectedFile) {
                setErrorMessage("Subiendo archivo adjunto / foto...")
                fileUrl = await uploadImageToSupabase(selectedFile)
                setErrorMessage(null)
            }

            const formData = new FormData(form)
            formData.delete('archivo')

            if (fileUrl) {
                formData.set('archivo_url', fileUrl)
            }

            const result = await createOPTObservation(formData)
            if (result && result.success && result.scoreData) {
                const avisos: string[] = []
                // Tarjetas TPM, una tras otra para que cada una tome su consecutivo
                const tpm = listaTareas
                if (tpm.length > 0) {
                    const { data: { user } } = await supabase.auth.getUser()
                    const detecto = String(formData.get('realizadoPor') || '') || user?.email || 'OPT operativa'
                    const codigos: string[] = [], fallas: string[] = []
                    for (const [campo, t] of tpm) {
                        try {
                            codigos.push(await crearTarjetaTpm({
                                planta: plantaValue,
                                // Sin máquina: "Equipo General", igual que en Tarjetas de Anomalías TPM
                                maquina: t.conMaquina && t.maquina ? t.maquina : 'Equipo General',
                                color: t.color,
                                prioridad: t.prioridad,
                                descripcion: textoTarea(campo, t).trim(),
                                detectadaPor: detecto,
                                userEmail: user?.email || '',
                                observaciones: `Generada desde OPT #${result.optId} · ${ETIQUETAS_TAREA[campo] || campo}${formData.get('puesto') ? ' · Puesto: ' + formData.get('puesto') : ''}`,
                            }))
                        } catch (e: any) { fallas.push(`${ETIQUETAS_TAREA[campo] || campo}: ${e?.message || e}`) }
                    }
                    if (codigos.length) avisos.push(`Tarjetas TPM creadas: ${codigos.join(', ')}.`)
                    if (fallas.length) avisos.push(`No se pudieron crear estas tarjetas TPM (créalas desde Tarjetas de Anomalías TPM): ${fallas.join(' | ')}`)
                }
                if (avisos.length) alert(`OPT guardada.\n\n${avisos.join('\n')}`)
                if (result.columnMissing) {
                    setErrorMessage("¡OPT guardada con éxito!\n\nNota: La foto/archivo adjunto no se pudo asociar porque falta la columna 'archivo' en la tabla 'OPT' en Supabase. Contacta al administrador para que la cree.")
                } else {
                    setScoreData(result.scoreData as ScoreData)
                    setIsModalOpen(true)
                }
            } else if (result && !result.success) {
                setErrorMessage(`Error de la Base de Datos: ${result.error || 'Desconocido'}`)
                window.scrollTo({ top: 0, behavior: 'smooth' })
            }
        } catch (error: any) {
            console.error('Error submitting form:', error)
            setErrorMessage(`Fallo de conexión crítico. Asegúrese de que el servidor esté funcionando: ${error.message || 'Error Desconocido'}`)
            window.scrollTo({ top: 0, behavior: 'smooth' })
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <>
        <ScoreModal isOpen={isModalOpen} scoreData={scoreData} />
        <form onSubmit={handleSubmit} noValidate>
            <div className="max-w-2xl mx-auto w-full">
                {/* Header with Title  */}
                <div className="flex justify-between items-center mb-6">
                    <h1 className="text-xl sm:text-2xl font-semibold flex items-center gap-2">
                        <span className="text-[#749094]">*</span> Tema de la OPT
                    </h1>
                    <div className="flex items-center gap-4">
                        {!isReadOnly && (
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className={`text-[#254153] transition-all ${isSubmitting ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-80 active:scale-95'}`}
                                title="Guardar"
                            >
                                <Save size={40} strokeWidth={isSubmitting ? 2 : 1.5} className={isSubmitting ? 'animate-pulse' : ''} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Error Message Banner */}
                {errorMessage && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 rounded-r-md shadow-sm">
                        <div className="flex items-start">
                            <div className="flex-shrink-0">
                                <AlertTriangle className="h-5 w-5 text-red-500" />
                            </div>
                            <div className="ml-3">
                                <h3 className="text-sm font-medium text-red-800">
                                    No se pudo guardar la OPT
                                </h3>
                                <div className="mt-2 text-sm text-red-700 whitespace-pre-wrap">
                                    {errorMessage}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="flex flex-col gap-6">
                    {/* Tema Input */}
                    <div className="w-full">
                        <input
                            name="titulo"
                            type="text"
                            placeholder="Escribe el tema aquí..."
                            className={`w-full h-12 border-2 border-[#254153] rounded-sm px-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg ${isReadOnly ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                            defaultValue={initialData?.['Título'] ?? ''}
                            readOnly={isReadOnly}
                            required={!isReadOnly}
                        />
                    </div>

                    {/* Realizado por */}
                    {!isReadOnly && realizadoPorList && realizadoPorList.length > 0 && (
                        <SearchableSelect
                            name="realizadoPor"
                            label="Realizada por"
                            options={realizadoPorList.map(e => e.nombreCompleto)}
                            placeholder="Seleccione quién realiza la OPT"
                            required={false}
                        />
                    )}

                    {/* Planta Selection */}
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Planta</label>
                        <div className="relative">
                            <select
                                name="planta"
                                className={`w-full h-12 border-2 border-[#254153] rounded-sm px-4 bg-white text-lg appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#749094] ${isReadOnly ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                defaultValue={initialData?.['Planta'] ?? 'Marmol sintetico'}
                                onChange={e => setPlantaValue(e.target.value)}
                                disabled={isReadOnly}
                                required={!isReadOnly}
                            >
                                <option value="Marmol sintetico">Marmol sintetico</option>
                                <option value="Fibra de vidrio">Fibra de vidrio</option>
                                <option value="RTM">RTM</option>
                                <option value="Muebles">Muebles</option>
                                <option value="CEFI">CEFI</option>
                                <option value="Moldes">Moldes</option>
                                <option value="RR Moldes">RR Moldes</option>
                                <option value="Mantenimiento">Mantenimiento</option>
                                <option value="Calidad">Calidad</option>
                            </select>
                            <div className="absolute right-0 top-0 h-full w-12 bg-[#749094] flex items-center justify-center text-white border-l-2 border-[#254153] pointer-events-none">
                                <ChevronDown size={32} strokeWidth={2.5} />
                            </div>
                        </div>
                    </div>

                    <SearchableSelect
                        name="puesto"
                        label="Puesto"
                        options={cargos?.map(c => c.cargo) || []}
                        placeholder="Seleccione un puesto"
                        required={!isReadOnly}
                        onValueChange={setPuestoValue}
                        defaultValue={initialData?.['Puesto']}
                        disabled={isReadOnly}
                    />

                    <SearchableSelect
                        name="operario"
                        label="Operario"
                        options={empleados?.map(e => e.nombreCompleto) || []}
                        placeholder="Seleccione un operario"
                        required={!isReadOnly}
                        onValueChange={(value) => {
                            const emp = empleados?.find(e => e.nombreCompleto === value)
                            setSelectedOperatorPhoto(emp?.foto || null)
                        }}
                        defaultValue={initialData?.['Operario']}
                        disabled={isReadOnly}
                    />

                    {/* Photo Box Display */}
                    <div className="flex justify-center my-4">
                        <div className="w-72 h-80 border-2 border-[#254153] rounded-sm flex items-center justify-center bg-gray-50 overflow-hidden">
                            {selectedOperatorPhoto ? (
                                <img
                                    src={selectedOperatorPhoto}
                                    alt="Foto del operario"
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        (e.target as HTMLImageElement).src = 'https://via.placeholder.com/300x400?text=Error+al+cargar+foto'
                                    }}
                                />
                            ) : (
                                <div className="text-gray-400 flex flex-col items-center gap-2">
                                    <X size={64} className="opacity-20 text-[#254153]" />
                                    <span className="text-sm italic">Sin foto seleccionada</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Observación lejana / cercana Selection */}
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observación lejana / cercana</label>
                        <div className="relative">
                            <select
                                name="observacion_tipo"
                                className={`w-full h-12 border-2 border-[#254153] rounded-sm px-4 bg-white text-lg appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#749094] ${isReadOnly ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                defaultValue={initialData?.['Observación lejana / cercana'] ?? 'Cercana'}
                                disabled={isReadOnly}
                            >
                                <option value="Lejana">Lejana</option>
                                <option value="Cercana">Cercana</option>
                            </select>
                            <div className="absolute right-0 top-0 h-full w-12 bg-[#749094] flex items-center justify-center text-white border-l-2 border-[#254153] pointer-events-none">
                                <ChevronDown size={32} strokeWidth={2.5} />
                            </div>
                        </div>
                    </div>

                    {/* Etiquetas: se quitan del formulario el 29/12/2026 (innecesarias); las OPT viejas conservan las suyas */}

                    {/* Toggles: Security */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Elementos de seguridad" text={helpTexts.seguridad} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="elementos_seguridad"
                                    className="sr-only peer"
                                    checked={elementosSeguridad}
                                    onChange={!isReadOnly ? handleToggleChange(setElementosSeguridad, () => setObsSeguridad('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>

                    {/* Observaciones seguridad Textarea */}
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones seguridad</label>
                        <textarea
                            name="observaciones_seguridad"
                            value={obsSeguridad}
                            onChange={(e) => setObsSeguridad(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!elementosSeguridad && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('seguridad', obsSeguridad)}

                    {/* Toggles: Ergonomics */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Puesto con ergonomía" text={helpTexts.ergonomia} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="puesto_ergonomia"
                                    className="sr-only peer"
                                    checked={puestoErgonomia}
                                    onChange={!isReadOnly ? handleToggleChange(setPuestoErgonomia, () => setObsErgonomia('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>

                    {/* Observaciones de ergonomía Textarea */}
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones de ergonomía</label>
                        <textarea
                            name="observaciones_ergonomia"
                            value={obsErgonomia}
                            onChange={(e) => setObsErgonomia(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!puestoErgonomia && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('ergonomia', obsErgonomia)}

                    {/* Toggles and Observations: Cleanliness, HDT, 5S and Plan Control */}
                    {/* 28/12/2026: "Puesto ordenado y aseado" se une a "Cumple 5S" (repetían lo mismo). El valor de 5S también
                        se guarda en "Puesto ordenado y aseado" para que los registros y el puntaje sigan completos. */}
                    {cumple5s && <input type="hidden" name="puesto_ordenado" value="on" />}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Cumple HDT" text={helpTexts.hdt} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="cumple_hdt"
                                    className="sr-only peer"
                                    checked={cumpleHdt}
                                    onChange={!isReadOnly ? handleToggleChange(setCumpleHdt, () => setObsHdt('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    {/* Puesto Reminder */}
                    <div className="px-4 py-2 bg-gray-50 border-2 border-dashed border-[#749094] rounded-sm flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 relative">
                        <p className="text-[#254153] font-medium">
                            <span className="text-gray-500 italic text-sm">Puesto seleccionado:</span> {puestoValue || 'Ninguno'}
                        </p>
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => togglePopup('VER_HDT')}
                                className="text-[#749094] underline text-sm font-semibold hover:opacity-70 transition-opacity"
                            >
                                Ver HDT
                            </button>
                            {activePopup === 'VER_HDT' && (
                                <div className="absolute right-0 top-full mt-2 w-80 max-w-[85vw] p-3 bg-white border-2 border-gray-100 rounded-sm shadow-xl z-20 text-sm text-[#254153]">
                                    {!puestoValue.trim() ? (
                                        <p className="italic text-gray-500">Seleccione primero el puesto.</p>
                                    ) : hdts === null ? (
                                        <p className="flex items-center gap-2 text-gray-500"><Loader2 size={14} className="animate-spin" /> Buscando HDT…</p>
                                    ) : errorHdts ? (
                                        <p className="text-[#d14747]">No se pudieron cargar las HDT: {errorHdts}</p>
                                    ) : hdtsPuesto.length === 0 ? (
                                        <p className="italic text-gray-500">No hay una HDT vigente que coincida con el puesto «{puestoValue}».</p>
                                    ) : (
                                        <>
                                            <p className="text-[11px] font-bold uppercase text-gray-500 mb-1">HDT del puesto{hdtsPuesto.length > 1 ? ` (${hdtsPuesto.length})` : ''}</p>
                                            <ul className="divide-y divide-gray-100">
                                                {hdtsPuesto.map(h => (
                                                    <li key={h.id}>
                                                        <a href={`/hdt/view/${h.id}`} target="_blank" rel="noreferrer" className="flex items-start gap-2 py-2 hover:bg-[#F6F3EE] px-1 rounded-sm">
                                                            <span className="flex-1 min-w-0">
                                                                <span className="block font-semibold leading-tight">{h.labor || h.proceso || 'Sin nombre'}</span>
                                                                <span className="block text-[11px] text-gray-500">{[h.codigo, h.proceso && h.proceso !== h.labor ? h.proceso : null, h.planta, h.version != null ? `v${h.version}` : null].filter(Boolean).join(' · ')}</span>
                                                            </span>
                                                            <ExternalLink size={14} className="mt-0.5 shrink-0 text-[#749094]" />
                                                        </a>
                                                    </li>
                                                ))}
                                            </ul>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones HDT</label>
                        <textarea
                            name="observaciones_hdt"
                            value={obsHdt}
                            onChange={(e) => setObsHdt(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!cumpleHdt && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('hdt', obsHdt)}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Cumple 5S (orden y aseo)" text={helpTexts.s5} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="cumple_5s"
                                    className="sr-only peer"
                                    checked={cumple5s}
                                    onChange={!isReadOnly ? handleToggleChange(setCumple5s, () => setObs5s('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones 5S</label>
                        <textarea
                            name="observaciones_5s"
                            value={obs5s}
                            onChange={(e) => setObs5s(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!cumple5s && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('5s', obs5s)}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Cumple puesta a punto / plan de control" text={helpTexts.planControl} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="cumple_puesta_punto"
                                    className="sr-only peer"
                                    checked={cumplePuestaPunto}
                                    onChange={!isReadOnly ? handleToggleChange(setCumplePuestaPunto, () => setObsPlanControl('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones plan control</label>
                        <textarea
                            name="observaciones_plan_control"
                            value={obsPlanControl}
                            onChange={(e) => setObsPlanControl(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!cumplePuestaPunto && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('plan_control', obsPlanControl)}

                    {/* Toggles and Observations: Tools and Quality Defects */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Herramientas en buen estado" text={helpTexts.herramientas} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="herramientas_estado"
                                    className="sr-only peer"
                                    checked={herramientasEstado}
                                    onChange={!isReadOnly ? handleToggleChange(setHerramientasEstado, () => setObsHerramientas('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones herramientas</label>
                        <textarea
                            name="observaciones_herramientas"
                            value={obsHerramientas}
                            onChange={(e) => setObsHerramientas(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!herramientasEstado && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('herramientas', obsHerramientas)}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Operario conoce los defectos de calidad" text={helpTexts.defectos} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="conoce_defectos"
                                    className="sr-only peer"
                                    checked={conoceDefectos}
                                    onChange={!isReadOnly ? handleToggleChange(setConoceDefectos, () => setObsDefectos('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones defectos calidad</label>
                        <textarea
                            name="observaciones_defectos"
                            value={obsDefectos}
                            onChange={(e) => setObsDefectos(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!conoceDefectos && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('defectos', obsDefectos)}

                    {/* Toggles and Observations: Indicators and Product Conforming */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Operario conoce sus indicadores de productividad" text={helpTexts.indicadores} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="conoce_indicadores"
                                    className="sr-only peer"
                                    checked={conoceIndicadores}
                                    onChange={!isReadOnly ? handleToggleChange(setConoceIndicadores, () => setObsIndicadores('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Observaciones indicadores</label>
                        <textarea
                            name="observaciones_indicadores"
                            value={obsIndicadores}
                            onChange={(e) => setObsIndicadores(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!conoceIndicadores && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('indicadores', obsIndicadores)}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2 border-b border-gray-100">
                        <InfoPopup name="Producto conforme" text={helpTexts.productoConforme} />
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-semibold text-gray-500 italic">¿Cumple?</span>
                            <span className="text-sm text-gray-400">No</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    name="producto_conforme"
                                    className="sr-only peer"
                                    checked={productoConforme}
                                    onChange={!isReadOnly ? handleToggleChange(setProductoConforme, () => setObsProductoConforme('')) : undefined}
                                    disabled={isReadOnly}
                                />
                                <div className="w-14 h-7 bg-gray-400 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-[#749094]"></div>
                            </label>
                            <span className="text-sm text-gray-400">Si</span>
                        </div>
                    </div>
                    <div className="space-y-1 mb-8">
                        <label className="text-lg font-medium">Observaciones producto conforme</label>
                        <textarea
                            name="observaciones_producto_conforme"
                            value={obsProductoConforme}
                            onChange={(e) => setObsProductoConforme(e.target.value)}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`}
                            disabled={isReadOnly}
                            required={!productoConforme && !isReadOnly}
                        />
                    </div>
                    {!isReadOnly && casillaTarea('producto_conforme', obsProductoConforme)}

                    {/* Emociones Section */}
                    <div className="space-y-1">
                        <label className="text-lg font-medium">Emociones</label>
                        <textarea
                            name="emociones"
                            value={emociones}
                            onChange={(e) => setEmociones(e.target.value)}
                            placeholder={isReadOnly ? "" : "Comentarios sobre cómo se siente la persona..."}
                            className={`w-full h-32 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                            readOnly={isReadOnly}
                        />
                    </div>

                    {/* VA/NVA Categorization Panel */}
                    <div className="mt-8 border-2 border-[#254153] rounded-sm p-6 bg-white overflow-hidden">
                        <h2 className="text-xl font-bold text-center mb-6 text-[#254153]">Categorización de Actividades VA/NVA</h2>

                        {/* Panel Icon/Graphic (Stylized SVG) */}
                        <div className="flex justify-center mb-8">
                            <div className="relative w-48 h-48 border-4 border-[#254153] rounded-full flex items-center justify-center bg-gray-50">
                                <svg viewBox="0 0 24 24" width="100" height="100" fill="none" stroke="#254153" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="opacity-80">
                                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                                    <circle cx="12" cy="12" r="3" />
                                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                                    <path d="M9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0" />
                                </svg>
                                <div className="absolute top-6 right-6 bg-[#254153] text-white text-[10px] font-bold px-2 py-1 rounded-full shadow-md">VA</div>
                                <div className="absolute bottom-6 right-4 bg-[#254153] text-white text-[10px] font-bold px-2 py-1 rounded-full shadow-md">NVA</div>
                                <div className="absolute top-1/2 left-2 -translate-y-1/2">
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#254153" strokeWidth="2">
                                        <path d="M17 2l4 4-4 4" />
                                        <path d="M3 18v-6a6 6 0 0 1 13.53-4.47" />
                                    </svg>
                                </div>
                            </div>
                        </div>

                        {/* Cronómetro VA/NVA: Iniciar arranca en VA; NVA pausa VA y cuenta NVA (y al revés). Un solo tiempo total. */}
                        <input type="hidden" name="va_count" value={vaCount} />
                        <input type="hidden" name="nva_count" value={nvaCount} />

                        <div className="text-center mb-6">
                            <p className="text-xs font-bold text-[#749094] uppercase tracking-wider">Tiempo total observado</p>
                            <p className="text-5xl font-black text-[#254153] tabular-nums">{formatoCrono(vaCount + nvaCount)}</p>
                            <p className="text-xs font-semibold mt-1 text-gray-500">
                                {modoCrono === 'va' ? 'Contando VALOR AGREGADO' : modoCrono === 'nva' ? 'Contando NO VALOR AGREGADO' : (vaCount + nvaCount) > 0 ? 'En pausa' : 'Detenido'}
                            </p>
                        </div>

                        <div className="flex justify-center gap-12 sm:gap-20 mb-6">
                            <div className="flex flex-col items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => cambiarCrono('va')}
                                    className={`w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-green-600 text-white font-bold text-xl sm:text-2xl shadow-xl transition-all flex flex-col items-center justify-center border-4 ${modoCrono === 'va' ? 'border-amber-300 ring-4 ring-green-200 animate-pulse' : 'border-white'} ${isReadOnly ? 'cursor-not-allowed opacity-80' : 'active:scale-95 hover:brightness-110'}`}
                                    disabled={isReadOnly || modoCrono === 'va'}
                                >
                                    VA
                                    <span className="text-sm font-bold tabular-nums">{formatoCrono(vaCount)}</span>
                                </button>
                                <span className="text-xs font-bold text-green-600 uppercase tracking-wider">Valor Agregado</span>
                            </div>
                            <div className="flex flex-col items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => cambiarCrono('nva')}
                                    className={`w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-red-700 text-white font-bold text-xl sm:text-2xl shadow-xl transition-all flex flex-col items-center justify-center border-4 ${modoCrono === 'nva' ? 'border-amber-300 ring-4 ring-red-200 animate-pulse' : 'border-white'} ${isReadOnly ? 'cursor-not-allowed opacity-80' : 'active:scale-95 hover:brightness-110'}`}
                                    disabled={isReadOnly || modoCrono === 'nva'}
                                >
                                    NVA
                                    <span className="text-sm font-bold tabular-nums">{formatoCrono(nvaCount)}</span>
                                </button>
                                <span className="text-xs font-bold text-red-700 uppercase tracking-wider">No Valor Agregado</span>
                            </div>
                        </div>

                        {!isReadOnly && (
                            <div className="flex justify-center gap-3 mb-8">
                                {modoCrono === null ? (
                                    <button type="button" onClick={() => cambiarCrono('va')} className="px-5 py-2 rounded-lg bg-[#254153] text-white font-bold text-sm hover:brightness-110">
                                        {(vaCount + nvaCount) > 0 ? 'Continuar (VA)' : 'Iniciar'}
                                    </button>
                                ) : (
                                    <button type="button" onClick={() => cambiarCrono(null)} className="px-5 py-2 rounded-lg bg-[#254153] text-white font-bold text-sm hover:brightness-110">
                                        Pausar
                                    </button>
                                )}
                                <button type="button" onClick={reiniciarCrono} disabled={(vaCount + nvaCount) === 0} className="px-5 py-2 rounded-lg bg-white border-2 border-[#749094] text-[#254153] font-bold text-sm disabled:opacity-40">
                                    Reiniciar
                                </button>
                            </div>
                        )}

                        {/* Percentage Indicator */}
                        <div className="text-center mb-10 p-4 bg-gray-50 rounded-lg border border-gray-100">
                            <p className="text-2xl font-black text-[#254153]">
                                {((nvaCount + vaCount) > 0
                                    ? ((nvaCount / (nvaCount + vaCount)) * 100).toFixed(1)
                                    : "0.0")}% <span className="text-lg font-bold text-gray-500">de NO valor agregado</span>
                                <span className="mx-2 text-gray-300">·</span>
                                <span className="text-green-600">{((nvaCount + vaCount) > 0
                                    ? ((vaCount / (nvaCount + vaCount)) * 100).toFixed(1)
                                    : "0.0")}%</span> <span className="text-lg font-bold text-gray-500">de valor agregado</span>
                            </p>
                            <div className="w-full bg-green-600/20 rounded-full h-3 mt-4">
                                <div
                                    className="bg-red-700 h-3 rounded-full transition-all duration-500"
                                    style={{ width: `${(nvaCount + vaCount) > 0 ? (nvaCount / (nvaCount + vaCount)) * 100 : 0}%` }}
                                ></div>
                            </div>
                        </div>

                        {/* Observations VA/NVA */}
                        <div className="space-y-1 mb-12">
                            <label className="text-lg font-medium text-[#254153]">Observaciones VA/NVA</label>
                            <textarea
                                name="observaciones_va_nva"
                                value={obsVaNva}
                                onChange={(e) => setObsVaNva(e.target.value)}
                                className={`w-full h-24 border-2 border-[#254153] rounded-sm p-4 focus:outline-none focus:ring-2 focus:ring-[#749094] text-lg resize-none ${isReadOnly ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                                placeholder={isReadOnly ? "" : "Escribe aquí las observaciones del análisis VA/NVA..."}
                                readOnly={isReadOnly}
                            />
                        </div>
                        {!isReadOnly && casillaTarea('va_nva', obsVaNva)}
                    </div>

                    {/* Datos Adjuntos Section */}
                    <div className="space-y-3 mt-8">
                        <label className="text-xl font-bold text-[#254153]">Datos adjuntos</label>
                        <div className="border-2 border-[#254153] rounded-sm p-6 bg-white">
                            <div className="mb-6">
                                <div className="text-lg text-[#254153] flex items-center justify-between">
                                    {selectedFile ? (
                                        <>
                                            <span className="flex items-center gap-2 text-green-700 font-semibold">
                                                <Paperclip size={20} /> {selectedFile.name}
                                            </span>
                                            {!isReadOnly && (
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedFile(null)}
                                                    className="text-red-600 hover:text-red-800 transition-colors"
                                                    title="Eliminar archivo"
                                                >
                                                    <X size={24} />
                                                </button>
                                            )}
                                        </>
                                    ) : (
                                        "No hay nada adjunto."
                                    )}
                                </div>
                            </div>

                            {!isReadOnly && (
                                <div className="flex justify-between items-center">
                                    <label className="flex items-center gap-2 text-[#254153] text-lg font-medium cursor-pointer hover:opacity-70 transition-opacity">
                                        <Paperclip size={24} />
                                        <span>Adjuntar un archivo</span>
                                        <input
                                            type="file"
                                            name="archivo"
                                            className="hidden"
                                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                        />
                                    </label>

                                    <div className="text-[#254153]">
                                        <label
                                            htmlFor="camera-input"
                                            className="cursor-pointer hover:opacity-70 transition-opacity"
                                            title="Usar Cámara"
                                        >
                                            <Camera size={48} strokeWidth={1.5} />
                                        </label>
                                        <input
                                            id="camera-input"
                                            type="file"
                                            name="archivo"
                                            accept="image/*"
                                            capture="environment"
                                            className="hidden"
                                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Tarjetas TPM que deja esta OPT */}
                    {!isReadOnly && listaTareas.length > 0 && (
                        <div className="mt-8 border-2 border-amber-500 rounded-sm p-4 sm:p-6 bg-amber-50/40 space-y-4">
                            <div>
                                <h2 className="text-xl font-bold text-[#254153] flex items-center gap-2"><ListChecks size={22} /> Tarjetas TPM que deja esta OPT ({listaTareas.length})</h2>
                                <p className="text-sm text-gray-600">Al guardar la OPT se crea una tarjeta de anomalía TPM por cada una, con su orden en el Planificador de Mantenimiento.</p>
                            </div>
                            {listaTareas.map(([campo, t]) => (
                                <div key={campo} className="bg-white border border-[#e2ded5] rounded-lg p-3 sm:p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-black uppercase tracking-wider text-[#749094]">{ETIQUETAS_TAREA[campo] || campo}</span>
                                        <button type="button" onClick={() => alternarTarea(campo, '')} className="text-xs font-bold text-red-600 hover:underline">Quitar tarjeta</button>
                                    </div>
                                    <textarea
                                        value={textoTarea(campo, t)}
                                        onChange={e => editarTarea(campo, { descripcion: e.target.value, editada: true })}
                                        placeholder="¿Qué hay que hacer?"
                                        className="w-full h-20 border-2 border-[#254153] rounded-sm p-3 focus:outline-none focus:ring-2 focus:ring-[#749094] text-base resize-none"
                                    />
                                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px_140px] gap-3 items-end">
                                        <div className="space-y-1">
                                            <label className="text-lg font-medium">Tipo de tarjeta</label>
                                            <select value={t.color} onChange={e => editarTarea(campo, { color: e.target.value as ColorTpm })}
                                                className="w-full h-12 border-2 border-[#254153] rounded-sm px-3 text-base bg-white">
                                                {(Object.keys(NOMBRE_COLOR_TPM) as ColorTpm[]).map(c => <option key={c} value={c}>{NOMBRE_COLOR_TPM[c]}</option>)}
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-lg font-medium">¿Asociada a una máquina?</label>
                                            <div className="flex gap-2 h-12">
                                                {([[true, 'Sí'], [false, 'No']] as const).map(([v, l]) => (
                                                    <button key={l} type="button" onClick={() => editarTarea(campo, { conMaquina: v, maquina: v ? t.maquina : '' })}
                                                        className={`flex-1 rounded-sm text-base font-bold border-2 ${t.conMaquina === v ? 'bg-[#254153] text-white border-[#254153]' : 'bg-white text-[#254153] border-[#254153]'}`}>{l}</button>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-lg font-medium">Prioridad</label>
                                            <select value={t.prioridad} onChange={e => editarTarea(campo, { prioridad: e.target.value as PrioridadTarea })}
                                                className="w-full h-12 border-2 border-[#254153] rounded-sm px-3 text-base bg-white">
                                                <option>Alta</option><option>Media</option><option>Baja</option>
                                            </select>
                                        </div>
                                    </div>
                                    {t.conMaquina && (
                                        <SearchableSelect
                                            name={`tarea_maquina_${campo}`}
                                            label="Máquina / equipo"
                                            options={maquinas.filter(x => x !== 'Equipo General')}
                                            placeholder="Busca la máquina"
                                            defaultValue={t.maquina}
                                            onValueChange={v => editarTarea(campo, { maquina: v || '' })}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Large Save Button */}
                    {!isReadOnly && (
                        <div className="flex justify-center mt-12 mb-20">
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className={`p-4 rounded-xl text-[#254153] border-2 border-[#254153] transition-all shadow-md group ${isSubmitting ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-50 active:scale-95'}`}
                                title="Guardar OPT"
                            >
                                <Save size={100} strokeWidth={1.5} className={isSubmitting ? 'animate-pulse' : 'group-hover:scale-110 transition-transform'} />
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </form>
        </>
    )
}

