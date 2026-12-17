import { cerrarPendientes, esCambioFuturo, momentoCambio } from '@/lib/esquema-vigencia';
import { supabase } from '@/lib/supabase';
import { supabaseTH } from '@/lib/mtto-autonomo/supabaseTH';

// Esquema de personal de las plantas: la estructura (secciones, turnos, puestos) y quién ocupa cada puesto.
// No hay tabla de personal: las personas se leen siempre de Talento Humano y aquí solo se guarda
// su id de TH y su ubicación. Nombre, cargo y estado (activo/retirado) vienen de TH.
// Nada se borra: quitar = activo false.

export interface PlantaEsquema {
    id: number;
    codigo: string;
    nombre: string;
    planta_th: string | null;
    objetivo_fte: number | null;
    objetivo_piezas: number | null;
    nota: string | null;
    orden: number;
}
export interface Seccion { id: number; planta_id: number; nombre: string; orden: number }
export interface Turno { id: number; planta_id: number; nombre: string; horario: string | null; orden: number }
export interface Puesto { id: number; planta_id: number; seccion_id: number | null; nombre: string; critico: boolean; cuenta_fte: boolean; orden: number }
export type EstadoCelda = 'ocupado' | 'vacante' | 'vacante_no_activa';
export interface Asignacion {
    id: number;
    puesto_id: number;
    turno_id: number;
    empleado_id: number | null;   // id en Talento Humano (null solo en vacantes)
    estado: EstadoCelda;
    nuevo: boolean;
    novedad: string | null;
    marca?: MarcaCelda | null;    // color para resaltar a la persona
}
// Colores para resaltar personal: amarillo = en entrenamiento, rojo = con novedad, verde = temporal o se moverá
export type MarcaCelda = 'entrenamiento' | 'novedad' | 'temporal';
export const MARCAS: { id: MarcaCelda; nombre: string; color: string; borde: string }[] = [
    { id: 'entrenamiento', nombre: 'En entrenamiento', color: '#FBF0B5', borde: '#deb841' },
    { id: 'novedad', nombre: 'Con novedad', color: '#F6CACA', borde: '#d14747' },
    { id: 'temporal', nombre: 'Temporal / se moverá', color: '#CFEAD5', borde: '#59a96a' }
];
export interface Novedad { id: number; planta_id: number; empleado_id: number; observacion: string | null; cuenta_fte: boolean }
export interface Movimiento { id: number; accion: string; detalle: string | null; usuario_email: string | null; created_at: string }
export interface Empleado { id: number; nombre: string; cargo: string | null; planta: string | null; activo: boolean }

export interface Esquema {
    secciones: Seccion[];
    turnos: Turno[];
    puestos: Puesto[];
    asignaciones: Asignacion[];
    novedades: Novedad[];
    historial: Movimiento[];
}

const FALTA_SQL = 'Falta ejecutar esquema_personal.sql en Supabase';
const errorDe = (e: { message?: string; code?: string } | null) => {
    if (!e) return null;
    if (e.code === '42P01' || /does not exist|schema cache/i.test(e.message || '')) return new Error(FALTA_SQL);
    return new Error(e.message || 'Error en la base de datos');
};

export const limpiarNombre = (s: string | null | undefined) => (s || '').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------
// Permisos: editan jefes, coordinadores y director (cargo en Talento Humano),
// admin/desarrollador o quien tenga usuarios.permisos.esquema_personal.editar
// ---------------------------------------------------------------------------

const CARGO_EDITOR = /\b(jefe|coordinador|coordinadora|director|directora)\b/i;
const AREAS_EDITORAS = /manufactura|calidad|mantenimiento|marmol|fibra|muebles|cefi|moldes|quarzstone|produccion/i;

export async function puedeEditarEsquema(email: string | null | undefined): Promise<boolean> {
    if (!email) return false;
    const correo = email.trim().toLowerCase();
    try {
        const { data: u } = await supabase.from('usuarios').select('rol, permisos').ilike('correo', correo).maybeSingle();
        const permiso = (u?.permisos as Record<string, unknown> | null)?.esquema_personal as { editar?: boolean } | boolean | undefined;
        if (u?.rol === 'admin' || u?.rol === 'desarrollador' || permiso === true || (typeof permiso === 'object' && permiso?.editar)) return true;
    } catch { /* sigue con Talento Humano */ }
    try {
        const { data } = await supabaseTH.from('empleados').select('cargo, planta').eq('activo', true).ilike('correo_electronico', correo).limit(1);
        const e = data?.[0];
        return !!e && CARGO_EDITOR.test(e.cargo || '') && AREAS_EDITORAS.test(`${e.planta || ''} ${e.cargo || ''}`);
    } catch {
        return false;
    }
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export async function cargarPlantas(): Promise<PlantaEsquema[]> {
    const { data, error } = await supabase
        .from('esquema_plantas')
        .select('id, codigo, nombre, planta_th, objetivo_fte, objetivo_piezas, nota, orden')
        .eq('activo', true)
        .order('orden')
        .order('nombre');
    if (error) throw errorDe(error);
    return data || [];
}

export async function cargarEsquema(plantaId: number): Promise<Esquema> {
    const [sec, tur, pue, nov, his] = await Promise.all([
        supabase.from('esquema_secciones').select('id, planta_id, nombre, orden').eq('planta_id', plantaId).eq('activo', true).order('orden'),
        supabase.from('esquema_turnos').select('id, planta_id, nombre, horario, orden').eq('planta_id', plantaId).eq('activo', true).order('orden'),
        supabase.from('esquema_puestos').select('id, planta_id, seccion_id, nombre, critico, cuenta_fte, orden').eq('planta_id', plantaId).eq('activo', true).order('orden'),
        supabase.from('esquema_novedades').select('id, planta_id, empleado_id, observacion, cuenta_fte').eq('planta_id', plantaId).eq('activo', true).order('created_at'),
        supabase.from('esquema_historial').select('id, accion, detalle, usuario_email, created_at').eq('planta_id', plantaId).order('created_at', { ascending: false }).limit(30)
    ]);
    for (const r of [sec, tur, pue, nov, his]) if (r.error) throw errorDe(r.error);
    const puestos = pue.data || [];
    let asignaciones: Asignacion[] = [];
    if (puestos.length) {
        // Con la columna "marca" (color); si aún no existe en la base, se lee sin ella
        const leer = (columnas: string) => supabase.from('esquema_asignaciones').select(columnas).in('puesto_id', puestos.map(p => p.id)).eq('activo', true);
        let r = await leer('id, puesto_id, turno_id, empleado_id, estado, nuevo, novedad, marca');
        if (r.error && /marca/.test(r.error.message)) r = await leer('id, puesto_id, turno_id, empleado_id, estado, nuevo, novedad');
        if (r.error) throw errorDe(r.error);
        asignaciones = (r.data || []) as unknown as Asignacion[];
    }
    return { secciones: sec.data || [], turnos: tur.data || [], puestos, asignaciones, novedades: nov.data || [], historial: his.data || [] };
}

// Esquema como estaba al cierre de una fecha (hora Colombia). Como nada se borra, se reconstruye con
// created_at (cuándo se creó) y, para lo que hoy está inactivo, updated_at (cuándo se quitó).
// También sirve para hoy y fechas futuras: un cambio guardado “desde mañana” no cuenta hoy.
export async function cargarEsquemaEnFecha(plantaId: number, fecha: string): Promise<Esquema> {
    const corte = new Date(`${fecha}T23:59:59-05:00`).toISOString();
    // Solo lo que pudo estar vigente: lo activo y lo que terminó después del corte
    const posible = `activo.eq.true,updated_at.gt.${corte}`;
    // Vigente al corte: creado antes y (sigue activo o se quitó después)
    const vigente = <T extends { activo: boolean; created_at: string; updated_at: string }>(l: T[]) =>
        l.filter(x => x.created_at <= corte && (x.activo || x.updated_at > corte));
    const base = 'activo, created_at, updated_at';
    const [sec, tur, pue, nov] = await Promise.all([
        supabase.from('esquema_secciones').select(`id, planta_id, nombre, orden, ${base}`).eq('planta_id', plantaId).lte('created_at', corte).or(posible).order('orden'),
        supabase.from('esquema_turnos').select(`id, planta_id, nombre, horario, orden, ${base}`).eq('planta_id', plantaId).lte('created_at', corte).or(posible).order('orden'),
        supabase.from('esquema_puestos').select(`id, planta_id, seccion_id, nombre, critico, cuenta_fte, orden, ${base}`).eq('planta_id', plantaId).lte('created_at', corte).or(posible).order('orden'),
        supabase.from('esquema_novedades').select(`id, planta_id, empleado_id, observacion, cuenta_fte, ${base}`).eq('planta_id', plantaId).lte('created_at', corte).or(posible).order('created_at')
    ]);
    for (const r of [sec, tur, pue, nov]) if (r.error) throw errorDe(r.error);
    const puestos = vigente(pue.data || []);
    let asignaciones: Asignacion[] = [];
    if (puestos.length) {
        const leer = (columnas: string) => supabase.from('esquema_asignaciones').select(columnas).in('puesto_id', puestos.map(p => p.id)).lte('created_at', corte).or(posible);
        let r = await leer(`id, puesto_id, turno_id, empleado_id, estado, nuevo, novedad, marca, ${base}`);
        if (r.error && /marca/.test(r.error.message)) r = await leer(`id, puesto_id, turno_id, empleado_id, estado, nuevo, novedad, ${base}`);
        if (r.error) throw errorDe(r.error);
        asignaciones = vigente((r.data || []) as unknown as (Asignacion & { activo: boolean; created_at: string; updated_at: string })[]);
    }
    return { secciones: vigente(sec.data || []), turnos: vigente(tur.data || []), puestos, asignaciones, novedades: vigente(nov.data || []), historial: [] };
}

// Personal activo de Talento Humano (todas las plantas: hay personas que apoyan otras plantas)
export async function cargarEmpleadosActivos(): Promise<Empleado[]> {
    const { data, error } = await supabaseTH
        .from('empleados')
        .select('id, nombreCompleto, cargo, planta')
        .eq('activo', true)
        .order('nombreCompleto')
        .limit(5000);
    if (error) throw new Error(`Talento Humano: ${error.message}`);
    return (data || []).map(e => ({ id: Number(e.id), nombre: limpiarNombre(e.nombreCompleto), cargo: e.cargo, planta: e.planta, activo: true }));
}

// Personas del esquema que ya no están activas en TH: se leen por id para mostrar su nombre
export async function cargarEmpleadosPorId(ids: number[]): Promise<Empleado[]> {
    if (!ids.length) return [];
    const { data, error } = await supabaseTH.from('empleados').select('id, nombreCompleto, cargo, planta, activo').in('id', ids);
    if (error) throw new Error(`Talento Humano: ${error.message}`);
    return (data || []).map(e => ({ id: Number(e.id), nombre: limpiarNombre(e.nombreCompleto), cargo: e.cargo, planta: e.planta, activo: !!e.activo }));
}

// ---------------------------------------------------------------------------
// Conteos del resumen (mismo criterio del Excel: puestos que cuentan + novedades que cuentan)
// ---------------------------------------------------------------------------

// Igual que la pantalla del esquema: los ids que no existen en Talento Humano no cuentan
export async function sinIdsInexistentes(esq: Esquema): Promise<Esquema> {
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

// Cada persona cuenta una sola vez: si está en dos celdas, o en una celda y también en novedades, vale la celda que suma al personal
export function sinRepetidos(e: Esquema): Esquema {
    const suma = new Set(e.puestos.filter(x => x.cuenta_fte).map(x => x.id));
    const vistos = new Set<number>();
    const nueva = (id: number) => !vistos.has(id) && !!vistos.add(id);
    const quedan = new Set([...e.asignaciones]
        .sort((a, b) => Number(suma.has(b.puesto_id)) - Number(suma.has(a.puesto_id)))
        .filter(a => a.estado !== 'ocupado' || a.empleado_id == null || (suma.has(a.puesto_id) ? nueva(Number(a.empleado_id)) : true)));
    return { ...e, asignaciones: e.asignaciones.filter(a => quedan.has(a)), novedades: e.novedades.filter(n => !n.cuenta_fte || nueva(Number(n.empleado_id))) };
}

export function resumenEsquema(p: PlantaEsquema, original: Esquema) {
    const e = sinRepetidos(original);
    const cuenta = new Set(e.puestos.filter(x => x.cuenta_fte).map(x => x.id));
    const ocupadas = e.asignaciones.filter(a => a.estado === 'ocupado' && a.empleado_id != null);
    const enEsquema = ocupadas.filter(a => cuenta.has(a.puesto_id)).length;
    const conNovedad = e.novedades.filter(n => n.cuenta_fte).length;
    const real = enEsquema + conNovedad;
    return {
        objetivo: p.objetivo_fte,
        real,
        enEsquema,
        conNovedad,
        diferencia: p.objetivo_fte == null ? null : real - Number(p.objetivo_fte),
        vacantes: e.asignaciones.filter(a => a.estado === 'vacante').length,
        nuevos: ocupadas.filter(a => a.nuevo).length,
        novedadesEnPuesto: ocupadas.filter(a => limpiarNombre(a.novedad) !== '').length,
        criticosSinCubrir: e.puestos.filter(x => x.critico && !e.asignaciones.some(a => a.puesto_id === x.id && a.estado === 'ocupado')).length
    };
}

// ---------------------------------------------------------------------------
// Escritura (siempre deja rastro en el historial)
// ---------------------------------------------------------------------------

async function registrar(plantaId: number, accion: string, detalle: string, email?: string) {
    await supabase.from('esquema_historial').insert({ planta_id: plantaId, accion, detalle: esCambioFuturo() ? `${detalle} · desde ${ahora().slice(0, 10)}` : detalle, usuario_email: email || null });
}

// Momento del cambio: ahora, o el inicio del día elegido en “Los cambios rigen desde” (lib/esquema-vigencia)
const ahora = momentoCambio;

export interface ContenidoCelda {
    empleado: { id: number; nombre: string } | null;   // el nombre solo se usa para el historial
    estado: EstadoCelda;
    nuevo: boolean;
    novedad: string;
    marca?: MarcaCelda | null;
}

// Cambia el color con que se resalta a la persona en su celda
export async function guardarMarca(plantaId: number, a: Asignacion, marca: MarcaCelda | null, detalle: string, email?: string) {
    // El color "novedad" cambia la meta: si rige desde otro día, la celda se cierra ese día y sigue con el color nuevo
    if (esCambioFuturo() && (marca === 'novedad') !== (a.marca === 'novedad')) {
        const m = ahora();
        const r = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: m, usuario_email: email || null }).eq('id', a.id);
        if (r.error) throw errorDe(r.error);
        const n = await supabase.from('esquema_asignaciones').insert({ puesto_id: a.puesto_id, turno_id: a.turno_id, empleado_id: a.empleado_id, estado: a.estado, nuevo: a.nuevo, novedad: a.novedad, marca, created_at: m, usuario_email: email || null });
        if (n.error) throw errorDe(n.error);
        await registrar(plantaId, 'celda', detalle, email);
        return;
    }
    const { error } = await supabase.from('esquema_asignaciones').update({ marca, updated_at: new Date().toISOString(), usuario_email: email || null }).eq('id', a.id);
    if (error) {
        if (/marca/.test(error.message)) throw new Error('Falta ejecutar esquema_marca_color.sql en Supabase (colores del esquema).');
        throw errorDe(error);
    }
    await registrar(plantaId, 'celda', detalle, email);
}

// Reemplaza lo que haya en la celda (puesto × turno). contenido null = dejar la celda vacía
export async function guardarCelda(plantaId: number, puesto: Puesto, turno: Turno, actual: Asignacion | null, contenido: ContenidoCelda | null, email?: string, nombreActual?: string) {
    const m = ahora();
    if (actual) {
        const { error } = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: m, usuario_email: email || null }).eq('id', actual.id);
        if (error) throw errorDe(error);
    }
    if (contenido) {
        const { error } = await supabase.from('esquema_asignaciones').insert({ ...celdaInsert(contenido, puesto.id, turno.id), created_at: m, usuario_email: email || null });
        if (error) throw errorDe(error);
    }
    await cerrarPendientes(plantaId, m, [{ puesto_id: puesto.id, turno_id: turno.id }], [actual?.empleado_id, contenido?.empleado?.id]);
    const quien = contenido?.estado === 'ocupado' ? contenido.empleado?.nombre : contenido?.estado === 'vacante' ? 'Vacante' : contenido?.estado === 'vacante_no_activa' ? 'Vacante no activa' : 'vacío';
    const antes = actual ? (actual.estado === 'ocupado' ? nombreActual || 'persona' : 'vacante') : 'vacío';
    await registrar(plantaId, 'celda', `${puesto.nombre} · ${turno.nombre}: ${antes} → ${quien}`, email);
}

// Mueve (o intercambia) lo que hay en una celda hacia otra
export async function moverCelda(plantaId: number, origen: { a: Asignacion; puesto: Puesto; turno: Turno; nombre: string }, destino: { a: Asignacion | null; puesto: Puesto; turno: Turno; nombre: string }, email?: string) {
    const contenido = (a: Asignacion): ContenidoCelda => ({
        empleado: a.estado === 'ocupado' && a.empleado_id != null ? { id: a.empleado_id, nombre: '' } : null,
        estado: a.estado,
        nuevo: a.nuevo,
        novedad: a.novedad || '',
        marca: a.marca ?? null
    });
    const detalle = `${origen.nombre}: ${origen.puesto.nombre} · ${origen.turno.nombre} → ${destino.puesto.nombre} · ${destino.turno.nombre}${destino.a ? ` (intercambio con ${destino.nombre})` : ''}`;
    // Primero se liberan las dos celdas para no chocar con la regla de una asignación por celda
    const ids = [origen.a.id, destino.a?.id].filter((x): x is number => x != null);
    const m = ahora();
    const { error } = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: m, usuario_email: email || null }).in('id', ids);
    if (error) throw errorDe(error);
    const filas = [{ ...celdaInsert(contenido(origen.a), destino.puesto.id, destino.turno.id), created_at: m, usuario_email: email || null }];
    if (destino.a) filas.push({ ...celdaInsert(contenido(destino.a), origen.puesto.id, origen.turno.id), created_at: m, usuario_email: email || null });
    const r = await supabase.from('esquema_asignaciones').insert(filas);
    if (r.error) throw errorDe(r.error);
    await cerrarPendientes(plantaId, m, [{ puesto_id: origen.puesto.id, turno_id: origen.turno.id }, { puesto_id: destino.puesto.id, turno_id: destino.turno.id }], [origen.a.empleado_id, destino.a?.empleado_id]);
    await registrar(plantaId, 'mover', detalle, email);
}

function celdaInsert(c: ContenidoCelda, puestoId: number, turnoId: number) {
    return {
        puesto_id: puestoId,
        turno_id: turnoId,
        empleado_id: c.estado === 'ocupado' ? c.empleado?.id ?? null : null,
        estado: c.estado,
        nuevo: c.estado === 'ocupado' && c.nuevo,
        novedad: c.estado === 'ocupado' ? limpiarNombre(c.novedad) || null : null,
        // El color solo se envía si hay (así funciona aunque la columna aún no exista)
        ...(c.estado === 'ocupado' && c.marca ? { marca: c.marca } : {})
    };
}

// Novedades (personal fuera del esquema)
export async function guardarNovedad(plantaId: number, n: { id?: number; empleado_id: number; observacion: string; cuenta_fte: boolean }, nombre: string, email?: string) {
    const fila = { empleado_id: n.empleado_id, observacion: limpiarNombre(n.observacion) || null, cuenta_fte: n.cuenta_fte, usuario_email: email || null };
    const m = ahora();
    // Si cambia "cuenta en el personal" desde otro día, la novedad se cierra ese día y sigue con el valor nuevo
    let editar = !!n.id;
    if (n.id && esCambioFuturo()) {
        const { data } = await supabase.from('esquema_novedades').select('cuenta_fte').eq('id', n.id).maybeSingle();
        if (data && data.cuenta_fte !== n.cuenta_fte) {
            const r = await supabase.from('esquema_novedades').update({ activo: false, updated_at: m, usuario_email: email || null }).eq('id', n.id);
            if (r.error) throw errorDe(r.error);
            editar = false;
        }
    }
    const { error } = editar
        ? await supabase.from('esquema_novedades').update({ ...fila, updated_at: new Date().toISOString() }).eq('id', n.id!)
        : await supabase.from('esquema_novedades').insert({ ...fila, planta_id: plantaId, created_at: m });
    if (error) throw errorDe(error);
    if (!editar) await cerrarPendientes(plantaId, m, [], [n.empleado_id]);
    await registrar(plantaId, 'novedad', `${n.id ? 'Editó' : 'Agregó'} novedad: ${nombre}${fila.observacion ? ` (${fila.observacion})` : ''}`, email);
}

export async function quitarNovedad(plantaId: number, n: Novedad, nombre: string, email?: string) {
    const m = ahora();
    const { error } = await supabase.from('esquema_novedades').update({ activo: false, updated_at: m, usuario_email: email || null }).eq('id', n.id);
    if (error) throw errorDe(error);
    await cerrarPendientes(plantaId, m, [], [n.empleado_id]);
    await registrar(plantaId, 'novedad', `Quitó novedad: ${nombre}`, email);
}

// Estructura: plantas, secciones, turnos y puestos
type TablaEstructura = 'esquema_plantas' | 'esquema_secciones' | 'esquema_turnos' | 'esquema_puestos';
const NOMBRE_TABLA: Record<TablaEstructura, string> = { esquema_plantas: 'planta', esquema_secciones: 'sección', esquema_turnos: 'turno', esquema_puestos: 'puesto' };

export async function crearEstructura(plantaId: number | null, tabla: TablaEstructura, fila: Record<string, unknown>, email?: string): Promise<number> {
    const { data, error } = await supabase.from(tabla).insert(fila).select('id').single();
    if (error) throw errorDe(error);
    await registrar(plantaId ?? data.id, 'estructura', `Creó ${NOMBRE_TABLA[tabla]}: ${String(fila.nombre ?? '')}`, email);
    return data.id;
}

export async function editarEstructura(plantaId: number, tabla: TablaEstructura, id: number, cambios: Record<string, unknown>, email?: string, detalle?: string) {
    const { error } = await supabase.from(tabla).update({ ...cambios, updated_at: ahora() }).eq('id', id);
    if (error) throw errorDe(error);
    if (detalle) await registrar(plantaId, 'estructura', detalle, email);
}

// Cambia el orden de dos elementos vecinos
export async function intercambiarOrden(tabla: TablaEstructura, a: { id: number; orden: number }, b: { id: number; orden: number }) {
    const ordenA = a.orden === b.orden ? b.orden + 1 : b.orden;
    const r1 = await supabase.from(tabla).update({ orden: ordenA }).eq('id', a.id);
    const r2 = await supabase.from(tabla).update({ orden: a.orden }).eq('id', b.id);
    if (r1.error || r2.error) throw errorDe(r1.error || r2.error);
}

// ---------------------------------------------------------------------------
// Personas en otras plantas: al ubicar a alguien que ya está en el esquema de otra planta, se mueve (no se duplica)
// ---------------------------------------------------------------------------

export interface UbicacionOtraPlanta { tipo: 'celda' | 'novedad'; id: number; plantaId: number; planta: string; donde: string }

export async function ubicacionesEnOtrasPlantas(empleadoId: number, plantaId: number): Promise<UbicacionOtraPlanta[]> {
    const [asig, nov] = await Promise.all([
        supabase.from('esquema_asignaciones')
            .select('id, puesto:esquema_puestos!inner(nombre, planta_id, activo, planta:esquema_plantas(codigo)), turno:esquema_turnos(nombre)')
            .eq('empleado_id', empleadoId).eq('activo', true),
        supabase.from('esquema_novedades').select('id, planta_id, observacion, planta:esquema_plantas(codigo)')
            .eq('empleado_id', empleadoId).eq('activo', true).neq('planta_id', plantaId)
    ]);
    if (asig.error) throw errorDe(asig.error);
    if (nov.error) throw errorDe(nov.error);
    const uno = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x);
    const r: UbicacionOtraPlanta[] = [];
    for (const a of (asig.data || []) as Record<string, unknown>[]) {
        const p = uno(a.puesto as { nombre: string; planta_id: number; activo: boolean; planta: { codigo: string } | { codigo: string }[] });
        if (!p || !p.activo || p.planta_id === plantaId) continue;
        const t = uno(a.turno as { nombre: string } | { nombre: string }[]);
        r.push({ tipo: 'celda', id: a.id as number, plantaId: p.planta_id, planta: uno(p.planta)?.codigo || '', donde: `${p.nombre}${t ? ` · ${t.nombre}` : ''}` });
    }
    for (const n of (nov.data || []) as Record<string, unknown>[]) {
        const pl = uno(n.planta as { codigo: string } | { codigo: string }[]);
        r.push({ tipo: 'novedad', id: n.id as number, plantaId: n.planta_id as number, planta: pl?.codigo || '', donde: `Novedades${n.observacion ? ` (${n.observacion})` : ''}` });
    }
    return r;
}

// Deja libres sus celdas / novedades en las otras plantas (activo = false) y lo anota en el historial de cada una
export async function liberarEnOtrasPlantas(ubicaciones: UbicacionOtraPlanta[], nombre: string, plantaDestino: string, email?: string) {
    const celdas = ubicaciones.filter(u => u.tipo === 'celda').map(u => u.id);
    const novedades = ubicaciones.filter(u => u.tipo === 'novedad').map(u => u.id);
    if (celdas.length) {
        const { error } = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: ahora(), usuario_email: email || null }).in('id', celdas);
        if (error) throw errorDe(error);
    }
    if (novedades.length) {
        const { error } = await supabase.from('esquema_novedades').update({ activo: false, updated_at: ahora(), usuario_email: email || null }).in('id', novedades);
        if (error) throw errorDe(error);
    }
    for (const u of ubicaciones) await registrar(u.plantaId, 'traslado', `${nombre} pasó a ${plantaDestino} (estaba en ${u.donde})`, email);
}
