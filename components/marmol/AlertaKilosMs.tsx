'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, X } from 'lucide-react'
import { EstadoKilosMs, LIMITE_CAIDA_KG, PiezasEnProceso, leerEstadoKilosMs, leerPiezasEnProceso } from '@/lib/marmol/alertaKilosMs'

// Signo de admiración al lado de los kilos de MS: sale solo si la entrega va más de 300 kg por debajo de lo esperado.
// Se revisa cada 5 minutos, al volver a la pestaña y cuando cambian los kilos de la pantalla (version).
export default function AlertaKilosMs({ version }: { version?: number | string }) {
    const [estado, setEstado] = useState<EstadoKilosMs | null>(null)
    const [abierta, setAbierta] = useState(false)

    useEffect(() => {
        let vivo = true
        const leer = () => {
            if (document.hidden) return
            // Si falla la lectura no se inventa una alerta ni se quita la que había
            leerEstadoKilosMs().then(e => { if (vivo) setEstado(e) }).catch(e => console.error('Alerta de kilos MS:', e))
        }
        const inicio = setTimeout(leer, 800) // agrupa varios cambios seguidos de los kilos
        const cada = setInterval(leer, 5 * 60_000)
        document.addEventListener('visibilitychange', leer)
        return () => { vivo = false; clearTimeout(inicio); clearInterval(cada); document.removeEventListener('visibilitychange', leer) }
    }, [version])

    if (!estado?.alerta) return null
    return (
        <>
            <button type="button" onClick={() => setAbierta(true)} aria-label={`Alerta: ${estado.caida} kilos por debajo de lo esperado`}
                title={`Van ${kg(estado.caida)} por debajo de lo esperado en la entrega ${estado.numero}. Clic para ver qué hacer`}
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#d14747] text-white text-sm font-black leading-none ring-2 ring-white animate-pulse shrink-0">!</button>
            {abierta && <Detalle estado={estado} onClose={() => setAbierta(false)} />}
        </>
    )
}

const num = (v: number) => Math.round(v).toLocaleString('es-CO')
const kg = (v: number) => `${num(v)} kg`

function Detalle({ estado: e, onClose }: { estado: EstadoKilosMs; onClose: () => void }) {
    const [piezas, setPiezas] = useState<PiezasEnProceso[] | null>(null)
    const [error, setError] = useState(false)
    useEffect(() => {
        let vivo = true
        leerPiezasEnProceso().then(p => { if (vivo) setPiezas(p) }).catch(() => { if (vivo) setError(true) })
        const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose() }
        window.addEventListener('keydown', tecla)
        return () => { vivo = false; window.removeEventListener('keydown', tecla) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return createPortal(
        <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 sm:p-5 overflow-y-auto"
            onMouseDown={ev => { if (ev.target === ev.currentTarget) onClose() }}>
            <div role="dialog" aria-modal="true" className="bg-white rounded-2xl p-4 sm:p-5 border-2 border-[#324354] shadow-2xl w-full max-w-lg max-h-[94vh] overflow-y-auto space-y-4 text-[#324354] normal-case text-left">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <span className="text-xs font-black uppercase bg-[#d14747]/10 text-[#d14747] px-2.5 py-1 rounded-md inline-flex items-center gap-1.5"><AlertTriangle size={14} /> Kilos por debajo</span>
                        <h2 className="text-xl font-black mt-1.5">Faltan {kg(e.caida)} en la entrega {e.numero} de {e.total}</h2>
                    </div>
                    <button type="button" onClick={onClose} title="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 shrink-0"><X size={18} /></button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                    {[['Entregado', e.entregado], ['Debería ir', e.esperado], ['Meta del día', e.meta]].map(([t, v]) => (
                        <div key={t} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                            <div className="text-[10px] font-black uppercase text-slate-500">{t}</div>
                            <div className="text-lg font-black leading-tight">{num(v as number)} <span className="text-xs">kg</span></div>
                        </div>
                    ))}
                </div>

                {e.ayer > 0 && (
                    <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">
                        Lo entregado incluye <b>{kg(e.ayer)}</b> empacados el {e.ayerFecha?.split('-').reverse().join('/')} que salieron en la primera entrega y no cuentan para hoy: por eso &quot;Debería ir&quot; los suma.
                    </p>
                )}

                <div>
                    <h3 className="text-sm font-black mb-1">Para llegar a la meta</h3>
                    {e.siguientes.length
                        ? <ul className="text-sm space-y-0.5">{e.siguientes.map(s => <li key={s.numero} className="flex justify-between"><span>Entrega {s.numero} (antes de las {s.hora})</span><b>{kg(s.kilos)}</b></li>)}</ul>
                        : <p className="text-sm">Ya pasó la última entrega programada: quedan faltando <b>{kg(e.meta + e.ayer - e.entregado)}</b> para la meta.</p>}
                </div>

                <div>
                    <h3 className="text-sm font-black mb-1">De dónde se pueden recuperar</h3>
                    <p className="text-xs text-slate-500 mb-1">Piezas de órdenes abiertas, de la más cerca a la más lejos de entregarse.</p>
                    {error ? <p className="text-sm text-[#d14747] font-bold">No se pudieron leer las piezas en proceso.</p>
                        : !piezas ? <p className="text-sm text-slate-400">Cargando…</p>
                            : !piezas.length ? <p className="text-sm">No hay piezas en proceso.</p>
                                : <table className="w-full text-sm"><tbody>{piezas.map(p => (
                                    <tr key={p.proceso} className="border-b border-slate-100"><td className="py-1">{p.proceso}</td><td className="text-right">{num(p.piezas)} pz</td><td className="text-right font-black w-28">{kg(p.kilos)}</td></tr>
                                ))}</tbody></table>}
                </div>

                <p className="text-[11px] text-slate-500">La alerta sale con más de {LIMITE_CAIDA_KG} kg de diferencia. La meta sale del Esquema de Personal y lo esperado, de cómo se reparten normalmente las entregas del día.</p>
            </div>
        </div>, document.body)
}
