'use client';

import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';

// Impresión de la orden de fabricación (misma hoja que se sacaba en SAP con el botón PDF): dos recuadros,
// el de la orden y, debajo de la línea de corte, el que se pega físicamente en la pieza para no perder la trazabilidad.
// Se imprime con el diálogo del navegador (Imprimir / Guardar como PDF).

interface OrdenSap {
    noOrden: string;
    fechaVencimiento: string;
    cliente: string;
    clienteNombre: string;
    pedidoVinculado: string;
    numeroLote: string;
    tipo: string;
    estado: string;
    origen: string;
    noProducto: string;
    descripcionProducto: string;
    almacen: string;
    comentarios: string;
    cantPlanificada: number | string;
    cantCompletada: number | string;
    cantRechazada: number | string;
    nombreUN: string;
}

const n = (v: number | string | null | undefined) => {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
};
const cant = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2 });

export default function ImprimirOfPage(props: { params: Promise<{ docNum: string }> }) {
    const { docNum } = use(props.params);
    const router = useRouter();
    const [orden, setOrden] = useState<OrdenSap | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let vivo = true;
        (async () => {
            const { data } = await supabase.auth.getUser();
            if (!data?.user) { router.push('/login'); return; }
            try {
                const res = await fetch(`/api/sap/production-orders/${encodeURIComponent(docNum)}`, { cache: 'no-store' });
                const json = await res.json();
                if (!res.ok) throw new Error(json?.error || `SAP respondió ${res.status}`);
                if (vivo) setOrden(json);
            } catch (e: unknown) {
                if (vivo) setError((e as Error)?.message || 'No se pudo consultar la orden en SAP');
            }
        })();
        return () => { vivo = false; };
    }, [docNum, router]);

    // Abre el diálogo de imprimir apenas carga la orden (y el logo)
    useEffect(() => {
        if (!orden) return;
        document.title = `Orden de fabricación ${orden.noOrden}`;
        const t = setTimeout(() => window.print(), 600);
        return () => clearTimeout(t);
    }, [orden]);

    const un = orden?.nombreUN || 'UN';
    const planificada = n(orden?.cantPlanificada), completa = n(orden?.cantCompletada), rechazada = n(orden?.cantRechazada);
    const abierta = Math.max(0, planificada - completa - rechazada);

    return (
        <div className="min-h-screen bg-slate-200 print:bg-white text-black">
            <style>{`
                @page { size: letter portrait; margin: 10mm; }
                @media print { .no-print { display: none !important; } .hoja { box-shadow: none !important; margin: 0 !important; } }
            `}</style>

            {/* Barra (no se imprime) */}
            <div className="no-print sticky top-0 z-10 bg-[#324354] text-white px-4 h-12 flex items-center gap-3">
                <button onClick={() => (window.history.length > 1 ? router.back() : router.push('/consulta-sap'))} className="flex items-center gap-1.5 text-sm font-bold hover:opacity-80">
                    <ArrowLeft className="w-4 h-4" /> Volver
                </button>
                <span className="text-sm font-bold flex-1">Orden de fabricación {docNum}</span>
                <button onClick={() => window.print()} disabled={!orden} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#324354] text-sm font-black disabled:opacity-50">
                    <Printer className="w-4 h-4" /> Imprimir
                </button>
            </div>

            {!orden ? (
                <div className="no-print flex flex-col items-center justify-center py-24 gap-3 text-slate-600">
                    {error ? (
                        <p className="text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3">{error}</p>
                    ) : (
                        <><Loader2 className="w-8 h-8 animate-spin" /><span className="text-sm font-medium">Consultando la orden en SAP…</span></>
                    )}
                </div>
            ) : (
                <div className="hoja bg-white mx-auto my-6 shadow-lg w-[200mm] max-w-full p-[8mm] print:p-0 print:w-full" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>

                    {/* Recuadro 1: la orden */}
                    <div className="flex items-center gap-8">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo-firplak.png" alt="FIRPLAK" className="h-14 w-auto" />
                        <h1 className="text-[22px] font-bold flex-1">Orden de fabricación</h1>
                        <span className="text-[26px] font-bold">{orden.noOrden}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-6 mt-5 text-[13px]">
                        <dl className="space-y-1">
                            <Fila t="Fecha de vencimiento" v={orden.fechaVencimiento} />
                            <Fila t="Cod. Cliente" v={orden.cliente} />
                            <Fila t="Pedido" v={orden.pedidoVinculado} />
                            <Fila t="Tipo de pedido" v={orden.tipo} />
                        </dl>
                        <dl className="space-y-1">
                            <Fila t="Origen" v={orden.origen} />
                            <Fila t="Cliente" v={orden.clienteNombre} />
                            <Fila t="Número de lote" v={orden.numeroLote} />
                            <Fila t="Estado del pedido" v={orden.estado} />
                        </dl>
                    </div>

                    <dl className="mt-5 space-y-1 text-[13px]">
                        <Fila t="Núm. artículo" v={orden.noProducto} />
                        <Fila t="Descripción artículo" v={orden.descripcionProducto} />
                        <Fila t="Cod. de almacén" v={orden.almacen} />
                    </dl>

                    <div className="grid grid-cols-2 gap-x-6 mt-3 text-[13px]">
                        <div>
                            <p className="font-bold text-[14px]">Comentarios sobre la orden</p>
                            <p className="mt-0.5 whitespace-pre-wrap">{orden.comentarios}</p>
                        </div>
                        <table className="self-start">
                            <tbody>
                                {([['Cantidad planificada', planificada], ['Cantidad completa', completa], ['Cantidad rechazada', rechazada], ['Cantidad abierta', abierta]] as [string, number][]).map(([t, v]) => (
                                    <tr key={t}>
                                        <td className="font-bold text-[14px] pr-6 py-0.5">{t}</td>
                                        <td className="text-right pr-4">{cant(v)}</td>
                                        <td>{un}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Línea de corte */}
                    <div className="relative my-5 border-t-2 border-black">
                        <span className="absolute right-0 -top-3 bg-white pl-1 text-lg leading-none">✂</span>
                    </div>

                    {/* Recuadro 2: se recorta y se pega en la pieza */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo-firplak.png" alt="FIRPLAK" className="h-9 w-auto mb-1.5" />
                    <table className="w-full border-collapse border-2 border-black text-[13px] table-fixed">
                        <colgroup>
                            <col className="w-[11%]" /><col className="w-[11%]" /><col className="w-[15%]" /><col className="w-[17%]" />
                            <col className="w-[17%]" /><col className="w-[19%]" /><col className="w-[10%]" />
                        </colgroup>
                        <thead>
                            <tr className="text-[14px]">
                                {['Pedido', 'Ord Fab.', 'Cod. Cliente', 'Cliente', 'Cod. Producto', 'Descripción', 'Cantidad'].map(h => (
                                    <th key={h} className="border-2 border-black px-1 py-1.5 font-bold">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="align-top font-bold text-center break-words">
                                <td className="border-2 border-black px-1 py-2">{orden.pedidoVinculado}</td>
                                <td className="border-2 border-black px-1 py-2">{orden.noOrden}</td>
                                <td className="border-2 border-black px-1 py-2">{orden.cliente}</td>
                                <td className="border-2 border-black px-1 py-2">{orden.clienteNombre}</td>
                                <td className="border-2 border-black px-1 py-2">{orden.noProducto}</td>
                                <td className="border-2 border-black px-1 py-2">{orden.descripcionProducto}</td>
                                <td className="border-2 border-black px-1 py-2">{cant(planificada)}</td>
                            </tr>
                            <tr className="h-16 text-[14px]">
                                <td className="border-2 border-black px-1 font-bold">Fecha</td>
                                <td className="border-2 border-black" />
                                <td className="border-2 border-black px-1 font-bold text-center">Nombre del operario</td>
                                <td className="border-2 border-black" />
                                <td className="border-2 border-black px-1 font-bold text-center">Caja con accesorios</td>
                                <td className="border-2 border-black" colSpan={2} />
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

function Fila({ t, v }: { t: string; v: React.ReactNode }) {
    return (
        <div className="flex gap-3 items-baseline">
            <dt className="font-bold text-[14px] whitespace-nowrap">{t}</dt>
            <dd>{v || ''}</dd>
        </div>
    );
}
