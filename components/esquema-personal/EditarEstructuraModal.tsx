'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash2, X } from 'lucide-react';
import type { Seccion } from '@/lib/esquema-personal';

// Ventana pequeña para crear o editar un turno (columna), una sección o un puesto, o los datos de la planta.
// Reemplaza los controles que antes se mostraban todos a la vez en la tabla.

export type TipoEstructura = 'turno' | 'seccion' | 'puesto' | 'planta';

export interface ValoresEstructura {
    nombre: string;
    horario?: string;
    critico?: boolean;
    cuenta_fte?: boolean;
    seccion_id?: number | null;
    nota?: string;
    planta_th?: string;
}

const TITULOS: Record<TipoEstructura, string> = { turno: 'Turno (columna)', seccion: 'Sección', puesto: 'Puesto (fila)', planta: 'Datos de la planta' };
const etiqueta = 'text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1';
const campo = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold text-[#324354] outline-none focus:border-[#324354] bg-white';

export default function EditarEstructuraModal({ tipo, nuevo = false, inicial, secciones = [], puedeAntes = false, puedeDespues = false, onGuardar, onMover, onQuitar, onCerrar }: {
    tipo: TipoEstructura;
    nuevo?: boolean;
    inicial: ValoresEstructura;
    secciones?: Seccion[];
    puedeAntes?: boolean;
    puedeDespues?: boolean;
    onGuardar: (v: ValoresEstructura) => void;
    onMover?: (d: -1 | 1) => void;
    onQuitar?: () => void;
    onCerrar: () => void;
}) {
    const [v, setV] = useState<ValoresEstructura>(inicial);
    const cambiar = (c: Partial<ValoresEstructura>) => setV(x => ({ ...x, ...c }));

    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onCerrar]);

    const guardar = (e: React.FormEvent) => {
        e.preventDefault();
        if (!v.nombre.trim()) return;
        onGuardar({ ...v, nombre: v.nombre.trim(), horario: v.horario?.trim(), nota: v.nota?.trim(), planta_th: v.planta_th?.trim() });
    };

    const horizontal = tipo === 'turno';
    const Antes = horizontal ? ArrowLeft : ArrowUp;
    const Despues = horizontal ? ArrowRight : ArrowDown;

    return (
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            onMouseDown={e => { if (e.target === e.currentTarget) onCerrar(); }}>
            <form onSubmit={guardar} className="bg-white rounded-2xl border-2 border-[#324354] shadow-2xl w-full max-w-md overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#324354]/10 text-[#324354] px-2.5 py-1 rounded-md">{nuevo ? 'Nuevo' : 'Editar'}</span>
                        <h3 className="text-xl font-black text-[#324354] mt-1.5">{TITULOS[tipo]}</h3>
                    </div>
                    <button type="button" onClick={onCerrar} title="Cerrar" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><X className="w-5 h-5" /></button>
                </div>

                <div className="px-4 pb-4 space-y-3">
                    <div>
                        <label className={etiqueta}>Nombre</label>
                        <input autoFocus value={v.nombre} onChange={e => cambiar({ nombre: e.target.value })} className={campo}
                            placeholder={tipo === 'turno' ? 'Ej. Turno noche' : tipo === 'seccion' ? 'Ej. Óvalo 3' : tipo === 'puesto' ? 'Ej. Encerado moldes' : ''} />
                    </div>
                    {tipo === 'turno' && (
                        <div>
                            <label className={etiqueta}>Horario</label>
                            <input value={v.horario || ''} onChange={e => cambiar({ horario: e.target.value })} className={campo} placeholder="Ej. L-V 6:00 a.m. - 3:12 p.m." />
                        </div>
                    )}
                    {tipo === 'puesto' && (
                        <>
                            <div className="flex flex-wrap gap-4">
                                <label className="flex items-center gap-2 text-sm font-bold text-[#324354]" title="Puesto o cargo crítico (sale con estrella roja)">
                                    <input type="checkbox" checked={!!v.critico} onChange={e => cambiar({ critico: e.target.checked })} className="w-4 h-4 accent-[#324354]" /> Puesto crítico
                                </label>
                                <label className="flex items-center gap-2 text-sm font-bold text-[#324354]" title="La persona de este puesto suma al personal real">
                                    <input type="checkbox" checked={!!v.cuenta_fte} onChange={e => cambiar({ cuenta_fte: e.target.checked })} className="w-4 h-4 accent-[#324354]" /> Suma al personal (FTE)
                                </label>
                            </div>
                            {secciones.length > 0 && (
                                <div>
                                    <label className={etiqueta}>Sección</label>
                                    <select value={v.seccion_id ?? ''} onChange={e => cambiar({ seccion_id: e.target.value ? Number(e.target.value) : null })} className={campo}>
                                        {v.seccion_id == null && <option value="">Sin sección</option>}
                                        {secciones.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                                    </select>
                                </div>
                            )}
                        </>
                    )}
                    {tipo === 'planta' && (
                        <>
                            <div>
                                <label className={etiqueta} title="Valor de la columna planta en Talento Humano">Planta en Talento Humano</label>
                                <input value={v.planta_th || ''} onChange={e => cambiar({ planta_th: e.target.value })} className={campo} placeholder="Ej. Marmol sintetico, Marmol (Calidad)" />
                            </div>
                            <div>
                                <label className={etiqueta}>Nota (comentarios)</label>
                                <textarea value={v.nota || ''} onChange={e => cambiar({ nota: e.target.value })} rows={3} className={`${campo} resize-y font-medium`} />
                            </div>
                        </>
                    )}

                    {!nuevo && (onMover || onQuitar) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            {onMover && (
                                <>
                                    <button type="button" disabled={!puedeAntes} onClick={() => onMover(-1)}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-black text-[#324354] flex items-center gap-1 hover:bg-slate-50 disabled:opacity-30">
                                        <Antes className="w-3.5 h-3.5" /> {horizontal ? 'A la izquierda' : 'Subir'}
                                    </button>
                                    <button type="button" disabled={!puedeDespues} onClick={() => onMover(1)}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-black text-[#324354] flex items-center gap-1 hover:bg-slate-50 disabled:opacity-30">
                                        <Despues className="w-3.5 h-3.5" /> {horizontal ? 'A la derecha' : 'Bajar'}
                                    </button>
                                </>
                            )}
                            {onQuitar && (
                                <button type="button" onClick={onQuitar}
                                    className="ml-auto px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-black text-rose-700 flex items-center gap-1 hover:bg-rose-50">
                                    <Trash2 className="w-3.5 h-3.5" /> Quitar
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2 px-4 py-3 bg-[#F6F3EE] border-t border-[#e2ded5]">
                    <button type="button" onClick={onCerrar} className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">Cancelar</button>
                    <button type="submit" disabled={!v.nombre.trim()} className="px-4 py-2 rounded-lg bg-[#324354] text-white text-sm font-black hover:bg-[#254153] disabled:opacity-40">{nuevo ? 'Crear' : 'Guardar'}</button>
                </div>
            </form>
        </div>
    );
}
