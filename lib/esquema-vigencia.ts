import { supabase } from '@/lib/supabase';

// Desde qué día rigen los cambios del Esquema de Personal (16/12/2026). Cada celda guarda cuándo empieza (created_at) y,
// al quitarse, cuándo termina (updated_at); cargarEsquemaEnFecha arma con eso el esquema de cada día. Para que un cambio
// rija desde mañana u otra fecha basta con guardarlo con las 00:00 de ese día: la meta de hoy no cambia.
export type Vigencia = 'hoy' | 'manana' | string;   // o una fecha AAAA-MM-DD

const enColombia = (ms: number) => new Date(ms - 5 * 3_600_000).toISOString().slice(0, 10);
export const hoyEsquema = () => enColombia(Date.now());
export const mananaEsquema = () => enColombia(Date.now() + 86_400_000);
export const fechaVigencia = (v: Vigencia) => (v === 'hoy' ? hoyEsquema() : v === 'manana' ? mananaEsquema() : v);

// Los lunes rota el personal de MS (30/12/2026): ese día los cambios del esquema rigen desde hoy y la meta
// del informe de turno se actualiza con ellos. Los demás días y plantas, por defecto desde mañana.
export const esLunes = (fecha: string) => new Date(`${fecha}T12:00:00`).getDay() === 1;
export const rotaHoy = (codigoPlanta: string) => codigoPlanta.trim().toUpperCase() === 'MS' && esLunes(hoyEsquema());
export const vigenciaPorDefecto = (codigoPlanta: string): Vigencia => (rotaHoy(codigoPlanta) ? 'hoy' : 'manana');

let vigente: Vigencia = 'hoy';
export const fijarVigencia = (v: Vigencia) => { vigente = v; };

/** Momento con el que se guarda el cambio: ahora, o las 00:00 (Colombia) del día elegido si es futuro */
export function momentoCambio(): string {
    const f = fechaVigencia(vigente);
    return /^\d{4}-\d{2}-\d{2}$/.test(f) && f > hoyEsquema() ? new Date(`${f}T00:00:00-05:00`).toISOString() : new Date().toISOString();
}
export const esCambioFuturo = () => momentoCambio() > new Date(Date.now() + 1000).toISOString();

// Lo que iba a terminar después de este cambio (en las mismas celdas o de las mismas personas) termina con él.
// Ej.: se quitó a alguien desde mañana y luego se ubica a otra persona desde hoy: hoy no pueden quedar los dos.
export async function cerrarPendientes(plantaId: number, momento: string, celdas: { puesto_id: number; turno_id: number }[], empleados: (number | null | undefined)[]) {
    const ids = [...new Set(empleados.filter((x): x is number => x != null))];
    const revisar = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
    const { data, error } = await supabase.from('esquema_asignaciones')
        .select('id, puesto_id, turno_id, empleado_id, puesto:esquema_puestos!inner(planta_id)')
        .eq('activo', false).gt('updated_at', momento).eq('puesto.planta_id', plantaId);
    revisar(error);
    const tocan = (data || []).filter(a => ids.includes(Number(a.empleado_id)) || celdas.some(c => c.puesto_id === a.puesto_id && c.turno_id === a.turno_id)).map(a => a.id);
    if (tocan.length) revisar((await supabase.from('esquema_asignaciones').update({ updated_at: momento }).in('id', tocan)).error);
    if (ids.length) {
        revisar((await supabase.from('esquema_novedades').update({ updated_at: momento })
            .eq('planta_id', plantaId).eq('activo', false).gt('updated_at', momento).in('empleado_id', ids)).error);
    }
}
