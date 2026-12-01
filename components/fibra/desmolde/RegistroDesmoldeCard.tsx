'use client'
import { parseDBTimestamp } from '@/lib/utils/date';

import React, { useState } from 'react'
import { RegistroTrazabilidad } from '@/types/pintura'
import { registrarDesmolde } from '@/lib/supabase/queries/fibra_desmolde'
import { Hash, Layers, Info, CheckCircle, Clock, Package } from 'lucide-react'

interface RegistroDesmoldeCardProps {
    registro: RegistroTrazabilidad
    usuarioEmail: string
    onRefresh: () => void
}

export default function RegistroDesmoldeCard({ registro, usuarioEmail, onRefresh }: RegistroDesmoldeCardProps) {
    const [loading, setLoading] = useState(false)

    const handleRegister = async () => {
        setLoading(true)
        try {
            await registrarDesmolde(registro.registrer || '', usuarioEmail)
            onRefresh()
        } catch (error) {
            console.error('Error:', error)
            alert('Hubo un error al registrar el desmolde.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="bg-white border-2 border-slate-100 rounded-3xl p-4 shadow-sm hover:shadow-md transition-all">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-8">
                <div className="flex-1 space-y-3 min-w-0">
                    {/* Producto: descripción completa de la pieza */}
                    <div className="flex items-start gap-3">
                        <div className="bg-indigo-50 p-2 rounded-xl text-indigo-600 shrink-0">
                            <Package size={20} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs text-slate-400 uppercase font-black tracking-widest">Producto</p>
                            <h3 className="text-lg font-black text-slate-900 leading-tight break-words">
                                {(registro.producto_descripcion || 'Sin descripción').toUpperCase()}
                            </h3>
                        </div>
                    </div>

                    {/* Info Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="flex items-center gap-4">
                            <div className="bg-slate-50 p-3 rounded-xl text-indigo-600">
                                <Hash size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-slate-400 uppercase font-black tracking-widest leading-none">OF:</p>
                                <p className="text-xl font-black text-slate-800 mt-1">{registro.orden_fabricacion}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="bg-slate-50 p-3 rounded-xl text-indigo-600">
                                <Layers size={24} />
                            </div>
                            <div>
                                <p className="text-sm text-slate-400 uppercase font-black tracking-widest leading-none mb-1">Serial / Molde:</p>
                                <p className="text-3xl font-black text-indigo-600 tracking-tight">{registro.molde_serial}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="bg-slate-50 p-3 rounded-xl text-indigo-600">
                                <Info size={22} />
                            </div>
                            <div>
                                <p className="text-xs text-slate-400 uppercase font-black tracking-tighter">Molde Desc.</p>
                                <p className="text-base font-bold text-slate-900 leading-tight break-words" title={registro.molde_descripcion}>
                                    {registro.molde_descripcion}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="bg-slate-50 p-3 rounded-xl text-indigo-600">
                                <Clock size={22} />
                            </div>
                            <div>
                                <p className="text-xs text-slate-400 uppercase font-black tracking-tighter">Fecha Vaciado</p>
                                <p className="text-lg font-bold text-slate-900">
                                    {parseDBTimestamp(registro.pintura_fecha).toLocaleDateString()}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Action Button */}
                <div className="pt-2 xl:pt-0 shrink-0">
                    <button
                        onClick={handleRegister}
                        disabled={loading}
                        className="w-full xl:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-3 shadow-md hover:shadow-indigo-900/20 active:scale-95 transition-all disabled:bg-slate-400 uppercase tracking-wide"
                    >
                        {loading ? (
                            <div className="animate-spin rounded-full h-6 w-6 border-2 border-white/30 border-t-white shrink-0" />
                        ) : (
                            <CheckCircle size={24} className="shrink-0" />
                        )}
                        <div className="flex flex-col items-start leading-tight text-left">
                            <span>REGISTRAR</span>
                            <span>DESMOLDE</span>
                        </div>
                    </button>
                </div>
            </div>
        </div>
    )
}
