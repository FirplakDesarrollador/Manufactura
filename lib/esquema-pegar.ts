import { supabase } from '@/lib/supabase';
import { cerrarPendientes, momentoCambio } from '@/lib/esquema-vigencia';
import type { Asignacion, Empleado, EstadoCelda, Esquema, Novedad, Puesto, Turno } from '@/lib/esquema-personal';

// Actualizar el esquema copiando y pegando el bloque del Excel (PUESTO, columnas de turnos y,
// si se incluye, "PERSONAL CON NOVEDADES" / "Observaciones"). Nada se borra: lo que cambia queda con activo = false.

export const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Texto copiado de Excel: columnas con tabulador; las celdas con salto de línea vienen entre comillas
export function leerTabla(texto: string): string[][] {
    const filas: string[][] = [];
    let fila: string[] = [], celda = '', comillas = false;
    for (let i = 0; i < texto.length; i++) {
        const c = texto[i];
        if (comillas) {
            if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
            else if (c === '"') comillas = false;
            else celda += c;
        } else if (c === '"' && celda === '') comillas = true;
        else if (c === '\t') { fila.push(celda); celda = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && texto[i + 1] === '\n') i++;
            fila.push(celda); filas.push(fila); fila = []; celda = '';
        } else celda += c;
    }
    if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
    return filas.map(f => f.map(x => x.replace(/\s+/g, ' ').trim()));
}

// ---------------------------------------------------------------------------
// Personas: se buscan en Talento Humano por las palabras del nombre (sin tildes, abreviado o con un apellido)
// ---------------------------------------------------------------------------

const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'los', 'las', 'y']);
const VARIANTES: Record<string, string[]> = {
    jhon: ['john', 'jhon', 'jon'], john: ['john', 'jhon', 'jon'],
    jhony: ['jhonny', 'jhony', 'johnny', 'jonny'], jhonny: ['jhonny', 'jhony', 'johnny', 'jonny'], jonny: ['jonny', 'jhonny', 'johnny', 'jhony'],
    yonatan: ['yonatan', 'jonatan', 'jhonatan', 'johnatan'], jhonatan: ['yonatan', 'jonatan', 'jhonatan', 'johnatan'],
    jaiver: ['jaiver', 'javier'], javier: ['javier', 'jaiver'], sneider: ['sneider', 'esneider', 'sneyder'], esneider: ['esneider', 'sneider'],
    florez: ['florez', 'flores'], mejia: ['mejia', 'mejias'], darlin: ['darlin', 'darlyn'], darlyn: ['darlyn', 'darlin'],
    georgi: ['georgi', 'georgie'], yordany: ['yordany', 'yordani', 'jordany']
};
const palabras = (s: string) => normalizar(s).split(' ').filter(t => t && !PALABRAS_VACIAS.has(t));
const coincide = (t: string, del: string[]) =>
    (VARIANTES[t] || [t]).some(a => del.some(e => e === a || (a.length >= 4 && e.startsWith(a)) || (e.length >= 4 && a.startsWith(e))));

export function candidatos(nombre: string, empleados: Empleado[], plantaTh: string | null): Empleado[] {
    const t = palabras(nombre);
    if (!t.length) return [];
    const todos = empleados.filter(e => { const del = palabras(e.nombre); return t.every(x => coincide(x, del)); });
    if (todos.length <= 1) return todos;
    // Varias personas: primero las de la planta del esquema
    const plantas = (plantaTh || '').split(',').map(normalizar).filter(Boolean);
    const dePlanta = todos.filter(e => plantas.includes(normalizar(e.planta || '')));
    return dePlanta.length ? [...dePlanta, ...todos.filter(e => !dePlanta.includes(e))] : todos;
}

// ---------------------------------------------------------------------------
// Lectura del bloque pegado
// ---------------------------------------------------------------------------

export interface ValorCelda { texto: string; estado: EstadoCelda | null; nuevo: boolean }   // estado null = vacía
export interface FilaPegada { puesto: Puesto; textoPuesto: string; valores: (ValorCelda | null)[] }   // un valor por columna de turno
export interface NovedadPegada { texto: string; observacion: string }
export interface Pegado {
    columnas: string[];                 // encabezados de las columnas de turno, en orden
    conDatos: boolean[];                // la columna trae al menos una persona o vacante
    filas: FilaPegada[];
    sinPuesto: string[];                // filas cuyo puesto no existe en el esquema
    faltantes: { nombre: string; seccionId: number | null }[];   // puestos que se pueden crear (en el orden del Excel)
    novedades: NovedadPegada[] | null;  // null = no se pegó el bloque de novedades
}

function valorDe(texto: string): ValorCelda | null {
    const t = texto.trim();
    if (!t) return null;
    const n = normalizar(t);
    if (n === 'vacante no activa') return { texto: t, estado: 'vacante_no_activa', nuevo: false };
    if (n === 'vacante') return { texto: t, estado: 'vacante', nuevo: false };
    const nuevo = /\(\s*n\s*\)\s*$/i.test(t);
    // Se quitan el "(N)" y las horas entre paréntesis que algunos nombres traen: "Fernando Pino (7:00- 4:12)"
    const limpio = t.replace(/\(\s*n\s*\)\s*$/i, '').replace(/\([^)]*\d[^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    return { texto: limpio, estado: 'ocupado', nuevo };
}

export const esEncabezadoTurno = (c: string) =>
    /\b(turno|linea)\b/.test(normalizar(c)) || /\d{1,2}\s*[:.]\s*\d{2}/.test(c) || /\b[lL]\s*-\s*[vVsS]\b/.test(c);
const NO_TURNO = /^(it|item|items|n|no|nro|numero|cedula|documento|cc|cargo|codigo|cod|area|planta)$/;

const RESUMEN = /^(resumen|objetivo|total|real|diferencia|personal con novedades|convenciones)\b/;

export function leerPegado(texto: string, esq: Esquema): Pegado {
    const tabla = leerTabla(texto);
    const esPuesto = (c: string) => /^puestos?$/.test(normalizar(c));
    const iEnc = tabla.findIndex(f => f.some(esPuesto));
    if (iEnc < 0) throw new Error('No encontré la fila de encabezado: copie desde la celda "PUESTO" e incluya los nombres de los turnos.');
    const enc = tabla[iEnc];
    const cPuesto = enc.findIndex(esPuesto);
    // El bloque "PERSONAL CON NOVEDADES" puede estar en la fila del encabezado o más abajo
    const rNov = tabla.findIndex(f => f.some(c => /personal con novedades/.test(normalizar(c))));
    const cNov = rNov >= 0 ? tabla[rNov].findIndex(c => /personal con novedades/.test(normalizar(c))) : -1;
    const fin = cNov > cPuesto ? cNov : Math.max(...tabla.map(f => f.length));
    // Columnas de turno: las que dicen "turno"/"línea" o traen horario. Si no hay ninguna (hoja con una sola
    // columna de nombres), se toman las demás columnas menos las de ítem, número, cédula o cargo.
    const candidatas: number[] = [];
    enc.forEach((c, i) => { if (i > cPuesto && i < fin && normalizar(c) && !/observaci|convencion|novedad/.test(normalizar(c))) candidatas.push(i); });
    const conTurno = candidatas.filter(i => esEncabezadoTurno(enc[i]));
    const cTurnos = conTurno.length ? conTurno : candidatas.filter(i => !NO_TURNO.test(normalizar(enc[i])));
    if (!cTurnos.length) throw new Error('No encontré las columnas de los turnos en el encabezado.');
    // Ancho de cada turno (celdas combinadas): la última columna no lee más allá de ese ancho
    const ancho = cTurnos.length > 1 ? Math.max(...cTurnos.slice(1).map((c, k) => c - cTurnos[k])) : 2;

    const secciones = new Map(esq.secciones.map(s => [normalizar(s.nombre), s]));
    const nombrePuesto = new Map(esq.puestos.map(p => [p.id, normalizar(p.nombre)]));
    const filas: FilaPegada[] = [];
    const sinPuesto: string[] = [];
    const faltantes: Pegado['faltantes'] = [];
    const todas: (ValorCelda | null)[][] = [];
    const usados = new Set<number>();
    let seccionId: number | null | undefined;

    for (let r = iEnc + 1; r < tabla.length; r++) {
        const f = tabla[r];
        const tp = f[cPuesto] || '';
        const np = normalizar(tp);
        if (!np) continue;
        if (RESUMEN.test(np)) { if (/^resumen/.test(np)) break; continue; }   // desde "RESUMEN" ya no hay puestos
        const valores = cTurnos.map((c, k) => {
            const hasta = k + 1 < cTurnos.length ? cTurnos[k + 1] : Math.min(fin, c + ancho);
            for (let i = c; i < hasta; i++) if (f[i]) return valorDe(f[i]);
            return null;
        });
        todas.push(valores);
        const sec = secciones.get(np);
        if (sec && valores.every(v => !v)) { seccionId = sec.id; continue; }
        // El puesto se busca en la sección en curso; los repetidos (Desmolde, Desmolde…) se toman en orden
        const enSeccion = esq.puestos.filter(p => nombrePuesto.get(p.id) === np && (seccionId === undefined || p.seccion_id === seccionId) && !usados.has(p.id));
        const puesto = enSeccion[0] || esq.puestos.find(p => nombrePuesto.get(p.id) === np && !usados.has(p.id));
        // Filas del resumen del Excel (objetivo, total real, diferencia…): no son puestos
        if (!puesto) { faltantes.push({ nombre: tp, seccionId: seccionId ?? null }); if (valores.some(Boolean)) sinPuesto.push(tp); continue; }
        usados.add(puesto.id);
        filas.push({ puesto, textoPuesto: tp, valores });
    }

    let novedades: NovedadPegada[] | null = null;
    if (cNov > cPuesto) {
        novedades = [];
        for (let r = rNov + 1; r < tabla.length; r++) {
            const t = tabla[r][cNov] || '';
            if (t) novedades.push({ texto: t, observacion: tabla[r][cNov + 1] || '' });
        }
    }
    // Columnas con datos (las vacías, p. ej. una línea que no trabaja, no se asignan a un turno por defecto)
    const conDatos = cTurnos.map((_, k) => todas.some(v => !!v[k]));
    return { columnas: cTurnos.map(c => enc[c]), conDatos, filas, sinPuesto, faltantes, novedades };
}

// ---------------------------------------------------------------------------
// Aplicar: solo cambia las celdas distintas; las de puestos que no se pegaron quedan igual
// ---------------------------------------------------------------------------

export interface CambioCelda { puesto: Puesto; turno: Turno; actual: Asignacion | null; nuevo: { estado: EstadoCelda; empleadoId: number | null; nuevo: boolean } | null }
export interface CambioNovedad { quitar: Novedad[]; agregar: { empleadoId: number; observacion: string }[]; editar: { n: Novedad; observacion: string }[] }

export async function aplicarPegado(plantaId: number, celdas: CambioCelda[], nov: CambioNovedad | null, email?: string) {
    const ahora = momentoCambio();   // desde cuándo rigen los cambios
    const quitar = celdas.filter(c => c.actual).map(c => c.actual!.id);
    if (quitar.length) {
        const { error } = await supabase.from('esquema_asignaciones').update({ activo: false, updated_at: ahora, usuario_email: email || null }).in('id', quitar);
        if (error) throw new Error(error.message);
    }
    const nuevas = celdas.filter(c => c.nuevo).map(c => ({
        puesto_id: c.puesto.id, turno_id: c.turno.id, estado: c.nuevo!.estado,
        empleado_id: c.nuevo!.estado === 'ocupado' ? c.nuevo!.empleadoId : null,
        nuevo: c.nuevo!.estado === 'ocupado' && c.nuevo!.nuevo, created_at: ahora, usuario_email: email || null
    }));
    if (nuevas.length) {
        const { error } = await supabase.from('esquema_asignaciones').insert(nuevas);
        if (error) throw new Error(error.message);
    }
    if (nov) {
        if (nov.quitar.length) {
            const { error } = await supabase.from('esquema_novedades').update({ activo: false, updated_at: ahora, usuario_email: email || null }).in('id', nov.quitar.map(n => n.id));
            if (error) throw new Error(error.message);
        }
        for (const e of nov.editar) {
            const { error } = await supabase.from('esquema_novedades').update({ observacion: e.observacion || null, updated_at: new Date().toISOString(), usuario_email: email || null }).eq('id', e.n.id);
            if (error) throw new Error(error.message);
        }
        if (nov.agregar.length) {
            const { error } = await supabase.from('esquema_novedades').insert(nov.agregar.map(a => ({ planta_id: plantaId, empleado_id: a.empleadoId, observacion: a.observacion || null, cuenta_fte: true, created_at: ahora, usuario_email: email || null })));
            if (error) throw new Error(error.message);
        }
    }
    await cerrarPendientes(plantaId, ahora, celdas.map(c => ({ puesto_id: c.puesto.id, turno_id: c.turno.id })),
        [...celdas.flatMap(c => [c.actual?.empleado_id, c.nuevo?.empleadoId]), ...(nov ? [...nov.quitar.map(n => n.empleado_id), ...nov.agregar.map(a => a.empleadoId)] : [])]);
    const detalle = `Actualizó desde Excel (copiar y pegar): ${celdas.length} celdas${nov ? `, novedades +${nov.agregar.length} −${nov.quitar.length} ✎${nov.editar.length}` : ''}`;
    await supabase.from('esquema_historial').insert({ planta_id: plantaId, accion: 'pegar_excel', detalle, usuario_email: email || null });
}

// Crea los turnos y puestos que faltan (plantas nuevas como FV o RTM, o puestos nuevos del Excel)
export async function crearFaltantes(plantaId: number, esq: Esquema, turnos: string[], puestos: Pegado['faltantes'], email?: string) {
    if (turnos.length) {
        const base = Math.max(0, ...esq.turnos.map(t => t.orden));
        const { error } = await supabase.from('esquema_turnos').insert(turnos.map((h, i) => ({
            planta_id: plantaId, nombre: `Turno ${esq.turnos.length + i + 1}`,
            // El horario solo se toma si el encabezado lo trae (no "Nombre" ni "Personal")
            horario: esEncabezadoTurno(h) ? h.replace(/^turno\s*/i, '').trim() || null : null, orden: base + i + 1
        })));
        if (error) throw new Error(error.message);
    }
    if (puestos.length) {
        const ordenDe = new Map<number | null, number>();
        const { error } = await supabase.from('esquema_puestos').insert(puestos.map(p => {
            const o = (ordenDe.get(p.seccionId) ?? Math.max(0, ...esq.puestos.filter(x => x.seccion_id === p.seccionId).map(x => x.orden))) + 1;
            ordenDe.set(p.seccionId, o);
            return { planta_id: plantaId, seccion_id: p.seccionId, nombre: p.nombre.replace(/\s+/g, ' ').trim(), orden: o };
        }));
        if (error) throw new Error(error.message);
    }
    await supabase.from('esquema_historial').insert({ planta_id: plantaId, accion: 'estructura', detalle: `Creó desde Excel: ${turnos.length} turnos y ${puestos.length} puestos`, usuario_email: email || null });
}
