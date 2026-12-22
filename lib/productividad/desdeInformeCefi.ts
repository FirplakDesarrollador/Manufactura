import type { SupabaseClient } from '@supabase/supabase-js'
import { META_CEFI_INICIAL, MO_TEORICA_CEFI, TIEMPO_LABORADO_CEFI, aNum, acabadoCefi, manualesCefiDeFecha, type ManualCefi } from '@/lib/informe-turno/cefi'
import type { DiaPlanta, Paro } from './calculo'
import { crearClasificador, type Clasificacion } from './clasificarParo'
import { cargarParametros, catalogoParos, diaRegistrado, guardarDia, ultimoDia } from './datos'

// Informe de Turno CEFI → Productividad de CEFI (prod_dia_planta y prod_paros).
// CEFI trabaja 3 turnos: el día en Productividad = suma de los turnos cargados (empaque, metas, tiempos y paros).

/** Meta, tiempo y personas que se proponen para un turno nuevo: el último día registrado o los valores iniciales. */
export async function valoresBaseCefi(fecha: string) {
    const [reg, ult] = await Promise.all([diaRegistrado('CEFI', fecha), ultimoDia('CEFI', fecha)])
    const b = reg.dia || ult
    const n = (v: number | null | undefined, defecto: number) => String(Number(v) > 0 ? Number(v) : defecto)
    return { meta: n(b?.obj_piezas, META_CEFI_INICIAL), tiempo: n(b?.tiempo_min, TIEMPO_LABORADO_CEFI), moTeorica: n(b?.mo_teorica, MO_TEORICA_CEFI) }
}

// Así se clasifica en BD_PAROS cuando se elige "Sin programación"
const SIN_PROGRAMACION: Clasificacion = { proceso: 'EMPAQUE', familia: 'INDUCIDO', modo_perdida: 'BAJA PROGRAMACION', equipo: 'NO APLICA', area_responsable: 'COMERCIAL', responsable: 'L. ESCOBAR' }

/**
 * Consolida TODOS los turnos activos del día en el registro diario de Productividad.
 * Se llama después de guardar un turno; lee los turnos guardados y suma empaque, metas, tiempos, personas y paros.
 */
export async function registrarProductividadDesdeInformeCefi(client: SupabaseClient, fecha: string, email: string | null) {
    const [params, reg, ult, historico, turnos] = await Promise.all([
        cargarParametros(), diaRegistrado('CEFI', fecha), ultimoDia('CEFI', fecha),
        catalogoParos('CEFI').catch(() => [] as Paro[]), manualesCefiDeFecha(client, fecha),
    ])
    const base = (reg.dia || ult)?.detalle as Record<string, unknown> | undefined

    // Suma de los turnos del día
    let meta = 0, tiempo = 0, mo = 0, moReal = 0, corte = 0, enchape = 0, empaque = 0, ausentesDia = 0
    for (const { manual: m } of turnos) {
        const mMeta = aNum(m.meta) ?? 0, mTiempo = aNum(m.tiempo) ?? 0, mMo = aNum(m.moTeorica) ?? 0
        const ausentes = m.ausentismos.filter(x => x.nombre.trim()).length
        meta += mMeta; tiempo += mTiempo; mo += mMo; moReal += Math.max(0, mMo - ausentes); ausentesDia += ausentes
        corte += aNum(m.corte) ?? 0; enchape += aNum(m.enchape) ?? 0; empaque += acabadoCefi(m) ?? 0
    }
    if (!turnos.length) { meta = META_CEFI_INICIAL; tiempo = TIEMPO_LABORADO_CEFI; mo = MO_TEORICA_CEFI; moReal = MO_TEORICA_CEFI }
    const horas = tiempo ? tiempo / 60 : null

    const dia = {
        fecha, planta: 'CEFI', tiempo_min: tiempo, mo_teorica: mo, mo_real: moReal, obj_piezas: meta,
        obj_prod: params.objetivo_productividad,
        detalle: {
            tcp_min: meta ? tiempo / meta : (base?.tcp_min ?? null), obj_tmp: base?.obj_tmp ?? null, obj_fppm: base?.obj_fppm ?? null, ausentismo: ausentesDia,
            // calcularDia reconstruye real_piezas de CEFI = empaque_piezas_fpk + empaque_piezas_turno_1; el total del día va en turno_1
            empaque_piezas_fpk: 0, empaque_piezas_turno_1: empaque,
            corte_total_piezas_dia: corte, enchape_total_piezas_dia: enchape, empaque_total_piezas_dia: empaque,
            corte_piezas_hora: horas ? corte / horas : null, enchape_piezas_hora: horas ? enchape / horas : null, empaque_piezas_hora: horas ? empaque / horas : null,
            turnos_cargados: turnos.map(t => t.turno).sort().join(', '),
        },
    } as unknown as DiaPlanta

    // Todos los paros de todos los turnos del día
    const clasificar = crearClasificador(historico)
    const paros: Paro[] = turnos.flatMap(({ manual: m }) =>
        [...m.parosReales.map(p => ({ tipo: 'REAL', p })), ...m.reflejados.map(p => ({ tipo: 'REFLEJADO', p }))]
            .filter(({ p }) => p.causa.trim() && (aNum(p.minutos) ?? 0) > 0)
            .map(({ tipo, p }) => {
                const c = /^sin programaci[oó]n$/i.test(p.causa.trim()) ? SIN_PROGRAMACION : clasificar('CEFI', p.causa)
                return {
                    fecha, planta: 'CEFI', proceso: c?.proceso ?? null, familia: c?.familia ?? null, modo_perdida: c?.modo_perdida ?? null, equipo: c?.equipo ?? null,
                    descripcion: p.causa.trim().toUpperCase(), minutos: aNum(p.minutos) ?? 0, tipo, area_responsable: c?.area_responsable ?? null, responsable: c?.responsable ?? null,
                }
            })
    )
    return guardarDia(dia, paros, params, 'informe_turno', email)
}
