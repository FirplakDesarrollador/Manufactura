import { cargarEmpleadosPorId, cargarEsquemaEnFecha, cargarPlantas, resumenEsquema, type Esquema } from '@/lib/esquema-personal';

// Meta de piezas (conversión) del día de FV = personas del Esquema de Personal × 1,4.
// Personas: el "Real" del esquema (puestos que cuentan FTE, sin supervisor, más las novedades que cuentan FTE).
export const PZ_PERSONA_FV = 1.4;
export const metaPiezasFv = (personas: number) => Math.round(personas * PZ_PERSONA_FV);

export interface DotacionFv {
    personas: number;
    pzPersona: number;
    meta: number;     // piezas de conversión
    leido: string;    // cuándo se leyó el esquema
}

// Igual que la pantalla del esquema: los ids que no existen en Talento Humano no cuentan
async function sinIdsInexistentes(esq: Esquema): Promise<Esquema> {
    const ids = [...new Set([
        ...esq.asignaciones.filter(a => a.estado === 'ocupado' && a.empleado_id != null).map(a => Number(a.empleado_id)),
        ...esq.novedades.map(n => Number(n.empleado_id))
    ])];
    const enTh = await cargarEmpleadosPorId(ids).then(l => new Set(l.map(e => e.id))).catch(() => null);
    if (!enTh) return esq; // Talento Humano no respondió: se cuentan todos
    return {
        ...esq,
        asignaciones: esq.asignaciones.filter(a => a.estado !== 'ocupado' || a.empleado_id == null || enTh.has(Number(a.empleado_id))),
        novedades: esq.novedades.filter(n => enTh.has(Number(n.empleado_id)))
    };
}

export async function cargarDotacionFv(fecha: string): Promise<DotacionFv> {
    const planta = (await cargarPlantas()).find(p => p.codigo.trim().toUpperCase() === 'FV');
    if (!planta) throw new Error('No se encontró la planta FV en el Esquema de Personal');
    const personas = resumenEsquema(planta, await sinIdsInexistentes(await cargarEsquemaEnFecha(planta.id, fecha))).real;
    if (!personas) throw new Error('El Esquema de Personal de FV no tiene personas en esa fecha');
    return { personas, pzPersona: PZ_PERSONA_FV, meta: metaPiezasFv(personas), leido: new Date().toISOString() };
}
