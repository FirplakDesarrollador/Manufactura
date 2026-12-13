import { supabase } from '@/lib/supabase';
import type { Asignacion, Empleado, Esquema, Puesto, Turno } from '@/lib/esquema-personal';
import { candidatos, normalizar } from '@/lib/esquema-pegar';

// Actualizar el esquema pegando el horario que mandan los supervisores por WhatsApp:
//   Desmolde
//   -Wilson copete 6:20 AM a 1:40 pm
//   -Johan bejarano
//   7:15 am a 4:27 pm
// Cada persona pasa al turno de su horario, en el puesto de su sección. Nada se borra: lo que cambia queda activo = false.

// ---------------------------------------------------------------------------
// Horas
// ---------------------------------------------------------------------------

interface Hora { h: number; m: number; ampm: 'am' | 'pm' | null; desde: number; hasta: number }

// "6:00", "7 am", "4:27pm", "6:00 a.m.", "1:20 p. m."
const RE_HORA = /(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?(?![\d])/gi;

function horasDe(linea: string): Hora[] {
    const out: Hora[] = [];
    for (const r of linea.matchAll(RE_HORA)) {
        const h = Number(r[1]), m = r[2] != null ? Number(r[2]) : 0;
        const ampm = r[3] ? (r[3].toLowerCase().startsWith('p') ? 'pm' : 'am') : null;
        // Sin minutos solo cuenta si trae a.m./p.m. ("7 am"); así no se toman otros números
        if (r[2] == null && !ampm) continue;
        if (h > 23 || m > 59) continue;
        out.push({ h, m, ampm, desde: r.index!, hasta: r.index! + r[0].length });
    }
    return out;
}

const aMin = (h: number, m: number, ampm: 'am' | 'pm' | null) => {
    let hh = h;
    if (ampm === 'pm' && hh < 12) hh += 12;
    if (ampm === 'am' && hh === 12) hh = 0;
    return hh * 60 + m;
};

// Inicio y fin en minutos del día; sin a.m./p.m. el inicio se toma de mañana (5 a 11) y el fin después del inicio
export function rango(a: Hora, b: Hora): { inicio: number; fin: number; duracion: number } {
    const ampmIni = a.ampm ?? (a.h >= 5 && a.h <= 11 ? 'am' : a.h === 12 ? 'pm' : a.h < 5 ? 'pm' : null);
    const inicio = aMin(a.h, a.m, ampmIni);
    let fin = aMin(b.h, b.m, b.ampm);
    if (!b.ampm) while (fin <= inicio) fin += 12 * 60;
    if (fin <= inicio) fin += 24 * 60;   // turno de noche
    return { inicio, fin, duracion: fin - inicio };
}

export const textoHora = (min: number) => {
    const t = ((min % 1440) + 1440) % 1440, h = Math.floor(t / 60), m = t % 60;
    return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
};

// Horario del turno del esquema ("L-V 6:00 a.m. - 3:12 p.m.", "L-S 6:00 - 1:20 p.m.")
export function rangoTurno(t: Turno) {
    const hs = horasDe((t.horario || '').toLowerCase());
    return hs.length >= 2 ? rango(hs[0], hs[1]) : null;
}

// Turno del horario: misma duración (±5 min, por errores al escribir como 3:13 en vez de 3:12) y,
// si hay varios, el que empieza más cerca. Si ninguno dura lo mismo, el más cercano y se marca para revisar.
const TOLERANCIA_MIN = 5;
export function turnoDeHorario(r: { inicio: number; duracion: number }, turnos: Turno[]): { turno: Turno; exacto: boolean } | null {
    const conRango = turnos.map(t => ({ t, r: rangoTurno(t) })).filter((x): x is { t: Turno; r: NonNullable<ReturnType<typeof rangoTurno>> } => !!x.r);
    if (!conRango.length) return null;
    const dif = (x: typeof conRango[number]) => Math.abs(x.r.inicio - r.inicio);
    const misma = conRango.filter(x => Math.abs(x.r.duracion - r.duracion) <= TOLERANCIA_MIN).sort((a, b) => dif(a) - dif(b));
    if (misma.length) return { turno: misma[0].t, exacto: true };
    const cerca = [...conRango].sort((a, b) => (Math.abs(a.r.duracion - r.duracion) + dif(a)) - (Math.abs(b.r.duracion - r.duracion) + dif(b)));
    return { turno: cerca[0].t, exacto: false };
}

// ---------------------------------------------------------------------------
// Lectura del mensaje
// ---------------------------------------------------------------------------

export interface LineaHorario {
    seccion: string;        // encabezado bajo el que viene (ej. "Desmolde")
    nombre: string;         // como lo escribió el supervisor
    original: string;       // texto de la(s) línea(s)
    inicio: number;
    fin: number;
    duracion: number;
}
export interface MensajeLeido { personas: LineaHorario[]; sinLeer: string[] }

const limpiar = (s: string) => s.replace(/[*_~•·]/g, ' ').replace(/^\s*[-–—>+]+\s*/, '').replace(/\s+/g, ' ').trim();
// Lo que sobra al quitar las horas: "a", "de", "-", ":" al final del nombre
const limpiarNombre = (s: string) => limpiar(s).replace(/[\s:–—-]+$/, '').replace(/\s+(a|de|desde|y)$/i, '').replace(/[\s:–—-]+$/, '').trim();

export function leerMensaje(texto: string): MensajeLeido {
    const lineas = texto.split(/\r?\n/).map(l => limpiar(l)).filter(Boolean);
    const personas: LineaHorario[] = [];
    const sinLeer: string[] = [];
    let seccion = '';
    type Pendiente = { nombre: string; original: string; inicio?: Hora };
    let pendiente = null as Pendiente | null;

    const agregar = (nombre: string, original: string, a: Hora, b: Hora) => {
        const r = rango(a, b);
        personas.push({ seccion, nombre, original, ...r });
    };

    for (let i = 0; i < lineas.length; i++) {
        const l = lineas[i];
        const hs = horasDe(l);
        const antes = hs.length ? limpiarNombre(l.slice(0, hs[0].desde)) : '';

        if (!hs.length) {
            // Nombre sin horario: si la siguiente línea empieza con la hora, es una persona; si no, es un encabezado
            const sig = lineas[i + 1];
            const hsSig = sig ? horasDe(sig) : [];
            const sigEmpiezaConHora = hsSig.length > 0 && limpiarNombre(sig.slice(0, hsSig[0].desde)) === '';
            if (pendiente?.inicio) { sinLeer.push(pendiente.original); pendiente = null; }
            if (sigEmpiezaConHora) pendiente = { nombre: limpiarNombre(l), original: l };
            else { seccion = limpiarNombre(l); pendiente = null; }
            continue;
        }
        if (hs.length >= 2) {
            if (antes) agregar(antes, l, hs[0], hs[1]);
            else if (pendiente && !pendiente.inicio) agregar(pendiente.nombre, `${pendiente.original} ${l}`, hs[0], hs[1]);
            else sinLeer.push(l);
            pendiente = null;
            continue;
        }
        // Una sola hora en la línea: "-Georgie 7:15 am a" + "4:27pm"
        if (antes) {
            if (pendiente?.inicio) sinLeer.push(pendiente.original);
            pendiente = { nombre: antes, original: l, inicio: hs[0] };
        } else if (pendiente?.inicio) {
            agregar(pendiente.nombre, `${pendiente.original} ${l}`, pendiente.inicio, hs[0]);
            pendiente = null;
        } else if (pendiente) {
            const p: Pendiente = pendiente;
            pendiente = { nombre: p.nombre, original: `${p.original} ${l}`, inicio: hs[0] };
        } else sinLeer.push(l);
    }
    if (pendiente) sinLeer.push(pendiente.original);
    return { personas, sinLeer };
}

// ---------------------------------------------------------------------------
// Sección del mensaje → puestos del esquema
// ---------------------------------------------------------------------------

const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en']);
const palabras = (s: string) => normalizar(s).split(' ').filter(p => p && !VACIAS.has(p));
const parecida = (a: string, b: string) => a === b || (a.length >= 2 && b.startsWith(a)) || (b.length >= 2 && a.startsWith(b))
    || (a.length >= 4 && b.length >= 4 && (a.replace(/s$/, '') === b.replace(/s$/, '')));

// Puestos que corresponden al encabezado: por nombre del puesto o por nombre de la sección del esquema
export function puestosDeSeccion(encabezado: string, esq: Esquema): Puesto[] {
    const e = palabras(encabezado);
    if (!e.length) return [];
    const puntaje = (nombre: string) => {
        const n = palabras(nombre);
        if (!n.length) return 0;
        return e.filter(x => n.some(y => parecida(x, y))).length / e.length;
    };
    const conPuntaje = esq.puestos.map(p => {
        const sec = esq.secciones.find(s => s.id === p.seccion_id);
        return { p, s: Math.max(puntaje(p.nombre), sec ? puntaje(sec.nombre) * 0.9 : 0) };
    }).filter(x => x.s >= 0.5);
    if (!conPuntaje.length) return [];
    const max = Math.max(...conPuntaje.map(x => x.s));
    return conPuntaje.filter(x => x.s >= max - 0.01).map(x => x.p);
}

// ---------------------------------------------------------------------------
// Plan: dónde queda cada persona
// ---------------------------------------------------------------------------

export interface FilaPlan {
    i: number;                          // posición en el mensaje
    linea: LineaHorario;
    opciones: Empleado[];               // personas de TH que coinciden con el nombre
    empleadoId: number | null;
    turno: Turno | null;
    exacto: boolean;                    // el horario coincide con el turno (si no, es el más cercano)
    puestosSugeridos: Puesto[];
    actual: Asignacion | null;          // dónde está hoy en este esquema
    destino: { puesto: Puesto; turno: Turno } | null;
    ocupadaPor: Asignacion | null;      // la celda destino tiene a otra persona que no se mueve
    estado: 'sin_cambio' | 'mover' | 'nuevo' | 'conflicto' | 'sin_persona' | 'sin_turno' | 'sin_puesto' | 'repetido';
}

export interface Ajustes { empleado?: Record<number, number | null>; puesto?: Record<number, number | null> }

export function planificar(leido: MensajeLeido, esq: Esquema, empleados: Empleado[], plantaTh: string | null, ajustes: Ajustes = {}): FilaPlan[] {
    const plantas = (plantaTh || '').split(',').map(normalizar).filter(Boolean);
    const enEsquema = new Set(esq.asignaciones.map(a => a.empleado_id).filter((x): x is number => x != null));
    const clave = (p: number, t: number) => `${p}-${t}`;
    const celdas = new Map(esq.asignaciones.map(a => [clave(a.puesto_id, a.turno_id), a]));
    const puestoPorId = new Map(esq.puestos.map(p => [p.id, p]));

    // 1. Persona, turno y puestos posibles de cada línea
    const filas = leido.personas.map((linea, i) => {
        const opciones = candidatos(linea.nombre, empleados, plantaTh);
        let empleadoId: number | null;
        if (ajustes.empleado && i in ajustes.empleado) empleadoId = ajustes.empleado[i];
        else {
            const dePlanta = opciones.filter(e => plantas.includes(normalizar(e.planta || '')));
            const yaEsta = opciones.filter(e => enEsquema.has(e.id));
            empleadoId = opciones.length === 1 ? opciones[0].id : yaEsta.length === 1 ? yaEsta[0].id : dePlanta.length === 1 ? dePlanta[0].id : null;
        }
        const t = turnoDeHorario(linea, esq.turnos);
        return { i, linea, opciones, empleadoId, turno: t?.turno ?? null, exacto: t?.exacto ?? false, puestosSugeridos: puestosDeSeccion(linea.seccion, esq) };
    });

    // 2. Quiénes se mueven: sus celdas actuales quedan libres para los demás
    const actualDe = (id: number | null) => (id == null ? null : esq.asignaciones.find(a => a.empleado_id === id && a.estado === 'ocupado') || null);
    // Dos pasadas: en la segunda, quienes quedan igual conservan su celda y no cuentan como libres
    const pasada = (seMueven: Set<number>, fijas: Set<string>) => {
    const vistos = new Set<number>();
    const tomadas = new Set<string>(fijas);

    return filas.map<FilaPlan>(f => {
        const actual = actualDe(f.empleadoId);
        const base = { ...f, actual, destino: null, ocupadaPor: null };
        if (f.empleadoId == null) return { ...base, estado: 'sin_persona' };
        if (vistos.has(f.empleadoId)) return { ...base, estado: 'repetido' };
        vistos.add(f.empleadoId);
        if (!f.turno) return { ...base, estado: 'sin_turno' };
        const turno = f.turno;

        // Celda libre: vacía, con vacante o de alguien que también se mueve (y que nadie más tomó)
        const libre = (p: Puesto) => {
            const k = clave(p.id, turno.id);
            if (tomadas.has(k)) return false;
            const a = celdas.get(k);
            return !a || a.estado !== 'ocupado' || a.empleado_id === f.empleadoId || (a.empleado_id != null && seMueven.has(a.empleado_id));
        };
        let puesto: Puesto | null = null;
        const elegido = ajustes.puesto?.[f.i];
        if (elegido != null) puesto = puestoPorId.get(elegido) || null;
        else {
            const actualPuesto = actual ? puestoPorId.get(actual.puesto_id) || null : null;
            // Se queda en su puesto si es de su sección (o si la sección no se reconoce); si no, el primer puesto libre de la sección
            if (actualPuesto && (!f.puestosSugeridos.length || f.puestosSugeridos.some(p => p.id === actualPuesto.id))) puesto = actualPuesto;
            else puesto = f.puestosSugeridos.find(libre) || f.puestosSugeridos[0] || null;
        }
        if (!puesto) return { ...base, estado: 'sin_puesto' };
        const destino = { puesto, turno };
        const k = clave(puesto.id, turno.id);
        if (actual && actual.puesto_id === puesto.id && actual.turno_id === turno.id) { tomadas.add(k); return { ...base, destino, estado: 'sin_cambio' }; }
        if (!libre(puesto)) {
            const a = celdas.get(k);
            return { ...base, destino, ocupadaPor: a && a.estado === 'ocupado' && a.empleado_id !== f.empleadoId && !tomadas.has(k) ? a : null, estado: 'conflicto' };
        }
        tomadas.add(k);
        return { ...base, destino, estado: actual ? 'mover' : 'nuevo' };
    });
    };
    const todos = new Set<number>(filas.filter(f => f.empleadoId != null && f.turno).map(f => f.empleadoId!));
    const primera = pasada(todos, new Set());
    const quedan = primera.filter(f => f.estado === 'sin_cambio');
    if (!quedan.length) return primera;
    const fijas = new Set(quedan.map(f => clave(f.destino!.puesto.id, f.destino!.turno.id)));
    const quedanIds = new Set(quedan.map(f => f.empleadoId!));
    return pasada(new Set([...todos].filter(id => !quedanIds.has(id))), fijas);
}

// ---------------------------------------------------------------------------
// Aplicar
// ---------------------------------------------------------------------------

export async function aplicarHorario(plantaId: number, esq: Esquema, filas: FilaPlan[], nombreDe: (id: number | null) => string, email?: string) {
    const mov = filas.filter(f => (f.estado === 'mover' || f.estado === 'nuevo') && f.destino && f.empleadoId != null);
    if (!mov.length) return 0;
    const clave = (p: number, t: number) => `${p}-${t}`;
    const celdas = new Map(esq.asignaciones.map(a => [clave(a.puesto_id, a.turno_id), a]));
    const destinos = new Set(mov.map(f => clave(f.destino!.puesto.id, f.destino!.turno.id)));
    const ahora = new Date().toISOString();

    // Se liberan las celdas de origen y las de destino que tenían una vacante
    const quitar = new Set<number>();
    const vacantesAlOrigen: { puesto_id: number; turno_id: number; estado: string }[] = [];
    for (const f of mov) {
        if (f.actual) quitar.add(f.actual.id);
        const d = celdas.get(clave(f.destino!.puesto.id, f.destino!.turno.id));
        if (d && d.estado !== 'ocupado') {
            quitar.add(d.id);
            // La vacante pasa a la celda que la persona dejó (si nadie más llega ahí)
            if (f.actual && !destinos.has(clave(f.actual.puesto_id, f.actual.turno_id))) vacantesAlOrigen.push({ puesto_id: f.actual.puesto_id, turno_id: f.actual.turno_id, estado: d.estado });
        }
    }
    if (quitar.size) {
        const { error } = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: ahora, usuario_email: email || null }).in('id', [...quitar]);
        if (error) throw new Error(error.message);
    }
    const nuevas = [
        ...mov.map(f => ({
            puesto_id: f.destino!.puesto.id, turno_id: f.destino!.turno.id, estado: 'ocupado', empleado_id: f.empleadoId,
            nuevo: f.actual?.nuevo ?? false, novedad: f.actual?.novedad ?? null,
            ...(f.actual?.marca ? { marca: f.actual.marca } : {}), usuario_email: email || null
        })),
        ...vacantesAlOrigen.map(v => ({ ...v, empleado_id: null, nuevo: false, novedad: null, usuario_email: email || null }))
    ];
    const { error } = await supabase.from('esquema_asignaciones').insert(nuevas);
    if (error) throw new Error(error.message);

    const turnoNum = (t: Turno) => `T${esq.turnos.findIndex(x => x.id === t.id) + 1}`;
    const detalle = `Actualizó horario desde WhatsApp (${mov.length}): ` + mov.map(f => `${nombreDe(f.empleadoId)} → ${f.destino!.puesto.nombre} · ${turnoNum(f.destino!.turno)}`).join('; ');
    await supabase.from('esquema_historial').insert({ planta_id: plantaId, accion: 'pegar_whatsapp', detalle: detalle.slice(0, 4000), usuario_email: email || null });
    return mov.length;
}
