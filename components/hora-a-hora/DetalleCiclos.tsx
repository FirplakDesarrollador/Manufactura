"use client";

// Detalle de los ciclos medidos en un Hora a Hora (Resumen y Histórico): botón que despliega cada ciclo con su tiempo
import { useState } from "react";
import { ChevronDown, ChevronUp, ListOrdered } from "lucide-react";
import type { CicloMedido } from "@/lib/store";

/** Segundos → minutos con coma decimal: 2138,4 s = 35,6 min */
export const enMinutos = (seg: number) => `${(seg / 60).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} min`;
const enSegundos = (seg: number) => `${seg.toLocaleString("es-CO", { maximumFractionDigits: 1 })}s`;
const hora = (ts: number) => (ts ? new Date(ts).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" }) : "");

export default function DetalleCiclos({ ciclos, teorico }: { ciclos?: CicloMedido[]; teorico?: number }) {
    const [abierto, setAbierto] = useState(false);
    const lista = [...(ciclos || [])].sort((a, b) => (a.numero || 0) - (b.numero || 0));
    if (lista.length === 0) return null;
    const validos = lista.filter(c => c.valido);
    const durs = validos.map(c => Number(c.duracion) || 0);
    const promedio = durs.length ? durs.reduce((s, d) => s + d, 0) / durs.length : 0;

    return (
        <div className="mt-3">
            <button type="button" onClick={() => setAbierto(a => !a)}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-700 hover:bg-blue-50 transition-colors">
                <ListOrdered size={16} />
                {abierto ? "Ocultar detalle de los ciclos" : `Ver detalle de los ciclos (${lista.length})`}
                {abierto ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {abierto && (
                <div className="mt-2 rounded-lg border border-slate-200 bg-white overflow-hidden animate-in fade-in">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                                <th className="px-3 py-2 text-left font-bold">Ciclo</th>
                                <th className="px-3 py-2 text-right font-bold">Tiempo</th>
                                <th className="px-3 py-2 text-right font-bold">Min</th>
                                {teorico ? <th className="px-3 py-2 text-right font-bold">vs teórico</th> : null}
                                <th className="px-3 py-2 text-left font-bold">Estado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {lista.map((c, i) => {
                                const d = Number(c.duracion) || 0;
                                const dif = teorico ? d - teorico : 0;
                                return (
                                    <tr key={c.id || i} className={`border-t border-slate-100 ${c.valido ? "" : "bg-rose-50/60 text-slate-400"}`}>
                                        <td className="px-3 py-1.5 font-bold text-slate-700">
                                            #{c.numero || i + 1}
                                            {c.timestampInicio ? <span className="ml-1 text-[11px] font-semibold text-slate-400">{hora(c.timestampInicio)}</span> : null}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-black text-slate-800">{enSegundos(d)}</td>
                                        <td className="px-3 py-1.5 text-right text-slate-500">{enMinutos(d)}</td>
                                        {teorico ? (
                                            <td className={`px-3 py-1.5 text-right font-bold ${!c.valido ? "" : dif <= 0 ? "text-emerald-600" : "text-[#d14747]"}`}>
                                                {dif > 0 ? "+" : ""}{enSegundos(dif)}
                                            </td>
                                        ) : null}
                                        <td className="px-3 py-1.5 text-xs font-semibold">
                                            {c.valido ? <span className="text-emerald-700">Válido</span> : <span className="text-rose-600">Inválido{c.causaInvalido ? ` · ${c.causaInvalido}` : ""}</span>}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {durs.length > 0 && (
                        <div className="grid grid-cols-3 gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs">
                            <div><span className="block font-semibold uppercase tracking-wider text-slate-400">Mínimo</span><span className="font-black text-slate-700">{enSegundos(Math.min(...durs))}</span></div>
                            <div><span className="block font-semibold uppercase tracking-wider text-slate-400">Promedio</span><span className="font-black text-blue-700">{enSegundos(promedio)}</span></div>
                            <div><span className="block font-semibold uppercase tracking-wider text-slate-400">Máximo</span><span className="font-black text-slate-700">{enSegundos(Math.max(...durs))}</span></div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
