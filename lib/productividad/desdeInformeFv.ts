import type { CalidadDiaFv, ManualFv } from '@/lib/informe-turno/fv'
import { metaConversion, totalesProceso, aNumero } from '@/lib/informe-turno/fv'
import type { DiaPlanta, Paro } from './calculo'
import { cargarParametros, catalogoParos, diaRegistrado, guardarDia, ultimoDia } from './datos'

// Informe de Turno FV → Productividad (prod_dia_planta y prod_paros), como antes se llenaban BD_FV y BD_PAROS del Excel.
// BD_FV: T. LABORADO (508 min), mano de obra teórica y OBJ TMP / OBJ FPPM se toman del día ya registrado o del último día de FV;
// mano de obra real = teórica − ausentes; OBJ PIEZAS = meta de conversión del informe;
// pintura y acabado en sencillas, hidros y multis (conversión 1 / 2 / 3). Los indicadores se calculan con calcularDia (fórmulas de BD_FV).
// Los paros no traen proceso ni familia en el informe: se clasifican con el histórico de FV (misma descripción, la clasificación más usada).

const TIEMPO_LABORADO_FV = 508
const MO_TEORICA_FV = 20

type Clasificacion = Pick<Paro, 'proceso' | 'familia' | 'modo_perdida' | 'equipo' | 'area_responsable' | 'responsable'>

/** Clasificación más usada en el histórico para cada descripción de paro. */
function clasificador(historico: Paro[]) {
    const conteo = new Map<string, Map<string, { n: number; c: Clasificacion }>>()
    for (const p of historico) {
        const d = (p.descripcion || '').trim().toUpperCase()
        if (!d || !p.familia) continue
        const c: Clasificacion = { proceso: p.proceso, familia: p.familia, modo_perdida: p.modo_perdida, equipo: p.equipo, area_responsable: p.area_responsable, responsable: p.responsable }
        const k = JSON.stringify(c)
        if (!conteo.has(d)) conteo.set(d, new Map())
        const m = conteo.get(d)!
        m.set(k, { n: (m.get(k)?.n || 0) + 1, c })
    }
    return (descripcion: string): Clasificacion | null => {
        const m = conteo.get(descripcion.trim().toUpperCase())
        if (!m) return null
        return [...m.values()].sort((a, b) => b.n - a.n)[0].c
    }
}

export async function registrarProductividadDesdeInformeFv(fecha: string, m: ManualFv, calidad: CalidadDiaFv | null, email: string | null) {
    const [params, reg, ult, historico] = await Promise.all([cargarParametros(), diaRegistrado('FV', fecha), ultimoDia('FV', fecha), catalogoParos('FV').catch(() => [] as Paro[])])
    const base = reg.dia || ult
    const detBase = (base?.detalle || {}) as Record<string, unknown>
    const ausentes = m.ausentismos.filter(x => x.nombre.trim()).length
    const moTeorica = Number(base?.mo_teorica) > 0 ? Number(base!.mo_teorica) : MO_TEORICA_FV
    const pin = totalesProceso(m.pintura), aca = totalesProceso(m.acabado)
    const n = (s: string) => aNumero(s) ?? 0

    const detalle: Record<string, unknown> = {
        obj_tmp: detBase.obj_tmp ?? 20,
        obj_fppm: detBase.obj_fppm ?? 2,
        ausentismo: ausentes,
        real_pintura_sencillas: n(m.pintura.sencillas), real_pintura_hidros: n(m.pintura.hidros), real_pintura_multis: n(m.pintura.multis),
        real_pintura_conversion: pin.conversion,
        real_acabado_sencillas: n(m.acabado.sencillas), real_acabado_hidros: n(m.acabado.hidros), real_acabado_multis: n(m.acabado.multis),
        calidad: calidad?.calidad == null ? null : calidad.calidad / 100,
        nivel_servicio: aNumero(m.nivelServicio) == null ? null : aNumero(m.nivelServicio)! / 100,
        nivel_servicio_herrajes: aNumero(m.nivelServicioHerrajes) == null ? null : aNumero(m.nivelServicioHerrajes)! / 100,
    }
    const tiempo = Number(base?.tiempo_min) > 0 ? Number(base!.tiempo_min) : TIEMPO_LABORADO_FV
    detalle.pintura_por_hora = pin.conversion / (tiempo / 60)
    detalle.acabado_por_hora = aca.conversion / (tiempo / 60)

    const dia = {
        fecha, planta: 'FV', tiempo_min: tiempo, mo_teorica: moTeorica, mo_real: moTeorica - ausentes,
        obj_piezas: metaConversion(m), obj_prod: params.objetivo_productividad, detalle,
    } as DiaPlanta

    const clasificar = clasificador(historico)
    const conCausa = (l: { minutos: string; causa: string }[]) => l.filter(p => p.causa.trim() && (aNumero(p.minutos) ?? 0) > 0)
    const paros: Paro[] = [
        ...conCausa(m.parosReales).map(p => ({ tipo: 'REAL', p })),
        ...conCausa(m.reflejados).map(p => ({ tipo: 'REFLEJADO', p })),
    ].map(({ tipo, p }) => {
        const c = clasificar(p.causa)
        return {
            fecha, planta: 'FV', proceso: c?.proceso ?? null, familia: c?.familia ?? null, modo_perdida: c?.modo_perdida ?? null, equipo: c?.equipo ?? null,
            descripcion: p.causa.trim().toUpperCase(), minutos: aNumero(p.minutos) ?? 0, tipo, area_responsable: c?.area_responsable ?? null, responsable: c?.responsable ?? null,
        }
    })
    return guardarDia(dia, paros, params, 'informe_turno', email)
}
