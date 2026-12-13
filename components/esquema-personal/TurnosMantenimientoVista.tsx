'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import TurnosSemanales from '@/components/mantenimiento/TurnosSemanales';

type Tecnico = { id: number; name: string; turno?: string };

// Turnos de Mantenimiento en Esquema de Personal: la misma tabla del Gestor (Configuración), solo para consultar.
// Lee las mismas tablas, así que cualquier cambio en la semana actual o la próxima se ve aquí al recargar.
export default function TurnosMantenimientoVista() {
    const [tecnicos, setTecnicos] = useState<Tecnico[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        supabase.from('mantenimiento_tecnicos').select('*').order('id')
            .then(({ data, error: e }) => {
                if (e) { setError(e.message); setTecnicos([]); return; }
                setTecnicos((data || []).map((t: { id: number; nombre: string; activo: boolean | null; modalidad_operativa: string | null; turno: string | null }) => ({
                    id: t.id, name: t.nombre,
                    turno: t.activo === false ? 'INACTIVO' : (t.modalidad_operativa || t.turno || 'PR'),
                })));
            });
    }, []);

    if (!tecnicos) return <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>;
    return (
        <div className="max-w-[1800px] mx-auto p-3 sm:p-4 space-y-3">
            {error && (
                <p className="text-xs font-semibold text-[#d14747] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
                    <AlertTriangle size={14} /> No se pudo leer la lista de técnicos: {error}
                </p>
            )}
            <TurnosSemanales technicians={tecnicos} soloLectura />
        </div>
    );
}
