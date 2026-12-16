'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Loader2 } from 'lucide-react';
import { hoyBogota } from './controles';

// Botón "Copiar y guardar" de los informes de turno: copia el mensaje y guarda el informe en el mismo clic

export interface ResultadoGuardar { ok: boolean; texto: string }

export async function copiarTexto(texto: string) {
    try {
        await navigator.clipboard.writeText(texto);
    } catch {
        const ta = document.createElement('textarea');
        ta.value = texto;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
}

// Compara sin importar el orden de las claves (la base las reordena) ni los campos vacíos
const limpio = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.length ? v.map(limpio) : undefined;
    if (v && typeof v === 'object') {
        const pares = Object.entries(v).map(([k, x]) => [k, limpio(x)] as const).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
        return pares.length ? Object.fromEntries(pares) : undefined;
    }
    return v === '' || v === null ? undefined : v;
};
export const mismoContenido = (a: unknown, b: unknown) => JSON.stringify(limpio(a)) === JSON.stringify(limpio(b));

interface Opciones {
    clave: string; // informe abierto (fecha y corte): al cambiar se quita el aviso
    fecha: string;
    texto: string;
    manual: unknown;
    existente: { texto: string | null; datos: { manual?: unknown } | null } | null;
    cargando: boolean;
    guardar: () => Promise<ResultadoGuardar>;
    validar?: () => ResultadoGuardar | null; // si devuelve un aviso, no se copia ni se guarda
}

export function useCopiarGuardar({ clave, fecha, texto, manual, existente, cargando, guardar, validar }: Opciones) {
    const [estado, setEstado] = useState<'listo' | 'ocupado' | 'hecho'>('listo');
    const [aviso, setAviso] = useState<string | null>(null);
    const reintentar = useRef(false); // el último guardado quedó incompleto: el siguiente clic vuelve a guardar
    useEffect(() => { reintentar.current = false; setAviso(null); setEstado(e => (e === 'hecho' ? 'listo' : e)); }, [clave]);

    const copiarGuardar = async () => {
        if (estado === 'ocupado') return;
        setAviso(null);
        if (cargando) return setAviso('Todavía se están cargando los datos. Intente de nuevo en unos segundos.');
        const falta = validar?.();
        if (falta) return setAviso(`No se copió ni se guardó. ${falta.texto}`);
        setEstado('ocupado');
        await copiarTexto(texto);
        // Abrir un informe ya guardado solo para copiarlo no lo vuelve a guardar (quedaría a nombre de quien lo copia)
        const sinCambios = !reintentar.current && !!existente && mismoContenido(existente.datos?.manual, manual) && (existente.texto === texto || fecha < hoyBogota());
        const r = sinCambios ? { ok: true, texto: '' } : await guardar();
        reintentar.current = !r.ok;
        if (!r.ok) {
            setAviso(`El mensaje se copió, pero revise el guardado: ${r.texto}`);
            return setEstado('listo');
        }
        setEstado('hecho');
        setTimeout(() => setEstado(e => (e === 'hecho' ? 'listo' : e)), 3500);
    };
    return { estado, aviso, copiarGuardar };
}

export function BotonCopiarGuardar({ estado, onClick, disabled }: { estado: 'listo' | 'ocupado' | 'hecho'; onClick: () => void; disabled?: boolean }) {
    return (
        <button onClick={onClick} disabled={disabled || estado === 'ocupado'} title="Copia el mensaje y guarda el informe"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-60 ${estado === 'hecho' ? 'bg-[#59a96a]' : 'bg-white/10 hover:bg-white/20'}`}>
            {estado === 'ocupado' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : estado === 'hecho' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {estado === 'ocupado' ? 'Guardando…' : estado === 'hecho' ? 'Copiado y guardado' : 'Copiar y guardar'}
        </button>
    );
}

export function AvisoCopia({ texto }: { texto: string | null }) {
    if (!texto) return null;
    return (
        <p role="alert" className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" /> {texto}
        </p>
    );
}
