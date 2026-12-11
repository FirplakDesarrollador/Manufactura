'use client';

import React, { useRef, useState } from 'react';
import { CheckCircle2, Clock, FileText, Loader2, Trash2, Upload, X, AlertTriangle } from 'lucide-react';
import { ConSugerencias, campo } from './controles';
import { CamposAusentismoTH, TIPOS_INCAPACIDAD, esIncapacidad, incapacidadCompleta, subirSoporteIncapacidad } from '@/lib/informe-turno/ausentismosTH';

type Fila = { nombre: string; motivo: string } & CamposAusentismoTH;

// Una persona ausente del Informe de Turno. Si es incapacidad pide tipo, código, hasta cuándo y la constancia;
// lo que falte queda "Pendiente" en Talento Humano. Muestra si ya quedó registrada en TH.
export default function AusentismoFila({ fila, fecha, personas, motivos, onCambio, onQuitar }: {
    fila: Fila; fecha: string; personas: string[]; motivos: string[];
    onCambio: (c: Partial<Fila>) => void; onQuitar: () => void;
}) {
    const [subiendo, setSubiendo] = useState(false);
    const [errorSubida, setErrorSubida] = useState('');
    const archivo = useRef<HTMLInputElement>(null);
    const enTH = !!fila.th;
    const incap = esIncapacidad(fila.motivo);

    const subir = async (f?: File) => {
        if (!f) return;
        setSubiendo(true); setErrorSubida('');
        try { onCambio({ soporte: await subirSoporteIncapacidad(f) }); }
        catch (e: any) { setErrorSubida(e?.message || 'No se pudo subir'); }
        finally { setSubiendo(false); if (archivo.current) archivo.current.value = ''; }
    };

    return (
        <div className={`rounded-lg ${incap ? 'border border-[#e2ded5] bg-[#F6F3EE]/60 p-2' : ''}`}>
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <ConSugerencias value={fila.nombre} onChange={v => onCambio({ nombre: v, th: undefined, errorTh: undefined })} opciones={personas} placeholder="Nombre" />
                <ConSugerencias value={fila.motivo} onChange={v => onCambio({ motivo: v, th: undefined, errorTh: undefined })} opciones={motivos} placeholder="Motivo" />
                <button type="button" onClick={onQuitar} className="w-9 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
            </div>

            {incap && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-[1.3fr_0.8fr_0.8fr_auto] gap-2 items-end">
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Tipo de incapacidad</label>
                        <select value={fila.tipoIncapacidad || ''} disabled={enTH} onChange={e => onCambio({ tipoIncapacidad: e.target.value || undefined })} className={`${campo} font-medium`}>
                            <option value="">Seleccione…</option>
                            {TIPOS_INCAPACIDAD.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Código de incapacidad</label>
                        <input value={fila.codigo || ''} disabled={enTH} onChange={e => onCambio({ codigo: e.target.value.toUpperCase() })} placeholder="Ej. M654" className={`${campo} font-medium uppercase`} />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Incapacitado hasta</label>
                        <input type="date" value={fila.hasta || fecha} min={fecha} disabled={enTH} onChange={e => onCambio({ hasta: e.target.value })} className={`${campo} font-medium`} />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Constancia</label>
                        {fila.soporte ? (
                            <div className="flex items-center gap-1 h-[34px]">
                                <a href={fila.soporte} target="_blank" rel="noreferrer" className="px-2.5 h-full rounded-lg border border-[#59a96a] text-[#3b8f50] text-[11px] font-black flex items-center gap-1 hover:bg-emerald-50"><FileText className="w-3.5 h-3.5" /> Ver</a>
                                {!enTH && <button type="button" onClick={() => onCambio({ soporte: undefined })} className="w-7 h-full flex items-center justify-center text-slate-400 hover:text-rose-600" title="Quitar constancia"><X className="w-4 h-4" /></button>}
                            </div>
                        ) : (
                            <button type="button" disabled={subiendo || enTH} onClick={() => archivo.current?.click()} className="h-[34px] px-2.5 rounded-lg border border-[#324354] text-[#324354] text-[11px] font-black flex items-center gap-1 hover:bg-[#324354] hover:text-white disabled:opacity-50 whitespace-nowrap">
                                {subiendo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Subir archivo
                            </button>
                        )}
                        <input ref={archivo} type="file" accept="image/*,application/pdf" className="hidden" onChange={e => subir(e.target.files?.[0])} />
                    </div>
                    {!enTH && (
                        <p className={`sm:col-span-4 text-[10px] font-bold ${incapacidadCompleta(fila) ? 'text-[#3b8f50]' : 'text-amber-700'}`}>
                            {incapacidadCompleta(fila) ? 'Completa: se registra en Talento Humano con el código y la constancia.' : 'Si no tiene los soportes, déjelo así: queda "Pendiente" en Talento Humano y allá se completa.'}
                        </p>
                    )}
                    {errorSubida && <p className="sm:col-span-4 text-[10px] font-bold text-rose-700">{errorSubida}</p>}
                </div>
            )}

            {(fila.th || fila.errorTh) && (
                <p className={`mt-1 text-[10px] font-bold flex items-center gap-1 ${fila.errorTh ? 'text-rose-700' : fila.th?.motivo === 'Pendiente' ? 'text-amber-700' : 'text-[#3b8f50]'}`}>
                    {fila.errorTh ? <AlertTriangle className="w-3 h-3" /> : fila.th?.motivo === 'Pendiente' ? <Clock className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                    {fila.errorTh ? `No se envió a Talento Humano: ${fila.errorTh}` : `En Talento Humano como ${fila.th!.motivo} (registro ${fila.th!.id}${fila.th!.existente ? ', ya existía' : ''})`}
                </p>
            )}
        </div>
    );
}
