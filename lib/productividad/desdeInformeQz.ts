import { META_QZ_INICIAL, MO_TEORICA_QZ, TIEMPO_LABORADO_QZ, aNum, type ManualQz } from '@/lib/informe-turno/qz'
import type { DiaPlanta, Paro } from './calculo'
import { crearClasificador, type Clasificacion } from './clasificarParo'
import { cargarParametros, catalogoParos, diaRegistrado, guardarDia, ultimoDia } from './datos'

// Informe de Turno QZ → Productividad de RTM / Quarzstone (prod_dia_planta y prod_paros), como antes se llenaban BD_RTM y BD_PAROS.

/** Meta, tiempo y personas que se proponen: los del día ya registrado o los del último día de la planta. */
export async function valoresBaseQz(fecha: string) {
    const [reg, ult] = await Promise.all([diaRegistrado('RTM', fecha), ultimoDia('RTM', fecha)])
    const b = reg.dia || ult
    const n = (v: number | null | undefined, defecto: number) => String(Number(v) > 0 ? Number(v) : defecto)
    return { meta: n(b?.obj_piezas, META_QZ_INICIAL), tiempo: n(b?.tiempo_min, TIEMPO_LABORADO_QZ), moTeorica: n(b?.mo_teorica, MO_TEORICA_QZ) }
}

// Así se clasifica en BD_PAROS
const SIN_PROGRAMACION: Clasificacion = { proceso: 'ACABADO', familia: 'INDUCIDO', modo_perdida: 'BAJA PROGRAMACION', equipo: 'NO APLICA', area_responsable: 'COMERCIAL', responsable: 'L. ESCOBAR' }

export async function registrarProductividadDesdeInformeQz(fecha: string, m: ManualQz, email: string | null) {
    const [params, reg, ult, historico] = await Promise.all([cargarParametros(), diaRegistrado('RTM', fecha), ultimoDia('RTM', fecha), catalogoParos('RTM').catch(() => [] as Paro[])])
    const base = (reg.dia || ult)?.detalle as Record<string, unknown> | undefined
    const tiempo = aNum(m.tiempo) ?? TIEMPO_LABORADO_QZ, meta = aNum(m.meta) ?? META_QZ_INICIAL, mo = aNum(m.moTeorica) ?? MO_TEORICA_QZ
    const ausentes = m.ausentismos.filter(x => x.nombre.trim()).length
    const qz = aNum(m.qzAcabado) ?? 0, rtm = aNum(m.rtmAcabado) ?? 0
    const dia = {
        fecha, planta: 'RTM', tiempo_min: tiempo, mo_teorica: mo, mo_real: Math.max(0, mo - ausentes), obj_piezas: meta, obj_prod: params.objetivo_productividad,
        detalle: {
            tcp_min: base?.tcp_min ?? 50, obj_tmp: base?.obj_tmp ?? 20, obj_fppm: base?.obj_fppm ?? 2, ausentismo: ausentes,
            rtm_inyeccion: aNum(m.rtmInyeccion) ?? 0, rtm_acabado: rtm, quarzstone_perforadas: aNum(m.qzPerforadas) ?? 0, quarzstone_acabado: qz,
            acabado_por_hora: tiempo ? (qz + rtm) / (tiempo / 60) : null,
        },
    } as unknown as DiaPlanta

    const clasificar = crearClasificador(historico)
    const paros: Paro[] = [...m.parosReales.map(p => ({ tipo: 'REAL', p })), ...m.reflejados.map(p => ({ tipo: 'REFLEJADO', p }))]
        .filter(({ p }) => p.causa.trim() && (aNum(p.minutos) ?? 0) > 0)
        .map(({ tipo, p }) => {
            const c = /^sin programaci[oó]n$/i.test(p.causa.trim()) ? SIN_PROGRAMACION : clasificar('RTM', p.causa)
            return {
                fecha, planta: 'RTM', proceso: c?.proceso ?? null, familia: c?.familia ?? null, modo_perdida: c?.modo_perdida ?? null, equipo: c?.equipo ?? null,
                descripcion: p.causa.trim().toUpperCase(), minutos: aNum(p.minutos) ?? 0, tipo, area_responsable: c?.area_responsable ?? null, responsable: c?.responsable ?? null,
            }
        })
    return guardarDia(dia, paros, params, 'informe_turno', email)
}
