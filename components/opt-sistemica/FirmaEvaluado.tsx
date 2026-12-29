'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenLine } from 'lucide-react';

// Firma de la persona evaluada en una OPT sistémica (28/12/2026): se dibuja con el dedo o el mouse
// y se entrega como imagen PNG (data URL) para guardarla en opt_registros.firma_evaluado.
interface Props {
    nombre?: string;
    onChange: (firma: string | null) => void;
}

export default function FirmaEvaluado({ nombre, onChange }: Props) {
    const lienzo = useRef<HTMLCanvasElement>(null);
    const dibujando = useRef(false);
    const [vacia, setVacia] = useState(true);

    // Ajusta la resolución del lienzo a su tamaño en pantalla para que el trazo no salga borroso
    useEffect(() => {
        const c = lienzo.current;
        if (!c) return;
        const r = c.getBoundingClientRect();
        const escala = window.devicePixelRatio || 1;
        c.width = Math.round(r.width * escala);
        c.height = Math.round(r.height * escala);
        const ctx = c.getContext('2d')!;
        ctx.scale(escala, escala);
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#324354';
    }, []);

    const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        dibujando.current = true;
        const ctx = e.currentTarget.getContext('2d')!;
        const { x, y } = punto(e);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.1, y + 0.1);
        ctx.stroke();
    };
    const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!dibujando.current) return;
        const ctx = e.currentTarget.getContext('2d')!;
        const { x, y } = punto(e);
        ctx.lineTo(x, y);
        ctx.stroke();
    };
    const terminar = () => {
        if (!dibujando.current) return;
        dibujando.current = false;
        setVacia(false);
        onChange(lienzo.current!.toDataURL('image/png'));
    };
    const borrar = () => {
        const c = lienzo.current!;
        c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
        setVacia(true);
        onChange(null);
    };

    return (
        <div>
            <div className="flex items-center justify-between gap-2 mb-2">
                <label className="label" style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 0 }}>FIRMA DEL EVALUADO *</label>
                <button type="button" onClick={borrar} disabled={vacia}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-[#e2ded5] bg-white text-[#324354] hover:bg-[#F6F3EE] disabled:opacity-40">
                    <Eraser size={14} /> Borrar firma
                </button>
            </div>
            <div className="relative rounded-xl border-2 border-dashed border-[#7B8E90] bg-[#F6F3EE]">
                <canvas ref={lienzo} className="block w-full h-40 touch-none cursor-crosshair"
                    onPointerDown={empezar} onPointerMove={mover} onPointerUp={terminar} onPointerLeave={terminar} onPointerCancel={terminar} />
                {vacia && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm font-semibold text-[#7B8E90]">
                        <PenLine size={16} /> {nombre ? `Firma de ${nombre}` : 'Firme aquí'}
                    </span>
                )}
                <div className="pointer-events-none absolute left-6 right-6 bottom-6 border-b border-[#7B8E90]/50" />
            </div>
            <p className="text-[11px] text-[#7B8E90] mt-1.5">La persona evaluada firma con el dedo o el mouse para confirmar que conoce el resultado y los planes de acción.</p>
        </div>
    );
}
