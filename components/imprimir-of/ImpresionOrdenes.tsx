'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';

// Impresión de órdenes de fabricación (misma hoja que se sacaba en SAP con el botón PDF): el recuadro de la orden y
// 3 etiquetas completas que se recortan y se pegan en la pieza para no perder la trazabilidad.
// Una hoja por orden. Se imprime con el diálogo del navegador (Imprimir o Guardar como PDF: todas en un solo PDF).
// Si la página está dentro de un marco (impresión sin abrir pestaña nueva) avisa a la ventana que la contiene.

export interface OrdenSap {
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

// Mensaje a la ventana que contiene el marco de impresión (lib/imprimirOrdenes.ts)
const avisar = (msg: { estado: 'progreso' | 'listo' | 'error'; cargadas?: number; total?: number; errores?: string[]; texto?: string }) => {
    if (window.parent !== window) window.parent.postMessage({ tipo: 'imprimir-of', ...msg }, window.location.origin);
};

export default function ImpresionOrdenes({ ofs }: { ofs: string[] }) {
    const router = useRouter();
    const [ordenes, setOrdenes] = useState<OrdenSap[]>([]);
    const [errores, setErrores] = useState<string[]>([]);
    const [listo, setListo] = useState(false);
    const enMarco = typeof window !== 'undefined' && window.parent !== window;

    useEffect(() => {
        let vivo = true;
        (async () => {
            const { data } = await supabase.auth.getUser();
            if (!data?.user) {
                if (enMarco) avisar({ estado: 'error', texto: 'La sesión se cerró: vuelva a iniciar sesión.' });
                else router.push('/login');
                return;
            }
            const res: (OrdenSap | null)[] = new Array(ofs.length).fill(null);
            const errs: string[] = [];
            let cargadas = 0;
            // De a 3 consultas a SAP a la vez para no saturarlo
            let i = 0;
            const trabajador = async () => {
                while (i < ofs.length) {
                    const k = i++;
                    try {
                        const r = await fetch(`/api/sap/production-orders/${encodeURIComponent(ofs[k])}`, { cache: 'no-store' });
                        const j = await r.json();
                        if (!r.ok) throw new Error(j?.error || `SAP respondió ${r.status}`);
                        res[k] = j;
                    } catch (e: unknown) {
                        errs.push(`OF ${ofs[k]}: ${(e as Error)?.message || 'no se pudo consultar'}`);
                    }
                    cargadas++;
                    avisar({ estado: 'progreso', cargadas, total: ofs.length });
                }
            };
            await Promise.all([trabajador(), trabajador(), trabajador()]);
            if (!vivo) return;
            const ok = res.filter((x): x is OrdenSap => !!x);
            setOrdenes(ok);
            setErrores(errs);
            setListo(true);
            if (!ok.length) avisar({ estado: 'error', errores: errs, texto: errs[0] || 'No se encontró ninguna orden' });
        })();
        return () => { vivo = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ofs.join(',')]);

    // Con las órdenes en pantalla (y los logos cargados) se abre el diálogo de imprimir
    useEffect(() => {
        if (!listo || !ordenes.length) return;
        document.title = ordenes.length === 1 ? `Orden de fabricación ${ordenes[0].noOrden}` : `Órdenes de fabricación (${ordenes.length})`;
        const t = setTimeout(() => {
            avisar({ estado: 'listo', errores, total: ordenes.length });
            window.print();
        }, 700);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listo, ordenes.length]);

    return (
        <div className="min-h-screen bg-slate-200 print:bg-white text-black">
            <style>{`
                @page { size: letter portrait; margin: 8mm; }
                @media print { .no-print { display: none !important; } .hoja { box-shadow: none !important; margin: 0 !important; } }
                .hoja + .hoja { break-before: page; }
            `}</style>

            {/* Barra (no se imprime) */}
            <div className="no-print sticky top-0 z-10 bg-[#324354] text-white px-4 h-12 flex items-center gap-3">
                <button onClick={() => (window.history.length > 1 ? router.back() : router.push('/consulta-sap'))} className="flex items-center gap-1.5 text-sm font-bold hover:opacity-80">
                    <ArrowLeft className="w-4 h-4" /> Volver
                </button>
                <span className="text-sm font-bold flex-1">
                    {ofs.length === 1 ? `Orden de fabricación ${ofs[0]}` : `${ordenes.length} de ${ofs.length} órdenes de fabricación`}
                </span>
                <button onClick={() => window.print()} disabled={!ordenes.length} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#324354] text-sm font-black disabled:opacity-50">
                    <Printer className="w-4 h-4" /> Imprimir
                </button>
            </div>

            {errores.length > 0 && (
                <div className="no-print max-w-[200mm] mx-auto mt-4 text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 space-y-0.5">
                    <p>No se pudieron traer de SAP ({errores.length}):</p>
                    {errores.map(e => <p key={e} className="font-medium">{e}</p>)}
                </div>
            )}

            {!listo ? (
                <div className="no-print flex flex-col items-center justify-center py-24 gap-3 text-slate-600">
                    <Loader2 className="w-8 h-8 animate-spin" />
                    <span className="text-sm font-medium">Consultando {ofs.length === 1 ? 'la orden' : `${ofs.length} órdenes`} en SAP…</span>
                </div>
            ) : (
                ordenes.map(o => <HojaOf key={o.noOrden} orden={o} />)
            )}
        </div>
    );
}

// Una hoja carta: recuadro de la orden + 3 etiquetas completas
export function HojaOf({ orden }: { orden: OrdenSap }) {
    const un = orden.nombreUN || 'UN';
    const planificada = n(orden.cantPlanificada), completa = n(orden.cantCompletada), rechazada = n(orden.cantRechazada);
    const abierta = Math.max(0, planificada - completa - rechazada);
    return (
        <div className="hoja bg-white mx-auto my-6 shadow-lg w-[200mm] max-w-full p-[8mm] print:p-0 print:w-full" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
            {/* Recuadro de la orden */}
            <div className="flex items-center gap-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo-firplak.png" alt="FIRPLAK" className="h-12 w-auto" />
                <h1 className="text-[20px] font-bold flex-1">Orden de fabricación</h1>
                <span className="text-[24px] font-bold">{orden.noOrden}</span>
            </div>

            <div className="grid grid-cols-2 gap-x-6 mt-3 text-[12px]">
                <dl className="space-y-0.5">
                    <Fila t="Fecha de vencimiento" v={orden.fechaVencimiento} />
                    <Fila t="Cod. Cliente" v={orden.cliente} />
                    <Fila t="Pedido" v={orden.pedidoVinculado} />
                    <Fila t="Tipo de pedido" v={orden.tipo} />
                </dl>
                <dl className="space-y-0.5">
                    <Fila t="Origen" v={orden.origen} />
                    <Fila t="Cliente" v={orden.clienteNombre} />
                    <Fila t="Número de lote" v={orden.numeroLote} />
                    <Fila t="Estado del pedido" v={orden.estado} />
                </dl>
            </div>

            <dl className="mt-3 space-y-0.5 text-[12px]">
                <Fila t="Núm. artículo" v={orden.noProducto} />
                <Fila t="Descripción artículo" v={orden.descripcionProducto} />
                <Fila t="Cod. de almacén" v={orden.almacen} />
            </dl>

            <div className="grid grid-cols-2 gap-x-6 mt-2 text-[12px]">
                <div>
                    <p className="font-bold text-[13px]">Comentarios sobre la orden</p>
                    <p className="mt-0.5 whitespace-pre-wrap">{orden.comentarios}</p>
                </div>
                <table className="self-start">
                    <tbody>
                        {([['Cantidad planificada', planificada], ['Cantidad completa', completa], ['Cantidad rechazada', rechazada], ['Cantidad abierta', abierta]] as [string, number][]).map(([t, v]) => (
                            <tr key={t}>
                                <td className="font-bold text-[13px] pr-6 py-px">{t}</td>
                                <td className="text-right pr-4">{cant(v)}</td>
                                <td>{un}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Las 3 etiquetas que se recortan y se pegan en la pieza: completas, con todas sus columnas */}
            {[0, 1, 2].map(i => (
                <div key={i}>
                    <Corte />
                    <Etiqueta orden={orden} cantidad={cant(planificada)} />
                </div>
            ))}
        </div>
    );
}

// Línea por donde se recorta
function Corte() {
    return (
        <div className="relative my-3 border-t-2 border-dashed border-black">
            <span className="absolute right-0 -top-[11px] bg-white pl-1 text-base leading-none">✂</span>
        </div>
    );
}

// Recuadro que se pega en la pieza (no se parte entre páginas)
function Etiqueta({ orden, cantidad }: { orden: OrdenSap; cantidad: string }) {
    const celda = 'border-2 border-black px-1';
    return (
        <div style={{ breakInside: 'avoid' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-firplak.png" alt="FIRPLAK" className="h-7 w-auto mb-1" />
            <table className="w-full border-collapse border-2 border-black text-[12px] table-fixed">
                <colgroup>
                    <col className="w-[10%]" /><col className="w-[10%]" /><col className="w-[16%]" /><col className="w-[17%]" />
                    <col className="w-[18%]" /><col className="w-[21%]" /><col className="w-[8%]" />
                </colgroup>
                <thead>
                    <tr className="text-[12.5px]">
                        {['Pedido', 'Ord Fab.', 'Cod. Cliente', 'Cliente', 'Cod. Producto', 'Descripción', 'Cant.'].map(h => (
                            <th key={h} className={`${celda} py-1 font-bold`}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    <tr className="align-top font-bold text-center break-words leading-tight">
                        <td className={`${celda} py-1.5`}>{orden.pedidoVinculado}</td>
                        <td className={`${celda} py-1.5`}>{orden.noOrden}</td>
                        <td className={`${celda} py-1.5`}>{orden.cliente}</td>
                        <td className={`${celda} py-1.5`}>{orden.clienteNombre}</td>
                        <td className={`${celda} py-1.5`}>{orden.noProducto}</td>
                        <td className={`${celda} py-1.5`}>{orden.descripcionProducto}</td>
                        <td className={`${celda} py-1.5`}>{cantidad}</td>
                    </tr>
                    <tr className="h-11 text-[12.5px]">
                        <td className={`${celda} font-bold`}>Fecha</td>
                        <td className={celda} />
                        <td className={`${celda} font-bold text-center`}>Nombre del operario</td>
                        <td className={celda} />
                        <td className={`${celda} font-bold text-center`}>Caja con accesorios</td>
                        <td className={celda} colSpan={2} />
                    </tr>
                </tbody>
            </table>
        </div>
    );
}

function Fila({ t, v }: { t: string; v: React.ReactNode }) {
    return (
        <div className="flex gap-3 items-baseline">
            <dt className="font-bold text-[13px] whitespace-nowrap">{t}</dt>
            <dd>{v || ''}</dd>
        </div>
    );
}
