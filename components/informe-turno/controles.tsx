'use client';

import React, { useState } from 'react';
import { ChevronDown, Plus, Zap } from 'lucide-react';

// Controles compartidos por los formularios del Informe de Turno (MS, FV…)

export const hoyBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
export const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const etiqueta = 'text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1';
export const campo = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-bold text-[#324354] outline-none focus:border-[#324354] bg-white';
export const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Etiqueta de dato que se jala solo (no lo escribe el supervisor)
export function Auto({ fuente }: { fuente: string }) {
    return (
        <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase text-sky-800 bg-sky-50 border border-sky-200 rounded px-1.5 py-px" title={`Se toma automáticamente de ${fuente}`}>
            <Zap className="w-2.5 h-2.5" /> {fuente}
        </span>
    );
}

// Texto libre con sugerencias en una lista compacta (la del datalist del navegador es muy espaciada y no se puede ajustar)
export function ConSugerencias({ value, onChange, opciones, placeholder, invalido = false }: { value: string; onChange: (v: string) => void; opciones: string[]; placeholder: string; invalido?: boolean }) {
    const [abierto, setAbierto] = useState(false);
    // Con una opción ya elegida, al entrar o al borrar letras se muestran todas las opciones (no solo la que coincide);
    // al escribir letras nuevas se vuelve a filtrar
    const [verTodas, setVerTodas] = useState(false);
    const filtro = verTodas ? '' : value.trim().toLowerCase();
    const visibles = opciones.filter(o => !filtro || o.toLowerCase().includes(filtro));
    return (
        <div className="relative">
            <input
                value={value}
                onChange={e => {
                    const nuevo = e.target.value;
                    setVerTodas(nuevo.length < value.length && (verTodas || opciones.includes(value)));
                    onChange(nuevo);
                    setAbierto(true);
                }}
                onFocus={() => { setVerTodas(opciones.includes(value)); setAbierto(true); }}
                onBlur={() => setTimeout(() => setAbierto(false), 120)}
                onKeyDown={e => { if (e.key === 'Escape') setAbierto(false); }}
                placeholder={placeholder}
                className={`${campo} font-medium pr-7 ${invalido ? 'border-rose-500 bg-rose-50' : ''}`}
            />
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            {abierto && visibles.length > 0 && !(visibles.length === 1 && visibles[0] === value) && (
                <ul className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg py-1 max-h-56 overflow-y-auto">
                    {visibles.map(o => (
                        <li key={o}>
                            <button type="button" onMouseDown={e => { e.preventDefault(); onChange(o); setVerTodas(false); setAbierto(false); }} className={`w-full text-left px-2.5 py-1 text-[13px] leading-tight hover:bg-slate-100 ${o === value ? 'font-black text-[#324354] bg-slate-50' : 'font-medium text-slate-700'}`}>
                                {o}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

// Agregar un paro escribiendo: mientras se escribe se despliegan las sugerencias que coinciden; se puede
// elegir una (clic o flechas + Enter) o seguir escribiendo y agregar el texto propio con Enter o el botón +.
export function AgregarParo({ opciones, onAgregar, bloqueado }: { opciones: string[]; onAgregar: (causa: string) => void; bloqueado: boolean }) {
    const [texto, setTexto] = useState('');
    const [abierto, setAbierto] = useState(false);
    const [marcada, setMarcada] = useState(-1);
    const filtro = sinTildes(texto.trim());
    const visibles = opciones.filter(o => !filtro || sinTildes(o).includes(filtro));
    const agregar = (causa: string) => {
        if (!causa.trim()) return;
        onAgregar(causa.trim());
        setTexto('');
        setAbierto(false);
        setMarcada(-1);
    };
    return (
        <div className="relative flex-1 min-w-[220px] max-w-xl flex gap-1.5">
            <div className="relative flex-1">
                <input
                    value={texto}
                    disabled={bloqueado}
                    onChange={e => { setTexto(e.target.value); setAbierto(true); setMarcada(-1); }}
                    onFocus={() => setAbierto(true)}
                    onBlur={() => setTimeout(() => setAbierto(false), 120)}
                    onKeyDown={e => {
                        if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setMarcada(i => Math.min(i + 1, visibles.length - 1)); }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); setMarcada(i => Math.max(i - 1, -1)); }
                        else if (e.key === 'Enter') { e.preventDefault(); agregar(abierto && marcada >= 0 && visibles[marcada] ? visibles[marcada] : texto); }
                        else if (e.key === 'Escape') setAbierto(false);
                    }}
                    placeholder={bloqueado ? 'Ya se reflejó todo el tiempo' : 'Escriba el paro o elija una sugerencia…'}
                    className={`${campo} font-medium pr-7 disabled:opacity-40 disabled:cursor-not-allowed`}
                />
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                {abierto && !bloqueado && (visibles.length > 0 || texto.trim()) && (
                    <ul className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg py-1 max-h-56 overflow-y-auto">
                        {visibles.map((o, i) => (
                            <li key={o}>
                                <button type="button" onMouseDown={e => { e.preventDefault(); agregar(o); }}
                                    className={`w-full text-left px-2.5 py-1 text-[13px] font-medium text-slate-700 leading-tight ${i === marcada ? 'bg-slate-100' : 'hover:bg-slate-100'}`}>
                                    {o}
                                </button>
                            </li>
                        ))}
                        {texto.trim() && !visibles.some(o => sinTildes(o) === filtro) && (
                            <li>
                                <button type="button" onMouseDown={e => { e.preventDefault(); agregar(texto); }}
                                    className="w-full text-left px-2.5 py-1 text-[13px] font-bold text-[#324354] hover:bg-slate-100 leading-tight flex items-center gap-1">
                                    <Plus className="w-3.5 h-3.5" /> Agregar &quot;{texto.trim()}&quot;
                                </button>
                            </li>
                        )}
                    </ul>
                )}
            </div>
            <button type="button" disabled={bloqueado || !texto.trim()} onClick={() => agregar(texto)} title="Agregar paro"
                className="w-9 shrink-0 flex items-center justify-center rounded-lg bg-[#324354] text-white hover:bg-[#26333f] disabled:opacity-40 disabled:cursor-not-allowed">
                <Plus className="w-4 h-4" />
            </button>
        </div>
    );
}

export function Dato({ t, v }: { t: string; v: React.ReactNode }) {
    return (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
            <span className="text-[9px] font-black uppercase text-slate-500 block truncate">{t}</span>
            <span className="text-lg font-black leading-tight text-[#324354]">{v}</span>
        </div>
    );
}
