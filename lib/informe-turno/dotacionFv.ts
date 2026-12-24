import { cargarEsquemaEnFecha, cargarPlantas, resumenEsquema, sinIdsInexistentes } from '@/lib/esquema-personal';
import { esJornadaCortaMs } from './dotacionMs';
import { TIEMPO_LABORADO_FV } from './fv';

// Meta de piezas (conversión) del día de FV = personas del Esquema de Personal × 1,4.
// Personas: el "Real" del esquema (puestos que cuentan FTE, sin supervisor, más las novedades que cuentan FTE).
export const PZ_PERSONA_FV = 1.4;
// Tiempo laborado de un día normal (T. LABORADO de BD_FV). En los días de jornada corta de la planta
// (los mismos de MS, p. ej. 24/12/2026: 6:00 a 13:20) se trabajan 400 min y la meta baja en la misma proporción.
export const TIEMPO_JORNADA_CORTA_FV = 400;
export const minutosLaboradosFv = (fecha: string) => (esJornadaCortaMs(fecha) ? TIEMPO_JORNADA_CORTA_FV : TIEMPO_LABORADO_FV);
export const metaPiezasFv = (personas: number, minutos = TIEMPO_LABORADO_FV) => Math.round(personas * PZ_PERSONA_FV * minutos / TIEMPO_LABORADO_FV);

export interface DotacionFv {
    personas: number;
    pzPersona: number;
    meta: number;     // piezas de conversión
    minutos?: number; // tiempo laborado del día (400 en jornada corta)
    leido: string;    // cuándo se leyó el esquema
}

export async function cargarDotacionFv(fecha: string): Promise<DotacionFv> {
    const planta = (await cargarPlantas()).find(p => p.codigo.trim().toUpperCase() === 'FV');
    if (!planta) throw new Error('No se encontró la planta FV en el Esquema de Personal');
    const personas = resumenEsquema(planta, await sinIdsInexistentes(await cargarEsquemaEnFecha(planta.id, fecha))).real;
    if (!personas) throw new Error('El Esquema de Personal de FV no tiene personas en esa fecha');
    const minutos = minutosLaboradosFv(fecha);
    return { personas, pzPersona: PZ_PERSONA_FV, meta: metaPiezasFv(personas, minutos), minutos, leido: new Date().toISOString() };
}
