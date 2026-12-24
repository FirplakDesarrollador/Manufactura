import type { CalidadDiaFv, ManualFv } from '@/lib/informe-turno/fv'
import { metaConversion, totalesProceso, aNumero } from '@/lib/informe-turno/fv'
import type { DiaPlanta, Paro } from './calculo'
import { crearClasificador } from './clasificarParo'
import { cargarParametros, catalogoParos, diaRegistrado, guardarDia, ultimoDia } from './datos'
import { esJornadaCortaMs } from '@/lib/informe-turno/dotacionMs'
import { TIEMPO_JORNADA_CORTA_FV } from '@/lib/informe-turno/dotacionFv'

// Informe de Turno FV → Productividad (prod_dia_planta y prod_paros), como antes se llenaban BD_FV y BD_PAROS del Excel.
// BD_FV: T. LABORADO (508 min), mano de obra teórica y OBJ TMP / OBJ FPPM se toman del día ya registrado o del último día de FV;
// mano de obra real = teórica − ausentes; OBJ PIEZAS = meta de conversión del informe;
// pintura y acabado en sencillas, hidros y multis (conversión 1 / 2 / 3). Los indicadores se calculan con calcularDia (fórmulas de BD_FV).
// Los paros no traen proceso ni familia en el informe: se clasifican con el histórico de FV (lib/productividad/clasificarParo).

const TIEMPO_LABORADO_FV = 508
const MO_TEORICA_FV = 20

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
    // Jornada corta (p. ej. 24/12/2026, hasta las 13:20): 400 min; los demás días, el tiempo del día registrado o del último
    const tiempo = esJornadaCortaMs(fecha) ? TIEMPO_JORNADA_CORTA_FV : reg.dia && Number(reg.dia.tiempo_min) > 0 && !esJornadaCortaMs(reg.dia.fecha) ? Number(reg.dia.tiempo_min) : Number(ult?.tiempo_min) > 0 && !esJornadaCortaMs(ult!.fecha) ? Number(ult!.tiempo_min) : TIEMPO_LABORADO_FV
    detalle.pintura_por_hora = pin.conversion / (tiempo / 60)
    detalle.acabado_por_hora = aca.conversion / (tiempo / 60)

    const dia = {
        fecha, planta: 'FV', tiempo_min: tiempo, mo_teorica: moTeorica, mo_real: moTeorica - ausentes,
        obj_piezas: metaConversion(m), obj_prod: params.objetivo_productividad, detalle,
    } as DiaPlanta

    const clasificar = crearClasificador(historico)
    const conCausa = (l: { minutos: string; causa: string }[]) => l.filter(p => p.causa.trim() && (aNumero(p.minutos) ?? 0) > 0)
    const paros: Paro[] = [
        ...conCausa(m.parosReales).map(p => ({ tipo: 'REAL', p })),
        ...conCausa(m.reflejados).map(p => ({ tipo: 'REFLEJADO', p })),
    ].map(({ tipo, p }) => {
        const c = clasificar('FV', p.causa)
        return {
            fecha, planta: 'FV', proceso: c?.proceso ?? null, familia: c?.familia ?? null, modo_perdida: c?.modo_perdida ?? null, equipo: c?.equipo ?? null,
            descripcion: p.causa.trim().toUpperCase(), minutos: aNumero(p.minutos) ?? 0, tipo, area_responsable: c?.area_responsable ?? null, responsable: c?.responsable ?? null,
        }
    })
    return guardarDia(dia, paros, params, 'informe_turno', email)
}
