import React, { useState, useEffect } from 'react'
import { X, Save, Search, Trash2 } from 'lucide-react'
import ConfirmarBorradoDefecto from './ConfirmarBorradoDefecto'
import InputNumero from '@/components/ui/InputNumero'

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

interface DefectsSettingsModalProps {
    isOpen: boolean
    onClose: () => void
    defects: DefectoMS[]
    onSave: (updatedDefects: DefectoMS[]) => Promise<void>
    // Permiso "Ver" de Configuración: se consulta sin poder modificar
    soloLectura?: boolean
    // RMOLD: todo registro exige el molde; "Referencia molde" queda activa y no se puede cambiar
    moldeObligatorio?: boolean
    /** Pasar a la configuración de Saldos y destrucciones (pestañas Todos / Saldo / Destrucción). Sin él no salen. */
    onIrSaldos?: (tipo: 'Todos' | 'Saldo' | 'Destrucción') => void
    /** Borra el defecto en la base (garantes). Devuelve el error o null. Sin él no sale la papelera. */
    onEliminar?: (d: DefectoMS) => Promise<string | null>
}

export const DefectsSettingsModal: React.FC<DefectsSettingsModalProps> = ({
    isOpen,
    onClose,
    defects,
    onSave,
    soloLectura = false,
    moldeObligatorio = false,
    onIrSaldos,
    onEliminar
}) => {
    const [localDefects, setLocalDefects] = useState<DefectoMS[]>([])
    const [isSaving, setIsSaving] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [porBorrar, setPorBorrar] = useState<{ d: DefectoMS; paso: 1 | 2 | 3 } | null>(null)
    const [borrando, setBorrando] = useState(false)
    const [aviso, setAviso] = useState('')

    useEffect(() => {
        if (isOpen) {
            // Deep copy to avoid mutating the original until saved
            setLocalDefects(JSON.parse(JSON.stringify(defects)))
            setSearchQuery('')
        }
    }, [isOpen, defects])

    if (!isOpen) return null

    const nombreDe = (d: DefectoMS) => d.defecto || d.Defecto || d.nombre || d.Nombre || 'Defecto'
    const borrarDefinitivo = async () => {
        if (!porBorrar || !onEliminar) return
        const d = porBorrar.d
        setBorrando(true)
        const err = await onEliminar(d)
        setBorrando(false)
        setPorBorrar(null)
        if (err) { setAviso(`No se borró "${nombreDe(d)}": ${err}`); return }
        setLocalDefects(prev => prev.filter(x => x.id !== d.id))
        setAviso('')
    }

    const handleUpdate = (index: number, field: keyof DefectoMS, value: any) => {
        const newDefects = [...localDefects]
        newDefects[index] = { ...newDefects[index], [field]: value }
        setLocalDefects(newDefects)
    }

    const handleSaveClick = async () => {
        setIsSaving(true)
        await onSave(localDefects)
        setIsSaving(false)
        onClose()
    }

    const filteredDefects = localDefects.map((defect, originalIndex) => ({
        defect,
        originalIndex
    })).filter(({ defect }) => {
        const name = defect.defecto || defect.Defecto || defect.nombre || defect.Nombre || ''
        return name.toLowerCase().includes(searchQuery.toLowerCase())
    })

    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-lg shadow-2xl w-full max-w-5xl flex flex-col max-h-[90vh] border border-[#254153]">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-[#254153] text-white rounded-t-lg">
                    <div>
                        <h2 className="text-lg font-black uppercase tracking-wider">Configuración de Defectos{soloLectura && <span className="ml-2 text-xs font-bold normal-case tracking-normal text-white/70">(solo consulta)</span>}</h2>
                        <p className="text-[11px] text-blue-200 uppercase tracking-widest font-semibold">Inspección</p>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-white/10 rounded transition-colors" title="Cerrar">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Toolbar: buscador + pestañas */}
                <div className="px-6 py-3 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-3 justify-between items-center">
                    <div className="flex items-center gap-3 flex-wrap">
                        <div className="relative">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Buscar defecto..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="border border-gray-300 rounded pl-9 pr-3 py-1.5 text-sm w-64 focus:outline-none focus:border-[#254153] bg-white font-medium shadow-inner"
                            />
                        </div>
                        {onIrSaldos && (
                            <div className="flex items-center bg-gray-200 rounded p-0.5 text-xs font-bold">
                                <span className="px-3 py-1 rounded bg-white text-[#254153] shadow-xs">Inspección</span>
                                {(['Todos', 'Saldo', 'Destrucción'] as const).map(t => (
                                    <button key={t} onClick={() => onIrSaldos(t)} className="px-3 py-1 rounded transition-colors text-gray-600 hover:text-gray-900"
                                        title={`Defectos de saldos y destrucciones${t === 'Todos' ? '' : ` (${t})`}`}>
                                        {t}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    {!soloLectura && (
                    <button
                        onClick={handleSaveClick}
                        disabled={isSaving}
                        className={`flex items-center space-x-2 px-4 py-2 text-white font-bold text-xs uppercase tracking-wider rounded transition-colors ${
                            isSaving ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#36A284] hover:bg-[#2b856b]'
                        }`}
                    >
                        {isSaving ? (
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                            <Save className="w-4 h-4" />
                        )}
                        <span>{isSaving ? 'Guardando...' : 'Guardar Cambios'}</span>
                    </button>
                    )}
                </div>

                {aviso && <div className="px-6 py-2 bg-red-50 border-b border-red-200 text-red-700 text-xs font-bold">{aviso}</div>}

                {/* Table */}
                <div className="flex-1 overflow-auto bg-gray-100 p-6">
                    <div className="bg-white border border-gray-200 rounded shadow-sm">
                        <fieldset disabled={soloLectura} className={soloLectura ? "opacity-80" : ""}>
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 font-bold uppercase text-[10px] tracking-wider">
                                    <th className="px-4 py-3">Defecto</th>
                                    <th className="px-4 py-3 text-center">Amarilla (Min)</th>
                                    <th className="px-4 py-3 text-center">Azul (Min)</th>
                                    <th className="px-4 py-3 text-center">Roja (Min)</th>
                                    <th className="px-4 py-3 text-center">Requiere Foto</th>
                                    <th className="px-4 py-3 text-center">Referencia Molde</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredDefects.map(({ defect, originalIndex }) => {
                                    const name = defect.defecto || defect.Defecto || defect.nombre || defect.Nombre || 'Defecto'
                                    return (
                                        <tr key={defect.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                                            <td className="px-4 py-2 font-medium text-gray-800">
                                                <div className="flex items-center gap-2 group">
                                                    <span>{name}</span>
                                                    {onEliminar && !soloLectura && (
                                                        <button type="button" onClick={() => { setPorBorrar({ d: defect, paso: 1 }); setAviso('') }}
                                                            className="p-1 rounded text-gray-300 hover:text-red-600 hover:bg-red-50 opacity-60 group-hover:opacity-100" title="Borrar este defecto">
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <InputNumero
                                                    type="number"
                                                    min="0"
                                                    value={defect.Al_amarilla || 0}
                                                    onChange={(e) => handleUpdate(originalIndex, 'Al_amarilla', parseInt(e.target.value) || 0)}
                                                    className="w-16 border border-gray-300 rounded px-2 py-1 text-center focus:outline-none focus:border-yellow-500 bg-yellow-50"
                                                />
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <InputNumero
                                                    type="number"
                                                    min="0"
                                                    value={defect.Al_azul || 0}
                                                    onChange={(e) => handleUpdate(originalIndex, 'Al_azul', parseInt(e.target.value) || 0)}
                                                    className="w-16 border border-gray-300 rounded px-2 py-1 text-center focus:outline-none focus:border-blue-500 bg-blue-50"
                                                />
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <InputNumero
                                                    type="number"
                                                    min="0"
                                                    value={defect.Al_roja || 0}
                                                    onChange={(e) => handleUpdate(originalIndex, 'Al_roja', parseInt(e.target.value) || 0)}
                                                    className="w-16 border border-gray-300 rounded px-2 py-1 text-center focus:outline-none focus:border-red-500 bg-red-50"
                                                />
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <label className="inline-flex items-center cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={!!defect.Requiere_Foto}
                                                        onChange={(e) => handleUpdate(originalIndex, 'Requiere_Foto', e.target.checked)}
                                                        className="sr-only peer"
                                                    />
                                                    <div className="relative w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#254153]/20 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#254153]"></div>
                                                </label>
                                            </td>
                                            <td className="px-4 py-2 text-center">
                                                <label className={`inline-flex items-center ${moldeObligatorio ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                                    title={moldeObligatorio ? 'En Reparación de Moldes todo registro exige el molde' : undefined}>
                                                    <input
                                                        type="checkbox"
                                                        checked={moldeObligatorio || !!defect.Requiere_Referencia_Molde}
                                                        disabled={moldeObligatorio}
                                                        onChange={(e) => handleUpdate(originalIndex, 'Requiere_Referencia_Molde', e.target.checked)}
                                                        className="sr-only peer"
                                                    />
                                                    <div className="relative w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-[#254153]/20 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#254153]"></div>
                                                </label>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                        </fieldset>
                        {filteredDefects.length === 0 && (
                            <div className="p-8 text-center text-gray-500">
                                No se encontraron defectos con esa búsqueda.
                            </div>
                        )}
                    </div>
                </div>
                {porBorrar && (
                    <ConfirmarBorradoDefecto paso={porBorrar.paso} nombre={nombreDe(porBorrar.d)} detalle="Inspección" borrando={borrando}
                        onCancelar={() => setPorBorrar(null)} onSiguiente={() => setPorBorrar({ d: porBorrar.d, paso: porBorrar.paso === 1 ? 2 : 3 })} onBorrar={borrarDefinitivo} />
                )}
            </div>
        </div>
    )
}
