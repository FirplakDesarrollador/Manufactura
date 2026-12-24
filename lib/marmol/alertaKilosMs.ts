import { supabase } from '@/lib/supabase'
import { cargarDotacionMs, esJornadaCortaMs } from '@/lib/informe-turno/dotacionMs'
import { cargarEntregadoMs, cargarInformeAnteriorMs, totalEmpaque } from '@/lib/informe-turno/ms'

// Alerta de kilos de MS (16/12/2026): avisa cuando lo entregado va más de 300 kg por debajo de lo que debería ir.
// Entregas y % de los kilos del día acumulado en cada una: historial de digitado del 20/11 al 15/12/2026
// (lunes a viernes 4 entregas, sábado 2). "hora" = cuando esa entrega ya terminó de digitarse; antes no se exige.
// La meta es KG OBJETIVO DIA del Esquema de Personal, la misma del Informe de Turno.
// Las piezas que quedaron empacadas el día anterior (Informe de Turno) se entregan hoy en la primera entrega pero no
// cuentan para hoy (21/12/2026): se suman a lo que debe ir desde la primera entrega y a lo que falta para la meta.
export const LIMITE_CAIDA_KG = 300
export interface CorteEntrega { hora: string; parte: number }
const SEMANA: CorteEntrega[] = [{ hora: '08:45', parte: 0.31 }, { hora: '11:00', parte: 0.55 }, { hora: '13:10', parte: 0.79 }, { hora: '14:50', parte: 1 }]
const SABADO: CorteEntrega[] = [{ hora: '08:50', parte: 0.6 }, { hora: '11:25', parte: 1 }]
// Jornada corta (24/12/2026, hasta las 13:20): 3 entregas, las mismas 3 primeras de entre semana (8:00, 10:30 y 12:30,
// digitadas hacia las 08:45, 11:00 y 13:10), con su reparto normal (31 %, 55 % y 79 %) llevado a que la tercera sea el 100 %.
const CORTA: CorteEntrega[] = [{ hora: '08:45', parte: 0.39 }, { hora: '11:00', parte: 0.7 }, { hora: '13:10', parte: 1 }]
export const DIA_JORNADA_CORTA = 7

/** Entregas del día de la semana (0 = domingo: no hay entregas; DIA_JORNADA_CORTA = día de jornada corta) */
export const entregasDelDia = (dia: number): CorteEntrega[] => (dia === 0 ? [] : dia === DIA_JORNADA_CORTA ? CORTA : dia === 6 ? SABADO : SEMANA)

export interface EstadoKilosMs {
    numero: number        // última entrega que ya debió salir
    total: number         // entregas del día
    esperado: number      // kilos que deberían ir
    entregado: number
    caida: number         // esperado − entregado (positivo = por debajo)
    alerta: boolean
    meta: number
    ayer: number          // kilos empacados el día anterior que se entregan hoy y no cuentan para hoy
    ayerFecha: string | null
    siguientes: { numero: number; hora: string; kilos: number }[] // kilos que debe llevar cada entrega que falta para llegar a la meta
}

/** Estado a una hora "HH:MM"; null si todavía no termina la primera entrega o no hay meta */
export function estadoKilos(meta: number, entregado: number, dia: number, hora: string, ayer = 0, ayerFecha: string | null = null): EstadoKilosMs | null {
    const cortes = entregasDelDia(dia)
    const pasadas = cortes.filter(c => c.hora <= hora).length
    if (!pasadas || !(meta > 0)) return null
    const parte = cortes[pasadas - 1].parte
    const esperado = Math.round(meta * parte + ayer) // lo del día anterior sale completo en la primera entrega
    const caida = Math.round(esperado - entregado)
    const falta = Math.max(0, meta + ayer - entregado)
    const siguientes = cortes.slice(pasadas).map((c, i) => ({
        numero: pasadas + i + 1, hora: c.hora,
        kilos: Math.round(falta * (c.parte - cortes[pasadas + i - 1].parte) / (1 - parte))
    }))
    return { numero: pasadas, total: cortes.length, esperado, entregado, caida, alerta: caida > LIMITE_CAIDA_KG, meta, ayer: Math.round(ayer), ayerFecha, siguientes }
}

/** Fecha, día y hora de Colombia, sin depender del reloj configurado en el equipo */
export function ahoraColombia(d = new Date()) {
    const c = new Date(d.getTime() - 5 * 3_600_000)
    return { fecha: c.toISOString().slice(0, 10), dia: c.getUTCDay(), hora: c.toISOString().slice(11, 16) }
}

export async function leerEstadoKilosMs(): Promise<EstadoKilosMs | null> {
    const { fecha, dia: hoy, hora } = ahoraColombia()
    const dia = esJornadaCortaMs(fecha) ? DIA_JORNADA_CORTA : hoy   // jornada corta: 3 entregas
    if (!entregasDelDia(dia).some(c => c.hora <= hora)) return null
    const [dotacion, entregado, anterior] = await Promise.all([
        cargarDotacionMs(fecha), cargarEntregadoMs(supabase, fecha),
        cargarInformeAnteriorMs(supabase, fecha).catch(() => null) // si no se puede leer, la alerta sigue sin descontar
    ])
    const ayer = anterior?.datos?.manual ? totalEmpaque(anterior.datos.manual, 'hoy').kilos : 0
    return estadoKilos(dotacion.metaKilos || 0, entregado.kilos, dia, hora, ayer, ayer > 0 ? anterior!.fecha : null)
}

// Piezas de órdenes abiertas que están más cerca de entregarse: de ahí salen los kilos para recuperar la caída
const CERCA: { estado: string; nombre: string }[] = [
    { estado: 'Empaque', nombre: 'Empaque' }, { estado: 'Acabado', nombre: 'Acabado' }, { estado: 'Pulido', nombre: 'Pulido' },
    { estado: 'Reparacion', nombre: 'Reparación' }, { estado: 'Desgelcada', nombre: 'Desgelcada' }, { estado: 'Vaciado', nombre: 'Vaciado' }
]
export interface PiezasEnProceso { proceso: string; piezas: number; kilos: number }
export async function leerPiezasEnProceso(): Promise<PiezasEnProceso[]> {
    const { data, error } = await supabase.from('query_trazabilidad_ms').select('estado, kilos_vaciados')
        .in('estado', CERCA.map(c => c.estado)).eq('of_pendiente', true).order('id', { ascending: false }).limit(1000)
    if (error) throw error
    return CERCA.map(c => {
        const f = (data || []).filter(r => r.estado === c.estado)
        return { proceso: c.nombre, piezas: f.length, kilos: Math.round(f.reduce((s, r) => s + (Number(r.kilos_vaciados) || 0), 0)) }
    }).filter(x => x.piezas > 0)
}
