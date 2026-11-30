'use client';

import { useEffect, useState } from 'react';
import ImpresionOrdenes from '@/components/imprimir-of/ImpresionOrdenes';

// Impresión de varias órdenes de fabricación juntas: /imprimir-ofs?ofs=2264411,2264412,...
// Una hoja por orden; al guardar como PDF quedan todas en un solo archivo.
export default function ImprimirOfsPage() {
    const [ofs, setOfs] = useState<string[] | null>(null);
    useEffect(() => {
        const p = new URLSearchParams(window.location.search).get('ofs') || '';
        setOfs([...new Set(p.split(',').map(s => s.trim()).filter(s => /^\d+$/.test(s)))]);
    }, []);
    if (!ofs) return null;
    if (!ofs.length) return <p className="p-8 text-sm font-bold text-rose-700">No hay órdenes para imprimir.</p>;
    return <ImpresionOrdenes ofs={ofs} />;
}
