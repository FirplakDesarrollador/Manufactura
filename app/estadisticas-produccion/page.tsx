"use client";

import { useEffect, useState } from "react";
import { BarChart3, GraduationCap } from "lucide-react";
import Header from "@/components/opt-sistemica/Header";
import { createClient } from "@/lib/supabase/client";
import CumplimientoSPDashboard from "@/components/sistema-produccion/CumplimientoSPDashboard";
import EntrenamientoEstandarizadoView from "@/components/sistema-produccion/EntrenamientoEstandarizadoView";

type Tab = "cumplimiento" | "entrenamiento";

// Estadísticas de Producción: cumplimiento del Sistema de Producción (como el Power BI "BI SFPK")
export default function EstadisticasSistemaProduccion() {
    const [userEmail, setUserEmail] = useState("");
    const [tab, setTab] = useState<Tab>("cumplimiento");

    useEffect(() => {
        createClient().auth.getUser().then(({ data: { user } }) => setUserEmail(user?.email || ""));
    }, []);

    const TABS: { k: Tab; label: string; Icono: typeof BarChart3 }[] = [
        { k: "cumplimiento", label: "Cumplimiento", Icono: BarChart3 },
        { k: "entrenamiento", label: "Entrenamiento Estandarizado", Icono: GraduationCap },
    ];

    return (
        <div className="min-h-screen bg-[#F6F3EE] flex flex-col font-sans">
            <Header title="Estadísticas de Producción" subtitle="" compact={true} userEmail={userEmail} showLogout={false} />
            {/* Nivel 2: pestañas del módulo */}
            <div className="bg-white border-b border-[#e2ded5] px-3 shadow-2xs relative z-30 w-full py-1.5 xl:py-0 xl:h-10 flex items-center sticky top-12">
                <div className="max-w-7xl w-full mx-auto flex flex-row flex-nowrap gap-2 justify-start md:justify-center overflow-x-auto scrollbar-hide">
                    {TABS.map(({ k, label, Icono }) => (
                        <button key={k} onClick={() => setTab(k)}
                            className={`flex items-center gap-1.5 h-7 px-3 rounded-lg font-bold text-[11px] sm:text-xs whitespace-nowrap shrink-0 ${tab === k ? "bg-[#324354] text-white shadow-md" : "bg-slate-100 hover:bg-slate-200 text-slate-700"}`}>
                            <Icono size={14} /> <span>{label}</span>
                        </button>
                    ))}
                </div>
            </div>
            <main className="flex-1 w-full max-w-[1800px] mx-auto p-2 sm:p-3">
                {tab === "cumplimiento" ? <CumplimientoSPDashboard /> : <EntrenamientoEstandarizadoView />}
            </main>
        </div>
    );
}
