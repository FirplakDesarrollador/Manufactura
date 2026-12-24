import { cargarEsquemaEnFecha, cargarPlantas, resumenEsquema, sinIdsInexistentes, sinRepetidos, type Esquema } from '@/lib/esquema-personal';
import { cargarParametros, ultimoDia } from '@/lib/productividad/datos';

// Personal del Esquema de Personal MS y meta de piezas del día (11/12/2026), igual que la hoja BD_MS del Excel
// "Nivel de productividad":  OBJ PIEZAS = REDONDEAR( OBJ PHH × Σ (personas del turno × minutos del turno ÷ 60) )
// - Personas del turno: las ubicadas en puestos que cuentan FTE, sin los nuevos ni quienes tienen novedad en su celda
//   (vacaciones, etc.). El personal del panel "Personal con novedades" que cuenta FTE se suma siempre al T1.
// - Minutos del turno (jornada sin el tiempo de alimentación), como TIEMPO_T1..T3 del Excel:
//   lunes a viernes T1 484, T2 484, T3 400; el sábado solo trabaja el T3 (L-S): T1 0, T2 0, T3 400.

// Jornada de la planta, igual que las columnas de BD_MS: TIEMPO_REAL_PRODUCCION = (fin − inicio) − alimentación − no producción
// (lunes a viernes 6:00 a 16:27 − 48 − 20 = 559 min; sábado 6:00 a 13:20 − 20 − 20 = 400 min)
export interface JornadaMs { inicio: string; fin: string; alimentacion: number; noProduccion: number; minutosTurno: number[] }
export const JORNADA_MS_SEMANA: JornadaMs = { inicio: '06:00', fin: '16:27', alimentacion: 48, noProduccion: 20, minutosTurno: [484, 484, 400] };
export const JORNADA_MS_SABADO: JornadaMs = { inicio: '06:00', fin: '13:20', alimentacion: 20, noProduccion: 20, minutosTurno: [0, 0, 400] };
// Días de jornada corta (entre semana): la planta trabaja de 6:00 a 13:20 con toda la gente, 400 min por turno
// (6:00 a 13:20 − 20 de alimentación − 20 de no producción). La alerta de kilos usa 3 entregas (8:00, 10:30 y 12:30).
export const JORNADA_MS_CORTA: JornadaMs = { inicio: '06:00', fin: '13:20', alimentacion: 20, noProduccion: 20, minutosTurno: [400, 400, 400] };
export const DIAS_JORNADA_CORTA_MS = ['2026-12-24'];
export const esJornadaCortaMs = (fecha: string) => DIAS_JORNADA_CORTA_MS.includes(fecha);
export const jornadaMs = (fecha: string): JornadaMs =>
    esJornadaCortaMs(fecha) ? JORNADA_MS_CORTA : new Date(`${fecha}T12:00:00`).getDay() === 6 ? JORNADA_MS_SABADO : JORNADA_MS_SEMANA;
const aMinutos = (h: string) => { const [x, y] = h.split(':').map(Number); return x * 60 + y; };
export const tiempoRealProduccionMs = (j: JornadaMs) => aMinutos(j.fin) - aMinutos(j.inicio) - j.alimentacion - j.noProduccion;

export const MINUTOS_TURNO_MS = JORNADA_MS_SEMANA.minutosTurno;
export const OBJ_PHH_MS = 1.09;
export const FACTOR_KG_MS = 10.5;   // KG OBJETIVO DIA = OBJ PIEZAS × 10,5 (parámetro factor_kg_ms de Productividad)

export interface TurnoDotacion {
    nombre: string;
    horario: string | null;
    fte: number;          // ubicados en puestos que cuentan FTE
    nuevos: number;       // se descuentan de la meta
    conNovedad: number;   // se descuentan de la meta (vacaciones u otra novedad en la celda)
    novedadesFte?: number; // solo T1: personas del panel "Personal con novedades" que cuentan FTE
    personas: number;     // fte − nuevos − con novedad (+ novedades FTE en T1): las que cuentan para la meta
    minutos: number;
}
export interface DotacionMs {
    turnos: TurnoDotacion[];
    totalEsquema: number; // "Real" del esquema (ubicados FTE + novedades que cuentan FTE)
    objPhh: number;
    meta: number;         // piezas
    factorKg?: number;
    metaKilos?: number;   // meta × factor de kilos por pieza (KG OBJETIVO DIA)
    tiempoReal?: number;  // TIEMPO_REAL_PRODUCCION_(min) del día
    personalSabado?: number; // sábado: personas que trabajan (T3 + quienes vienen en horas extras), escrito en el informe
    leido: string;        // cuándo se leyó el esquema
}

export const metaDotacion = (turnos: TurnoDotacion[], objPhh: number) =>
    Math.round(objPhh * turnos.reduce((s, t) => s + t.personas * (t.minutos / 60), 0));

// Sábado: solo trabaja el turno con minutos (T3), pero viene más gente en horas extras.
// El supervisor escribe cuántas personas trabajan y la meta se recalcula con ese número.
export const esSabadoDotacion = (d: DotacionMs) => d.turnos.some(t => t.minutos === 0);
export const personasSabado = (d: DotacionMs) => d.turnos.reduce((s, t) => s + (t.minutos > 0 ? t.personas : 0), 0);
export function conPersonalSabado(d: DotacionMs, personas: number): DotacionMs {
    const i = d.turnos.findIndex(t => t.minutos > 0);
    if (i < 0) return d;
    const turnos = d.turnos.map((t, j) => (j === i ? { ...t, personas } : t));
    const meta = metaDotacion(turnos, d.objPhh);
    const factor = d.factorKg ?? FACTOR_KG_MS;
    return { ...d, turnos, personalSabado: personas, meta, metaKilos: Math.round(meta * factor * 10) / 10 };
}

export async function cargarDotacionMs(fecha: string): Promise<DotacionMs> {
    const planta = (await cargarPlantas()).find(p => p.codigo.trim().toUpperCase() === 'MS');
    if (!planta) throw new Error('No se encontró la planta MS en el Esquema de Personal');
    const [esq, previo, params] = await Promise.all([cargarEsquemaEnFecha(planta.id, fecha).then(sinIdsInexistentes), ultimoDia('MS', fecha).catch(() => null), cargarParametros().catch(() => null)]);
    const objPhh = previo?.obj_phh != null && Number(previo.obj_phh) > 0 ? Number(previo.obj_phh) : OBJ_PHH_MS;
    const factorKg = Number(params?.factor_kg_ms) > 0 ? Number(params!.factor_kg_ms) : FACTOR_KG_MS;
    const jornada = jornadaMs(fecha);
    const { turnos, meta } = dotacionDeEsquema(esq, jornada, objPhh);
    return { turnos, totalEsquema: resumenEsquema(planta, esq).real, objPhh, meta, factorKg, metaKilos: Math.round(meta * factorKg * 10) / 10, tiempoReal: tiempoRealProduccionMs(jornada), leido: new Date().toISOString() };
}

// Personas por turno y meta de piezas a partir de un esquema (lo usa también el Esquema de Personal para mostrar la meta en vivo)
export function dotacionDeEsquema(original: Esquema, jornada: JornadaMs, objPhh: number): { turnos: TurnoDotacion[]; meta: number } {
    const esq = sinRepetidos(original);
    const fte = new Set(esq.puestos.filter(p => p.cuenta_fte).map(p => p.id));
    const turnos: TurnoDotacion[] = esq.turnos.map((t, i) => {
        const ubicados = esq.asignaciones.filter(a => a.turno_id === t.id && a.estado === 'ocupado' && a.empleado_id != null && fte.has(a.puesto_id));
        const nuevos = ubicados.filter(a => a.nuevo).length;
        const conNovedad = ubicados.filter(a => !a.nuevo && ((a.novedad || '').trim() !== '' || a.marca === 'novedad')).length;
        return {
            nombre: t.nombre, horario: t.horario, fte: ubicados.length, nuevos, conNovedad,
            personas: ubicados.length - nuevos - conNovedad,
            minutos: jornada.minutosTurno[i] ?? jornada.minutosTurno[jornada.minutosTurno.length - 1]
        };
    });
    // Personal con novedades que cuenta FTE: siempre en el T1
    const novFte = esq.novedades.filter(n => n.cuenta_fte).length;
    if (turnos[0] && novFte) { turnos[0].novedadesFte = novFte; turnos[0].personas += novFte; }
    return { turnos, meta: metaDotacion(turnos, objPhh) };
}
