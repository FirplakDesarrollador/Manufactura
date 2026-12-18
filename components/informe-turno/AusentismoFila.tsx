'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Clock, FileText, Loader2, Trash2, Upload, X, AlertTriangle } from 'lucide-react';
import { ConSugerencias, campo } from './controles';
import { CamposAusentismoTH, CodigoCie10, TIPOS_INCAPACIDAD, buscarCie10, esIncapacidad, incapacidadCompleta, subirSoporteIncapacidad } from '@/lib/informe-turno/ausentismosTH';

type Fila = { nombre: string; motivo: string } & CamposAusentismoTH;

// Una persona ausente del Informe de Turno. Si es incapacidad pide tipo, código, fecha inicio, fecha final y la constancia;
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
    const [verDetalle, setVerDetalle] = useState(false);

    const subir = async (f?: File) => {
        if (!f) return;
        setSubiendo(true); setErrorSubida('');
        try { onCambio({ soporte: await subirSoporteIncapacidad(f) }); }
        catch (e: any) { setErrorSubida(e?.message || 'No se pudo subir'); }
        finally { setSubiendo(false); if (archivo.current) archivo.current.value = ''; }
    };

    // Ya registrado en Talento Humano: solo el nombre en una línea (el detalle se abre con la flecha)
    if (enTH && !verDetalle) {
        const pendiente = fila.th!.motivo === 'Pendiente';
        return (
            <div className="flex items-center gap-2 rounded-lg border border-[#e2ded5] bg-white px-2.5 h-9">
                {pendiente ? <Clock className="w-4 h-4 text-amber-600 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-[#3b8f50] shrink-0" />}
                <span className="font-bold text-sm text-[#324354] truncate">{fila.nombre}</span>
                <span className="text-xs text-slate-500 truncate hidden sm:inline">· {fila.motivo}</span>
                <span className={`ml-auto shrink-0 text-[10px] font-black rounded px-1.5 py-0.5 border ${pendiente ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-[#3b8f50] bg-emerald-50 border-emerald-200'}`}
                    title={`En Talento Humano como ${fila.th!.motivo} (registro ${fila.th!.id}${fila.th!.existente ? ', ya existía' : ''})`}>
                    TH · {fila.th!.motivo}
                </span>
                <button type="button" onClick={() => setVerDetalle(true)} title="Ver detalle" className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronDown className="w-4 h-4" /></button>
                <button type="button" onClick={onQuitar} className="w-7 h-7 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
            </div>
        );
    }

    return (
        <div className={`rounded-lg ${incap ? 'border border-[#e2ded5] bg-[#F6F3EE]/60 p-2' : ''}`}>
            <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 items-center">
                <ConSugerencias value={fila.nombre} onChange={v => onCambio({ nombre: v, th: undefined, errorTh: undefined })} opciones={personas} placeholder="Nombre" />
                <ConSugerencias value={fila.motivo} onChange={v => onCambio({ motivo: v, th: undefined, errorTh: undefined })} opciones={motivos} placeholder="Motivo" />
                {/* Descontar de nómina (igual que el interruptor de la app de TH) */}
                <button type="button" role="switch" aria-checked={!!fila.descontar} disabled={enTH} onClick={() => onCambio({ descontar: !fila.descontar })}
                    title="Descontar de nómina: active esta opción si el tiempo no debe ser remunerado"
                    className="flex items-center gap-1.5 px-1.5 h-[34px] rounded-lg hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed">
                    <span className={`relative w-8 h-[18px] rounded-full transition-colors ${fila.descontar ? 'bg-[#d14747]' : 'bg-slate-300'}`}>
                        <span className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all ${fila.descontar ? 'left-[16px]' : 'left-[2px]'}`} />
                    </span>
                    <span className={`text-[10px] font-black leading-tight text-left ${fila.descontar ? 'text-[#d14747]' : 'text-slate-500'}`}>Descontar<br />nómina</span>
                </button>
                <button type="button" onClick={onQuitar} className="w-9 flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg" title="Quitar"><Trash2 className="w-4 h-4" /></button>
            </div>

            {incap && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_0.8fr_0.8fr_auto] gap-2 items-end">
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Tipo de incapacidad</label>
                        <select value={fila.tipoIncapacidad || ''} disabled={enTH} onChange={e => onCambio({ tipoIncapacidad: e.target.value || undefined })} className={`${campo} font-medium`}>
                            <option value="">Seleccione…</option>
                            {TIPOS_INCAPACIDAD.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Código de incapacidad</label>
                        <BuscadorCie10 codigo={fila.codigo || ''} diagnostico={fila.diagnostico} bloqueado={enTH} onCambio={(codigo, diagnostico) => onCambio({ codigo, diagnostico })} />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Fecha inicio</label>
                        <input type="date" value={fila.desde || fecha} max={fila.hasta || undefined} disabled={enTH}
                            onChange={e => { const d = e.target.value || undefined; onCambio({ desde: d, ...(d && fila.hasta && fila.hasta < d ? { hasta: d } : {}) }); }} className={`${campo} font-medium`} />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Fecha final</label>
                        <input type="date" value={fila.hasta || (fila.desde && fila.desde > fecha ? fila.desde : fecha)} min={fila.desde || fecha} disabled={enTH} onChange={e => onCambio({ hasta: e.target.value || undefined })} className={`${campo} font-medium`} />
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
                        <p className={`sm:col-span-full text-[10px] font-bold ${incapacidadCompleta(fila) ? 'text-[#3b8f50]' : 'text-amber-700'}`}>
                            {incapacidadCompleta(fila) ? 'Completa: se registra en Talento Humano con el código y la constancia.' : 'Si no tiene los soportes, déjelo así: queda "Pendiente" en Talento Humano y allá se completa.'}
                        </p>
                    )}
                    {errorSubida && <p className="sm:col-span-full text-[10px] font-bold text-rose-700">{errorSubida}</p>}
                </div>
            )}

            {/* Comentario para Talento Humano: queda en Observaciones del ausentismo */}
            {fila.nombre.trim() && fila.motivo.trim() && (
                <input value={fila.comentario || ''} disabled={enTH} maxLength={250} onChange={e => onCambio({ comentario: e.target.value })}
                    placeholder="Comentario para Talento Humano (opcional), ej.: incapacidad larga, soporte lo trae la próxima semana"
                    className={`${campo} mt-2 text-[12px] disabled:opacity-60`} />
            )}

            {(fila.th || fila.errorTh) && (
                <p className={`mt-1 text-[10px] font-bold flex items-center gap-1 ${fila.errorTh ? 'text-rose-700' : fila.th?.motivo === 'Pendiente' ? 'text-amber-700' : 'text-[#3b8f50]'}`}>
                    {fila.errorTh ? <AlertTriangle className="w-3 h-3" /> : fila.th?.motivo === 'Pendiente' ? <Clock className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                    {fila.errorTh ? `No se envió a Talento Humano: ${fila.errorTh}` : `En Talento Humano como ${fila.th!.motivo} (registro ${fila.th!.id}${fila.th!.existente ? ', ya existía' : ''})`}
                    {enTH && <button type="button" onClick={() => setVerDetalle(false)} className="ml-2 text-slate-500 hover:underline">Ocultar detalle</button>}
                </p>
            )}
        </div>
    );
}

// Código de incapacidad: busca en los códigos CIE-10 de Talento Humano por código o descripción.
// Si el código no aparece se puede dejar escrito a mano.
function BuscadorCie10({ codigo, diagnostico, bloqueado, onCambio }: { codigo: string; diagnostico?: string; bloqueado: boolean; onCambio: (codigo: string, diagnostico?: string) => void }) {
    const [texto, setTexto] = useState(codigo);
    const [abierto, setAbierto] = useState(false);
    const [lista, setLista] = useState<CodigoCie10[]>([]);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { setTexto(codigo); }, [codigo]);
    useEffect(() => {
        if (!abierto || texto.trim().length < 2 || (texto === codigo && diagnostico)) { setLista([]); return; }
        let vivo = true;
        setCargando(true);
        const t = setTimeout(() => {
            buscarCie10(texto).then(d => { if (vivo) { setLista(d); setError(''); } })
                .catch(e => { if (vivo) setError(e?.message || 'No se pudo buscar'); })
                .finally(() => { if (vivo) setCargando(false); });
        }, 250);
        return () => { vivo = false; clearTimeout(t); };
    }, [texto, abierto, codigo, diagnostico]);

    const escribir = (v: string) => { setTexto(v); setAbierto(true); onCambio(v.toUpperCase().trim(), undefined); };
    return (
        <div className="relative">
            <input value={texto} disabled={bloqueado} onChange={e => escribir(e.target.value)}
                onFocus={() => setAbierto(true)} onBlur={() => setTimeout(() => setAbierto(false), 150)}
                onKeyDown={e => { if (e.key === 'Escape') setAbierto(false); }}
                placeholder="Código o diagnóstico" title={diagnostico || undefined}
                className={`${campo} font-medium pr-7`} />
            {cargando && abierto && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 absolute right-2 top-[11px]" />}
            {diagnostico && <p className="text-[9.5px] font-bold text-[#3b8f50] mt-0.5 truncate" title={diagnostico}>{diagnostico}</p>}
            {abierto && !bloqueado && (lista.length > 0 || error) && (
                <ul className="absolute z-30 left-0 mt-1 w-[min(420px,85vw)] bg-white border border-slate-200 rounded-lg shadow-lg py-1 max-h-60 overflow-y-auto">
                    {error && <li className="px-2.5 py-1 text-[11px] font-bold text-rose-700">{error}</li>}
                    {lista.map(c => (
                        <li key={`${c.codigo}-${c.frecuente ? 1 : 0}`}>
                            <button type="button" onMouseDown={e => { e.preventDefault(); setTexto(c.codigo); onCambio(c.codigo, c.descripcion); setAbierto(false); }}
                                className="w-full text-left px-2.5 py-1 text-[12px] leading-tight hover:bg-slate-100 flex gap-2">
                                <b className="text-[#324354] shrink-0 w-12">{c.codigo}</b><span className="text-slate-600 flex-1">{c.descripcion || 'Sin descripción'}</span>{c.frecuente && <span className="shrink-0 self-start text-[9px] font-black uppercase text-[#3b8f50] bg-emerald-50 border border-emerald-200 rounded px-1">Lista TH</span>}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
