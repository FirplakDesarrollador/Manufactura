import { supabase } from '@/lib/supabase';
import { cerrarPendientes, momentoCambio } from '@/lib/esquema-vigencia';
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
// Plan: el mensaje manda. Cada sección del mensaje se vuelve a llenar, turno por turno, con las personas
// del mensaje (quien está hoy en esas celdas no cuenta). Quien ocupaba esas celdas y no aparece en el
// mensaje sale del esquema (queda en "Sin ubicar"). Si no alcanzan las filas de la sección, se crean filas nuevas.
// ---------------------------------------------------------------------------

export interface NuevaFila { id: number; nombre: string; seccion_id: number | null; critico: boolean; cuenta_fte: boolean; orden: number }

export interface FilaPlan {
    i: number;                          // posición en el mensaje
    linea: LineaHorario;
    opciones: Empleado[];               // personas de TH que coinciden con el nombre
    empleadoId: number | null;
    turno: Turno | null;
    exacto: boolean;                    // el horario coincide con el turno (si no, es el más cercano)
    puestosSugeridos: Puesto[];
    actual: Asignacion | null;          // dónde está hoy en este esquema
    destino: { puesto: Puesto; turno: Turno; filaNueva: boolean } | null;
    estado: 'sin_cambio' | 'mover' | 'nuevo' | 'conflicto' | 'sin_persona' | 'sin_turno' | 'sin_puesto' | 'repetido';
}

export interface PlanHorario {
    filas: FilaPlan[];
    nuevasFilas: NuevaFila[];           // puestos (filas) que se crean porque no alcanzan las celdas
    salen: Asignacion[];                // personas que estaban en esas celdas y no aparecen en el mensaje
}

export interface Ajustes { empleado?: Record<number, number | null>; puesto?: Record<number, number | null> }

// "Acabado 4" → "Acabado 5", "Acabado 6"…; si el puesto no termina en número se repite el nombre
function nombresNuevos(puestos: Puesto[], cuantos: number): string[] {
    const ult = puestos[puestos.length - 1];
    const m = ult.nombre.match(/^(.*?)(\s*)(\d+)$/);
    if (!m) return Array.from({ length: cuantos }, () => ult.nombre);
    const nums = puestos.map(p => p.nombre.match(/^(.*?)\s*(\d+)$/)).filter((x): x is RegExpMatchArray => !!x && x[1] === m[1]).map(x => Number(x[2]));
    const max = Math.max(Number(m[3]), ...nums);
    return Array.from({ length: cuantos }, (_, k) => `${m[1]}${m[2] || ' '}${max + k + 1}`);
}

export function planificar(leido: MensajeLeido, esq: Esquema, empleados: Empleado[], plantaTh: string | null, ajustes: Ajustes = {}): PlanHorario {
    const plantas = (plantaTh || '').split(',').map(normalizar).filter(Boolean);
    const enEsquema = new Set(esq.asignaciones.map(a => a.empleado_id).filter((x): x is number => x != null));
    const clave = (p: number, t: number) => `${p}-${t}`;
    const puestoPorId = new Map(esq.puestos.map(p => [p.id, p]));
    const ordenPuesto = (p: Puesto) => {
        const s = esq.secciones.findIndex(x => x.id === p.seccion_id);
        return (s < 0 ? 999 : s) * 10000 + p.orden;
    };

    // 1. Persona, turno y puestos de la sección de cada línea
    const vistos = new Set<number>();
    const filas: FilaPlan[] = leido.personas.map((linea, i) => {
        const opciones = candidatos(linea.nombre, empleados, plantaTh);
        let empleadoId: number | null;
        if (ajustes.empleado && i in ajustes.empleado) empleadoId = ajustes.empleado[i];
        else {
            const dePlanta = opciones.filter(e => plantas.includes(normalizar(e.planta || '')));
            const yaEsta = opciones.filter(e => enEsquema.has(e.id));
            empleadoId = opciones.length === 1 ? opciones[0].id : yaEsta.length === 1 ? yaEsta[0].id : dePlanta.length === 1 ? dePlanta[0].id : null;
        }
        const t = turnoDeHorario(linea, esq.turnos);
        const actual = empleadoId == null ? null : esq.asignaciones.find(a => a.empleado_id === empleadoId && a.estado === 'ocupado') || null;
        const fila: FilaPlan = {
            i, linea, opciones, empleadoId, turno: t?.turno ?? null, exacto: t?.exacto ?? false,
            puestosSugeridos: puestosDeSeccion(linea.seccion, esq).sort((a, b) => ordenPuesto(a) - ordenPuesto(b)),
            actual, destino: null, estado: 'sin_persona'
        };
        if (empleadoId == null) return fila;
        if (vistos.has(empleadoId)) return { ...fila, estado: 'repetido' };
        vistos.add(empleadoId);
        if (!fila.turno) return { ...fila, estado: 'sin_turno' };
        return { ...fila, estado: 'mover' };   // provisional: se define al ubicar
    });
    const validas = filas.filter(f => f.estado === 'mover');
    const enMensaje = new Set(validas.map(f => f.empleadoId!));

    // 2. Ubicar: celdas tomadas solo por personas del mensaje (quien está hoy no cuenta)
    const tomadas = new Set<string>();
    const nuevasPorSeccion = new Map<string, NuevaFila[]>();
    const nuevasFilas: NuevaFila[] = [];
    let idNuevo = -1;
    const ubicar = (f: FilaPlan, puesto: Puesto, filaNueva = false) => {
        tomadas.add(clave(puesto.id, f.turno!.id));
        f.destino = { puesto, turno: f.turno!, filaNueva };
        f.estado = f.actual && f.actual.puesto_id === puesto.id && f.actual.turno_id === f.turno!.id ? 'sin_cambio' : f.actual ? 'mover' : 'nuevo';
    };
    // Fila nueva de la sección con la celda de ese turno libre (una fila nueva sirve para todos los turnos)
    const filaNuevaPara = (f: FilaPlan): Puesto => {
        const k = f.puestosSugeridos.map(p => p.id).join(',');
        const lista = nuevasPorSeccion.get(k) || [];
        let n = lista.find(x => !tomadas.has(clave(x.id, f.turno!.id)));
        if (!n) {
            const base = f.puestosSugeridos[f.puestosSugeridos.length - 1];
            const nombre = nombresNuevos([...f.puestosSugeridos, ...lista.map(x => ({ ...base, id: x.id, nombre: x.nombre }))], 1)[0];
            const ordenMax = Math.max(...esq.puestos.filter(p => p.seccion_id === base.seccion_id).map(p => p.orden), ...nuevasFilas.filter(x => x.seccion_id === base.seccion_id).map(x => x.orden), 0);
            n = { id: idNuevo--, nombre, seccion_id: base.seccion_id, critico: base.critico, cuenta_fte: base.cuenta_fte, orden: ordenMax + 1 };
            lista.push(n); nuevasPorSeccion.set(k, lista); nuevasFilas.push(n);
        }
        return { id: n.id, planta_id: base0(f).planta_id, seccion_id: n.seccion_id, nombre: n.nombre, critico: n.critico, cuenta_fte: n.cuenta_fte, orden: n.orden };
    };
    const base0 = (f: FilaPlan) => f.puestosSugeridos[0];

    // 2a. Puesto elegido a mano en la revisión
    for (const f of validas) {
        const elegido = ajustes.puesto?.[f.i];
        if (elegido == null) continue;
        const p = puestoPorId.get(elegido);
        if (!p) continue;
        if (tomadas.has(clave(p.id, f.turno!.id))) { f.destino = { puesto: p, turno: f.turno!, filaNueva: false }; f.estado = 'conflicto'; }
        else ubicar(f, p);
    }
    // 2b. Quien ya está en un puesto de su sección se queda en ese puesto (si la celda de su turno sigue libre)
    for (const f of validas) {
        if (f.destino) continue;
        const p = f.actual ? puestoPorId.get(f.actual.puesto_id) : undefined;
        if (p && (!f.puestosSugeridos.length || f.puestosSugeridos.some(x => x.id === p.id)) && !tomadas.has(clave(p.id, f.turno!.id))) ubicar(f, p);
    }
    // 2c. Los demás: primer puesto libre de su sección (en el orden del esquema); si no hay, fila nueva
    for (const f of validas) {
        if (f.destino) continue;
        if (!f.puestosSugeridos.length) { f.estado = 'sin_puesto'; continue; }
        const libre = f.puestosSugeridos.find(p => !tomadas.has(clave(p.id, f.turno!.id)));
        if (libre) ubicar(f, libre);
        else ubicar(f, filaNuevaPara(f), true);
    }

    // 3. Salen: personas en las celdas de las secciones y turnos del mensaje (o en las celdas destino) que no aparecen en el mensaje
    const celdasMensaje = new Set<string>();
    for (const f of validas) {
        if (!f.turno) continue;
        for (const p of f.puestosSugeridos) celdasMensaje.add(clave(p.id, f.turno.id));
        if (f.destino) celdasMensaje.add(clave(f.destino.puesto.id, f.turno.id));
    }
    const salen = esq.asignaciones.filter(a => a.estado === 'ocupado' && a.empleado_id != null && !enMensaje.has(a.empleado_id) && celdasMensaje.has(clave(a.puesto_id, a.turno_id)));

    return { filas, nuevasFilas, salen };
}

// ---------------------------------------------------------------------------
// Aplicar (nada se borra: lo que cambia queda activo = false)
// ---------------------------------------------------------------------------

export async function aplicarHorario(plantaId: number, esq: Esquema, plan: PlanHorario, omitidas: Set<number>, nombreDe: (id: number | null) => string, email?: string) {
    const mov = plan.filas.filter(f => (f.estado === 'mover' || f.estado === 'nuevo') && f.destino && f.empleadoId != null && !omitidas.has(f.i));
    if (!mov.length && !plan.salen.length) return { movidos: 0, salen: 0, filas: 0 };
    const clave = (p: number, t: number) => `${p}-${t}`;
    const celdas = new Map(esq.asignaciones.map(a => [clave(a.puesto_id, a.turno_id), a]));
    const ahora = momentoCambio();   // desde cuándo rigen los cambios

    // 1. Filas nuevas que de verdad se usan
    const usadas = new Set(mov.filter(f => f.destino!.puesto.id < 0).map(f => f.destino!.puesto.id));
    const idReal = new Map<number, number>();
    for (const n of plan.nuevasFilas.filter(x => usadas.has(x.id))) {
        const { data, error } = await supabase.from('esquema_puestos')
            .insert({ planta_id: plantaId, seccion_id: n.seccion_id, nombre: n.nombre, critico: n.critico, cuenta_fte: n.cuenta_fte, orden: n.orden })
            .select('id').single();
        if (error) throw new Error(error.message);
        idReal.set(n.id, data.id);
    }
    const puestoId = (id: number) => (id < 0 ? idReal.get(id)! : id);

    // 2. Se liberan: donde estaban quienes se mueven, quienes salen y las vacantes de las celdas destino
    const quitar = new Set<number>();
    for (const f of mov) {
        if (f.actual) quitar.add(f.actual.id);
        const d = f.destino!.puesto.id > 0 ? celdas.get(clave(f.destino!.puesto.id, f.destino!.turno.id)) : undefined;
        if (d) quitar.add(d.id);
    }
    for (const a of plan.salen) quitar.add(a.id);
    if (quitar.size) {
        const { error } = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: ahora, usuario_email: email || null }).in('id', [...quitar]);
        if (error) throw new Error(error.message);
    }
    // 3. Cada persona en su celda nueva (conserva si es nuevo, la novedad y el color)
    if (mov.length) {
        const { error } = await supabase.from('esquema_asignaciones').insert(mov.map(f => ({
            puesto_id: puestoId(f.destino!.puesto.id), turno_id: f.destino!.turno.id, estado: 'ocupado', empleado_id: f.empleadoId,
            nuevo: f.actual?.nuevo ?? false, novedad: f.actual?.novedad ?? null,
            ...(f.actual?.marca ? { marca: f.actual.marca } : {}), created_at: ahora, usuario_email: email || null
        })));
        if (error) throw new Error(error.message);
    }

    await cerrarPendientes(plantaId, ahora, mov.map(f => ({ puesto_id: puestoId(f.destino!.puesto.id), turno_id: f.destino!.turno.id })), [...mov.map(f => f.empleadoId), ...plan.salen.map(a => a.empleado_id)]);

    const turnoNum = (t: Turno) => `T${esq.turnos.findIndex(x => x.id === t.id) + 1}`;
    const partes = [
        `Actualizó horario desde WhatsApp: ${mov.length} cambio(s)`,
        ...mov.map(f => `${nombreDe(f.empleadoId)} → ${f.destino!.puesto.nombre} · ${turnoNum(f.destino!.turno)}`),
        ...(idReal.size ? [`Filas nuevas: ${plan.nuevasFilas.filter(x => idReal.has(x.id)).map(x => x.nombre).join(', ')}`] : []),
        ...(plan.salen.length ? [`Salen del esquema: ${plan.salen.map(a => nombreDe(a.empleado_id)).join(', ')}`] : [])
    ];
    await supabase.from('esquema_historial').insert({ planta_id: plantaId, accion: 'pegar_whatsapp', detalle: partes.join('; ').slice(0, 4000), usuario_email: email || null });
    return { movidos: mov.length, salen: plan.salen.length, filas: idReal.size };
}
