import type { DatosAutoMs, ManualMs } from '@/lib/informe-turno/ms'
import { PROCESOS_PARO_REAL, esAlimentacionOAlistamiento, kilosDelDia, personasAusentes, piezasDelDia, totalMesones } from '@/lib/informe-turno/ms'
import { jornadaMs } from '@/lib/informe-turno/dotacionMs'
import type { DiaPlanta, Paro } from './calculo'
import { cargarParametros, catalogoParos, diaRegistrado, guardarDia, ultimoDia } from './datos'
import { crearClasificador } from './clasificarParo'

// Informe de Turno MS → Productividad (prod_dia_planta y prod_paros), como antes se llenaban BD_MS y BD_PAROS del Excel.
// Lo que el informe no trae (horarios, mano de obra teórica por turno, objetivo PHH) se toma del día ya registrado
// o, si no existe, del último día de MS.

const num = (s: string | undefined) => { const v = Number(String(s ?? '').trim().replace(',', '.')); return String(s ?? '').trim() === '' || isNaN(v) ? null : v }
const SE_ARRASTRAN = ['hora_inicio_produccion', 'hora_fin_produccion', 'tiempo_alimentacion', 'tiempo_no_producion', 'mo_teorica_ms_t1', 'mo_teorica_ms_t2', 'mo_teorica_ms_t3', 'tiempo_t1', 'tiempo_t2', 'tiempo_t3']

export async function registrarProductividadDesdeInformeMs(fecha: string, m: ManualMs, a: DatosAutoMs | null, email: string | null) {
    const [params, reg, ult, historico] = await Promise.all([cargarParametros(), diaRegistrado('MS', fecha), ultimoDia('MS', fecha), catalogoParos('MS').catch(() => [] as Paro[])])
    const base = reg.dia || ult
    if (!base) throw new Error('No hay días anteriores de MS en productividad para tomar horarios y mano de obra teórica.')
    const detBase = (base.detalle || {}) as Record<string, unknown>
    const detalle: Record<string, unknown> = {}
    for (const k of SE_ARRASTRAN) if (detBase[k] != null) detalle[k] = detBase[k]
    // Mano de obra teórica y tiempos por turno: del Esquema de Personal que trae el informe (sin nuevos ni personas con novedad)
    // Horario del día como BD_MS: lunes a viernes 6:00 a 16:27 (alimentación 48, no producción 20); sábado 6:00 a 13:20 (20 y 20)
    const j = jornadaMs(fecha)
    Object.assign(detalle, { hora_inicio_produccion: j.inicio, hora_fin_produccion: j.fin, tiempo_alimentacion: j.alimentacion, tiempo_no_producion: j.noProduccion })
    m.dotacion?.turnos.slice(0, 3).forEach((t, i) => { detalle[`mo_teorica_ms_t${i + 1}`] = t.personas; detalle[`tiempo_t${i + 1}`] = t.minutos })
    Object.assign(detalle, {
        ausentismo_general: personasAusentes(m),
        real_pintura_linea_1: a?.pintura.l1 ?? null, real_pintura_linea_2: a?.pintura.l2 ?? null, real_pintura_linea_3: a?.pintura.l3 ?? null,
        real_pintura: a?.pintura.total ?? null, real_vaciado: a?.vaciado.total ?? null,
        adm: num(m.adm), cnc_pulido: num(m.cnc), mesones: totalMesones(m), mesones_solo: num(m.mesones), mesa_trabajo: num(m.mesaTrabajo), barras: num(m.barras),   // mesones = mesones + mesas de trabajo + barras
        calidad: a?.calidad == null ? null : a.calidad / 100,
    })
    // Tiempo real de producción: (fin − inicio) − alimentación − no producción, igual que la hoja BD_MS
    const aMin = (v: unknown) => {
        if (typeof v === 'number') return Math.round(v * 1440)
        const x = String(v ?? '').match(/^(\d{1,2}):(\d{2})/); return x ? Number(x[1]) * 60 + Number(x[2]) : null
    }
    const ini = aMin(detalle.hora_inicio_produccion), fin = aMin(detalle.hora_fin_produccion)
    const tiempo = ini != null && fin != null ? fin - ini - (Number(detalle.tiempo_alimentacion) || 0) - (Number(detalle.tiempo_no_producion) || 0) : base.tiempo_min

    const dia = {
        fecha, planta: 'MS', tiempo_min: tiempo, obj_phh: base.obj_phh,
        real_piezas: piezasDelDia(m), kg_real: kilosDelDia(m), detalle,   // con las piezas empacadas: + las de hoy − las del día anterior
    } as DiaPlanta

    // Paros: los reflejados (con su familia) cuentan en las pérdidas; los reales de pintura y vaciado quedan como registro
    const conCausa = (l: { minutos: string; causa: string; familia?: string }[]) => l.filter(p => p.causa.trim() && (num(p.minutos) ?? 0) > 0)
    // Proceso, familia, modo, equipo, área y responsable: con el histórico de MS, como se llenaba BD_PAROS (lo del informe manda)
    const clasificar = crearClasificador(historico)
    const paros: Paro[] = [
        ...PROCESOS_PARO_REAL.flatMap(({ lista, proceso }) => conCausa(m[lista] || []).filter(p => !esAlimentacionOAlistamiento(p.causa)).map(p => ({ proceso, tipo: 'REAL', p }))),
        ...conCausa(m.reflejados).map(p => ({ proceso: '', tipo: 'REFLEJADO', p })),
    ].map(({ proceso, tipo, p }) => ({
        fecha, planta: 'MS', proceso: proceso || null, familia: (p as { familia?: string }).familia || null, modo_perdida: null, equipo: null,
        descripcion: p.causa.trim().toUpperCase(), minutos: num(p.minutos) ?? 0, tipo, area_responsable: null, responsable: null,
    } as Paro)).map(p => ({ ...p, ...clasificar('MS', p.descripcion || '', p) }))
    return guardarDia(dia, paros, params, 'informe_turno', email)
}
