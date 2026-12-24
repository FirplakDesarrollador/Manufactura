import type { SupabaseClient } from '@supabase/supabase-js';
import type { CamposAusentismoTH } from './ausentismosTH';
import { jornadaMs, type DotacionMs } from './dotacionMs';
import { conTamanoCorregido } from '@/lib/tamanoProducto';
import { calcularResumen, fetchCatalogoDefectosMs, fetchMsReportes, normalizarPiezas } from '@/lib/calidad/msCalidad';
import { supabaseTH } from '@/lib/mtto-autonomo/supabaseTH';

// Informe final de turno MS (Mármol Sintético): reemplaza el mensaje de cierre que los supervisores enviaban por WhatsApp.
// Lo que ya existe en Control de Piso y en Calidad MS se jala solo; el supervisor diligencia el resto.

// Colores "normales" del día: lo demás (granitos, negro, grises…) se cuenta como Colores en el informe
const COLORES_BASE = ['BLANCO', 'NATURAL', 'MARFIL'];
const TAMANOS = ['Pequena', 'Mediana', 'Grande'];

// Defectos que se reportan en el bloque RRC, en el orden del informe. Se buscan en ms_defectos por palabras clave
// (sin número, tildes ni mayúsculas) para no depender del texto exacto del catálogo.
// Las claves se prueban en orden (de la más específica a la más general) y se usa la primera que encuentre algo:
// así "despique" no suma los otros despiques (ruteadora, flauta, línea…).
// El catálogo tiene errores de digitación (ej. "manipualción"), por eso se busca por fragmentos y no por el nombre exacto.
export const RRC_MS: { nombre: string; claves: string[] }[] = [
    { nombre: 'Masa en gelcoat', claves: ['masa en gelcoat', 'masa en gel'] },
    { nombre: 'Gelcoat desmoldado', claves: ['gelcoat desmoldado', 'gel desmoldado'] },
    { nombre: 'Despique por mala manipulación', claves: ['mala manip'] },
    { nombre: 'Pintura chorreada', claves: ['pintura chorread', 'chorread'] },
    { nombre: 'Rajado al desmoldar', claves: ['rajada al desmold', 'rajado al desmold'] },  // sin "rajad" suelto: no suma pegada al molde, gelcoat rajado ni contramolde
    { nombre: 'Pintura sin catalizador', claves: ['sin catalizador', 'catalizador'] },
    { nombre: 'Burbuja de aire en el acabado', claves: ['burbuja de aire en el acabado', 'burbuja de aire', 'burbuja'] }
];

export interface ConteoDefecto { nombre: string; cantidad: number; fuentes?: string[] } // fuentes: defectos de ms_defectos contados

export interface DatosAutoMs {
    entregado?: EntregadoMs | null; // informes anteriores al 16/12/2026 no lo traen
    errorEntregado?: string;
    pintura: { total: number; l1: number; l2: number; l3: number };
    colores: number;
    desgelcadas: number;               // piezas pintadas ese día que quedaron en estado Desgelcada
    coloresDetalle: ConteoDefecto[];
    vaciado: { total: number; pequenas: number; medianas: number; grandes: number; sinTamano?: ConteoDefecto[] }; // sinTamano: productos sin tamaño (ej. "No aplica")
    calidad: number | null;            // % IFI del día (mismo cálculo de Calidad MS)
    revisadas: number;                 // piezas revisadas en inspección
    rrc: ConteoDefecto[];              // los 8 defectos del informe
    otrosDefectos: ConteoDefecto[];    // defectos del día que no están en el bloque RRC (solo informativo)
    topDefectos?: ConteoDefecto[];     // los 3 defectos con más piezas del día (sugerencia de paro por no calidad)
    errorCalidad?: string;
}

export interface FilaAusentismo extends CamposAusentismoTH { nombre: string; motivo: string }
// familia: Funcional, Inducido, Explotación o Avería (solo en los paros reflejados: cuenta en las pérdidas de productividad)
export interface FilaParo { minutos: string; causa: string; familia?: string }

export interface ManualMs {
    ausentismos: FilaAusentismo[];
    programado: string;
    cnc: string;
    adm: string;
    ultracaster: string;
    acabado: string;
    kilos: string;
    metaKilos: string;
    parosPintura: FilaParo[];
    parosVaciado: FilaParo[];
    parosPulido: FilaParo[];
    parosAcabado: FilaParo[];
    reflejados: FilaParo[];
    reparacion: string;
    desgelcadas: string;
    mesones: string;
    mesaTrabajo: string;
    barras: string;
    linea: string;
    lineaBuffer: string;
    pulido: string;
    automantenimiento: string;
    // Piezas que quedan en empaque al cierre (sin entregar en Control de Piso) y las que quedaron el día anterior
    empPequenas: string;
    empMesones: string;
    empMesasBarras: string;
    empOtrasGrandes: string;
    antPequenas: string;
    antMesones: string;
    antMesasBarras: string;
    antOtrasGrandes: string;
    dotacion?: DotacionMs;   // personal del Esquema de Personal y meta del día (se guarda con el informe)
}

// Paros reales por proceso: Pintura, Vaciado, Pulido y Acabado. Alimentación y alistamiento no se reportan.
export type ListaParoReal = 'parosPintura' | 'parosVaciado' | 'parosPulido' | 'parosAcabado';
export const PROCESOS_PARO_REAL: { lista: ListaParoReal; nombre: string; proceso: string }[] = [
    { lista: 'parosPintura', nombre: 'Pintura', proceso: 'PINTURA' },
    { lista: 'parosVaciado', nombre: 'Vaciado', proceso: 'VACIADO' },
    { lista: 'parosPulido', nombre: 'Pulido', proceso: 'PULIDO' },
    { lista: 'parosAcabado', nombre: 'Acabado', proceso: 'ACABADO' }
];
export const esAlimentacionOAlistamiento = (causa: string) => /^(alimentaci|alistamiento)/i.test(causa.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim());
// Informes guardados antes del 13/12/2026 traían alimentación y alistamiento: se quitan al abrirlos
export const sinParosNoReportados = (m: ManualMs): ManualMs => ({
    ...m,
    ...Object.fromEntries(PROCESOS_PARO_REAL.map(({ lista }) => [lista, (m[lista] || []).filter(p => !esAlimentacionOAlistamiento(p.causa))]))
});

export const manualVacio = (): ManualMs => ({
    ausentismos: [],
    programado: '', cnc: '', adm: '', ultracaster: '', acabado: '', kilos: '', metaKilos: '',
    parosPintura: [], parosVaciado: [], parosPulido: [], parosAcabado: [], reflejados: [],
    reparacion: '', desgelcadas: '', mesones: '', mesaTrabajo: '', barras: '', linea: '', lineaBuffer: '', pulido: '', automantenimiento: '',
    empPequenas: '', empMesones: '', empMesasBarras: '', empOtrasGrandes: '', antPequenas: '', antMesones: '', antMesasBarras: '', antOtrasGrandes: ''
});

// Piezas empacadas (16/12/2026): se hicieron hoy pero se entregan en Control de Piso al día siguiente.
// Suman en las piezas y kilos de hoy, y se restan de los del día siguiente (ahí ya salen como entregadas).
export const TIPOS_EMPAQUE = [
    { hoy: 'empPequenas', ayer: 'antPequenas', nombre: 'Piezas pequeñas', kg: 10 },
    { hoy: 'empMesones', ayer: 'antMesones', nombre: 'Mesones', kg: 25 },
    { hoy: 'empMesasBarras', ayer: 'antMesasBarras', nombre: 'Mesas-barras', kg: 20 },
    { hoy: 'empOtrasGrandes', ayer: 'antOtrasGrandes', nombre: 'Otras grandes', kg: 25 }   // suman en piezas y kilos, pero no cuentan como mesones
] as const;

export interface TotalEmpaque { piezas: number; kilos: number; vacio: boolean }
export function totalEmpaque(m: Partial<ManualMs>, cual: 'hoy' | 'ayer'): TotalEmpaque {
    const t: TotalEmpaque = { piezas: 0, kilos: 0, vacio: true };
    for (const x of TIPOS_EMPAQUE) {
        const v = num(m[x[cual]] ?? '');
        if (v == null) continue;
        t.vacio = false;
        t.piezas += v;
        t.kilos += v * x.kg;
    }
    return t;
}
// Último informe anterior a la fecha: lo que dejó en empaque es lo que se descuenta hoy
export const informeAnteriorMs = (informes: InformeMsGuardado[], fecha: string) =>
    informes.filter(i => i.fecha < fecha).sort((x, y) => y.fecha.localeCompare(x.fecha) || y.updated_at.localeCompare(x.updated_at))[0] || null;

const conEmpaque = (valor: string, hoy: number, ayer: number) => {
    const v = num(valor);
    return v == null ? null : Math.round((v + hoy - ayer) * 10) / 10;
};
// Piezas y kilos del día: lo entregado en Control de Piso + lo que queda en empaque − lo que quedó el día anterior
export const piezasDelDia = (m: ManualMs) => conEmpaque(m.acabado, totalEmpaque(m, 'hoy').piezas, totalEmpaque(m, 'ayer').piezas);
export const kilosDelDia = (m: ManualMs) => conEmpaque(m.kilos, totalEmpaque(m, 'hoy').kilos, totalEmpaque(m, 'ayer').kilos);

// Tiempo a reflejar = columna "TIEMPO A REPORTAR" de BD_MS en el Excel "Nivel de productividad":
//   (KG OBJETIVO DIA − Kg entregados al CEDI) × (TIEMPO_REAL_PRODUCCION ÷ KG OBJETIVO DIA)
// KG OBJETIVO DIA = OBJ PIEZAS × 10,5 (meta del día en kilos) y TIEMPO_REAL_PRODUCCION = 559 min (L-V) o 400 (sábado).
// Los paros reflejados reparten ese tiempo (FUNCIONAL + INDUCIDO + EXPLOTACIÓN + AVERÍA = tiempo a reportar): se permite pasarse hasta 5 min
export const TOLERANCIA_REFLEJADOS_MIN = 5;

export function tiempoAReportarMs(kgObjetivoDia: number | null | undefined, kgCedi: number | null, tiempoReal: number | null | undefined): number | null {
    if (kgObjetivoDia == null || kgCedi == null || tiempoReal == null || kgObjetivoDia <= 0) return null;
    return Math.max(0, Math.round((kgObjetivoDia - kgCedi) * (tiempoReal / kgObjetivoDia)));
}

export const MOTIVOS_AUSENTISMO = ['Incapacitado', 'Cita médica', 'Se dirige a la EPS', 'Permiso', 'Calamidad doméstica', 'Vacaciones', 'Licencia', 'No se presentó', 'No se ha reportado - no responde'];
// Los 5 paros que más se repiten en MS (histórico de paros por familia / modo de pérdida)
// Personal activo de Mármol Sintético (base de Talento Humano), para la lista de ausentismos
export async function cargarPersonasMs(): Promise<string[]> {
    const { data, error } = await supabaseTH
        .from('empleados')
        .select('nombreCompleto')
        .eq('activo', true)
        .eq('planta', 'Marmol sintetico')
        .order('nombreCompleto', { ascending: true });
    if (error) throw error;
    return [...new Set((data || []).map(e => (e.nombreCompleto || '').trim()).filter(Boolean))];
}

// Paro reflejado por ausentismo: 10,06 min por persona ausente, máximo 60 min
export const MIN_PARO_POR_AUSENTE = 10.06;
export const MAX_PARO_AUSENTISMO_MIN = 60;
export const personasAusentes = (m: ManualMs) => m.ausentismos.filter(x => x.nombre.trim()).length;
export const minutosParoAusentismo = (personas: number) => Math.min(MAX_PARO_AUSENTISMO_MIN, Math.round(personas * MIN_PARO_POR_AUSENTE));

// Sugerencias de paros reflejados: avería, lavado de Ultracaster, ausentismo con las personas reportadas y no calidad con el top 3 de defectos
export function causasReflejadoMs(m: ManualMs, a: DatosAutoMs | null): string[] {
    const ausentes = personasAusentes(m);
    const top = (a?.topDefectos || []).filter(d => d.cantidad > 0);
    return [
        'Lavado de máquina Ultracaster',
        ausentes ? `Ausentismo de ${ausentes} ${ausentes === 1 ? 'persona' : 'personas'}` : 'Ausentismo de personas',
        'Operación en formación',
        top.length ? `No calidad por ${top.map(d => `${d.nombre.toLowerCase()} (${d.cantidad})`).join(', ')}` : 'No calidad por'
    ];
}

export const CAUSAS_PARO_MS = ['Lavado de máquina Ultracaster', 'Ausentismo de personas', 'Piezas con no calidad'];

export interface InformeMsGuardado {
    id: number;
    fecha: string;
    usuario_email: string | null;
    datos: { manual?: Partial<ManualMs>; auto?: DatosAutoMs } | null;
    texto: string | null;
    updated_at: string;
}

const normalizar = (s: string) =>
    s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^\s*\d+\s*[.)-]\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase();

const diaSiguiente = (fecha: string) => {
    const d = new Date(`${fecha}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
};

// Control de Piso guarda las fechas en hora local de Colombia sin zona: el día va de 00:00 a 00:00
async function filasDelDia<T>(client: SupabaseClient, columnaFecha: string, columnas: string, fecha: string): Promise<T[]> {
    const filas: T[] = [];
    const PAGINA = 1000;
    for (let desde = 0; ; desde += PAGINA) {
        const { data, error } = await client
            .from('query_trazabilidad_ms')
            .select(columnas)
            .gte(columnaFecha, fecha)
            .lt(columnaFecha, diaSiguiente(fecha))
            .order('id', { ascending: true })
            .range(desde, desde + PAGINA - 1);
        if (error) throw error;
        filas.push(...((data as unknown as T[]) || []));
        if (!data || data.length < PAGINA) break;
    }
    return filas;
}

// Entregado en Control de Piso en el día (hora de Colombia): piezas digitadas, que pasan a Tránsito y luego a CEDI.
// digitado_fecha se guarda en UTC. Se filtra el estado porque una pieza devuelta a otro proceso conserva la fecha.
// mesones, mesas de trabajo y barras: desde el 16/12/2026, según el nombre del producto (informes anteriores no los traen)
export interface EntregadoMs { piezas: number; kilos: number; sinPeso: number; mesones?: number; mesas?: number; barras?: number }
export async function cargarEntregadoMs(client: SupabaseClient, fecha: string): Promise<EntregadoMs> {
    const desde = `${fecha}T05:00:00`, hasta = `${diaSiguiente(fecha)}T05:00:00`;
    const t = { piezas: 0, kilos: 0, sinPeso: 0, mesones: 0, mesas: 0, barras: 0 };
    const PAGINA = 1000;
    for (let i = 0; ; i += PAGINA) {
        const { data, error } = await client
            .from('query_trazabilidad_ms')
            .select('id, kilos_vaciados, producto_descripcion')
            .gte('digitado_fecha', desde)
            .lt('digitado_fecha', hasta)
            .in('estado', ['Transito', 'Cedi'])
            .order('id', { ascending: true })
            .range(i, i + PAGINA - 1);
        if (error) throw error;
        for (const r of (data || []) as { kilos_vaciados: number | string | null; producto_descripcion: string | null }[]) {
            const kg = Number(r.kilos_vaciados) || 0;
            t.piezas++;
            t.kilos += kg;
            if (!kg) t.sinPeso++;
            const nombre = normalizar(r.producto_descripcion || '');
            if (nombre.startsWith('meson')) t.mesones++;
            else if (nombre.startsWith('mesa')) t.mesas++;
            else if (nombre.startsWith('barra')) t.barras++;
        }
        if (!data || data.length < PAGINA) break;
    }
    t.kilos = Math.round(t.kilos * 10) / 10;
    return t;
}

export async function cargarDatosAutoMs(client: SupabaseClient, fecha: string): Promise<DatosAutoMs> {
    type FilaPintura = { pintura_linea: string | null; producto_color: string | null; estado: string | null };
    type FilaVaciado = { producto_tamano: string | null; producto_descripcion: string | null };
    const [pintadas, vaciadasSap] = await Promise.all([
        filasDelDia<FilaPintura>(client, 'pintura_fecha', 'id, pintura_linea, producto_color, estado', fecha),
        filasDelDia<FilaVaciado>(client, 'vaciado_fecha', 'id, producto_tamano, producto_descripcion', fecha)
    ]);

    // Tamaño corregido para productos que SAP envía como 'No aplica' (lib/tamanoProducto)
    const vaciadas = vaciadasSap.map(conTamanoCorregido);

    const coloresMap = new Map<string, number>();
    pintadas.forEach(r => {
        const color = String(r.producto_color || '').trim().toUpperCase();
        if (color && !COLORES_BASE.includes(color)) coloresMap.set(color, (coloresMap.get(color) || 0) + 1);
    });
    const coloresDetalle = [...coloresMap.entries()].map(([nombre, cantidad]) => ({ nombre, cantidad })).sort((a, b) => b.cantidad - a.cantidad);
    const contar = <F,>(arr: F[], f: (r: F) => boolean) => arr.filter(f).length;
    const agrupar = (nombres: string[]): ConteoDefecto[] => {
        const m = new Map<string, number>();
        nombres.forEach(n => m.set(n, (m.get(n) || 0) + 1));
        return [...m.entries()].map(([nombre, cantidad]) => ({ nombre, cantidad }));
    };

    const datos: DatosAutoMs = {
        pintura: {
            total: pintadas.length,
            l1: contar(pintadas, r => r.pintura_linea === 'Linea 1'),
            l2: contar(pintadas, r => r.pintura_linea === 'Linea 2'),
            l3: contar(pintadas, r => r.pintura_linea === 'Linea 3')
        },
        colores: coloresDetalle.reduce((a, c) => a + c.cantidad, 0),
        // Control de Piso no guarda la fecha del desgelcado (Vaciado solo cambia el estado): se cuenta por el día de pintura
        desgelcadas: contar(pintadas, r => r.estado === 'Desgelcada'),
        coloresDetalle,
        vaciado: {
            total: vaciadas.length,
            pequenas: contar(vaciadas, r => r.producto_tamano === 'Pequena'),
            medianas: contar(vaciadas, r => r.producto_tamano === 'Mediana'),
            grandes: contar(vaciadas, r => r.producto_tamano === 'Grande'),
            // Piezas cuyo producto no tiene tamaño Pequeña/Mediana/Grande: se muestran para que la suma cuadre con el total
            sinTamano: agrupar(vaciadas.filter(r => !TAMANOS.includes(r.producto_tamano || '')).map(r => `${r.producto_descripcion || 'Producto sin nombre'} (${r.producto_tamano || 'sin tamaño'})`))
        },
        calidad: null,
        revisadas: 0,
        rrc: RRC_MS.map(d => ({ nombre: d.nombre, cantidad: 0 })),
        otrosDefectos: []
    };

    // Calidad MS: mismo cálculo de la app de Calidad (pieza buena = sin defectos o solo opaco), en el día de Colombia
    try {
        const desde = new Date(`${fecha}T00:00:00-05:00`).toISOString();
        const hasta = new Date(`${diaSiguiente(fecha)}T00:00:00-05:00`).toISOString();
        const [reportes, catalogo] = await Promise.all([
            fetchMsReportes(client, desde, hasta, 'id, created_at, producto_id, defecto, Reparacion'),
            fetchCatalogoDefectosMs(client)
        ]);
        const piezas = normalizarPiezas(reportes, catalogo);
        const resumen = calcularResumen(piezas);
        datos.revisadas = resumen.piezasRevisadas;
        datos.calidad = resumen.piezasRevisadas > 0 ? resumen.calidad : null;

        // Piezas por defecto (una pieza cuenta una vez por defecto)
        const porDefecto = new Map<string, number>();
        piezas.forEach(p => new Set(p.defectos.map(d => d.nombre)).forEach(n => porDefecto.set(n, (porDefecto.get(n) || 0) + 1)));

        // Defecto(s) del catálogo que corresponden a cada línea RRC: la primera clave (en orden) que encuentre algo
        const nombresCatalogo = [...new Set([...catalogo.values(), ...porDefecto.keys()])].filter(Boolean);
        const usados = new Set<string>();
        datos.rrc = RRC_MS.map(d => {
            let fuentes: string[] = [];
            for (const k of d.claves) {
                fuentes = nombresCatalogo.filter(n => normalizar(n).includes(k));
                if (fuentes.length) break;
            }
            fuentes.forEach(f => usados.add(f));
            const cantidad = piezas.filter(p => p.defectos.some(x => fuentes.includes(x.nombre))).length;
            return { nombre: d.nombre, cantidad, fuentes };
        });
        datos.otrosDefectos = [...porDefecto.entries()]
            .filter(([nombre]) => !usados.has(nombre) && normalizar(nombre) !== 'opaco')
            .map(([nombre, cantidad]) => ({ nombre, cantidad }))
            .sort((a, b) => b.cantidad - a.cantidad);
        datos.topDefectos = [...porDefecto.entries()]
            .filter(([nombre]) => normalizar(nombre) !== 'opaco')
            .map(([nombre, cantidad]) => ({ nombre: nombre.replace(/^\s*\d+\s*[.)-]\s*/, '').trim(), cantidad }))
            .sort((a, b) => b.cantidad - a.cantidad)
            .slice(0, 3);
    } catch (e: unknown) {
        datos.errorCalidad = (e as { message?: string })?.message || 'No se pudo leer Calidad MS';
    }

    // Acabado y kilos del informe: lo entregado ese día en Control de Piso
    try {
        datos.entregado = await cargarEntregadoMs(client, fecha);
    } catch (e: unknown) {
        datos.errorEntregado = (e as { message?: string })?.message || 'No se pudieron leer las piezas entregadas';
    }

    return datos;
}

// ---------------------------------------------------------------------------
// Texto del informe (mismo formato que se enviaba por WhatsApp)
// ---------------------------------------------------------------------------

const num = (s: string) => (s.trim() === '' || Number.isNaN(Number(s.replace(',', '.'))) ? null : Number(s.replace(',', '.')));

/** Piezas vaciadas en Ultracaster si no se escriben: total de vaciado de Control de Piso − las vaciadas con ADM */
export const ultracasterPorDefecto = (m: Pick<ManualMs, 'adm'>, a: DatosAutoMs | null): number | undefined =>
    a ? Math.max(0, a.vaciado.total - (num(m.adm) ?? 0)) : undefined;

// Mesones fabricados en el día, con la misma cuenta de las piezas: entregados + empacados hoy − empacados el día anterior.
// Desde esta fecha se llenan solos; los informes anteriores conservan los mesones tal como se escribieron.
export const INICIO_CUENTA_MESONES = '2026-12-16';
export function mesonesFabricados(e: EntregadoMs | null | undefined, m: Partial<ManualMs>) {
    if (e?.mesones == null) return null;
    const dif = (hoy?: string, ayer?: string) => (num(hoy ?? '') ?? 0) - (num(ayer ?? '') ?? 0);
    // Mesas y barras se empacan en un solo dato: la diferencia va a las mesas (casi todas lo son) y lo que no alcance, a las barras
    const mesas = (e.mesas ?? 0) + dif(m.empMesasBarras, m.antMesasBarras);
    return {
        mesones: Math.max(0, e.mesones + dif(m.empMesones, m.antMesones)),
        mesas: Math.max(0, mesas),
        barras: Math.max(0, (e.barras ?? 0) + Math.min(0, mesas))
    };
}
// Total: las mesas de trabajo y las barras también cuentan como mesones (columna Mesones de BD_MS)
export function totalMesones(m: Pick<ManualMs, 'mesones' | 'mesaTrabajo' | 'barras'>): number | null {
    const v = [m.mesones, m.mesaTrabajo, m.barras].map(x => num(x ?? ''));
    return v.every(x => x == null) ? null : v.reduce<number>((t, x) => t + (x ?? 0), 0);
}
const miles = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const deProgramado = (v: number | null, programado: number | null) => `${v == null ? '-' : miles(v)}${programado ? ` de ${miles(programado)}` : ''}`;
const paro = (p: FilaParo) => `-${p.minutos.trim() ? `${p.minutos.trim()} min ` : ''}${p.causa.trim()}`;
const conCausa = (arr: FilaParo[] | undefined) => (arr || []).filter(p => p.causa.trim() && !esAlimentacionOAlistamiento(p.causa));

export function construirTextoMs(fecha: string, m: ManualMs, a: DatosAutoMs | null): string {
    const prog = num(m.programado);
    const valor = (s: string) => (num(s) == null ? '-' : miles(num(s)!));
    const aus = m.ausentismos.filter(x => x.nombre.trim());
    const fechaTxt = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const l: string[] = [];

    l.push('*INFORME FINAL MS*', `_${fechaTxt}_`, '');
    l.push(`.AUSENTISMOS: ${String(aus.length).padStart(2, '0')}`);
    aus.forEach(x => l.push(`-${x.nombre.trim()}${x.motivo.trim() ? ` ${x.motivo.trim().toLowerCase()}` : ''}`));
    l.push('');
    if (m.dotacion) {
        const d = m.dotacion;
        l.push(`*PERSONAL ESQUEMA: ${d.totalEsquema}`, `*Meta del día: ${d.metaKilos != null ? `${miles(d.metaKilos)} kg · ` : ''}${miles(d.meta)} piezas`, '');
    }

    l.push(`*PINTURA: ${deProgramado(a?.pintura.total ?? null, prog)}`);
    l.push(`*Línea 1: ${a?.pintura.l1 ?? '-'}`, `*Línea 2: ${a?.pintura.l2 ?? '-'}`, `*Línea 3: ${a?.pintura.l3 ?? '-'}`, '');
    l.push(`*Colores: ${a?.colores ?? '-'}`, '');

    l.push(`*Vaciado: ${deProgramado(a?.vaciado.total ?? null, prog)}`);
    l.push(`*Pequeñas: ${a?.vaciado.pequenas ?? '-'}`, `*Medianas: ${a?.vaciado.medianas ?? '-'}`, `*Grandes: ${a?.vaciado.grandes ?? '-'}`);
    const sinTamano = (a?.vaciado.sinTamano || []).reduce((s, x) => s + x.cantidad, 0);
    if (sinTamano) l.push(`*Sin tamaño: ${sinTamano}`);
    l.push('');

    l.push(`*Piezas ruteadas CNC: ${valor(m.cnc)}`, `*Piezas vaciadas ADM: ${valor(m.adm)}`, `*Piezas vaciadas Ultracaster: ${m.ultracaster.trim() === '' && a ? miles(ultracasterPorDefecto(m, a)!) : valor(m.ultracaster)}`, '');

    l.push(`*Acabado: ${deProgramado(piezasDelDia(m), prog)}`);
    l.push(`*Calidad: ${a?.calidad == null ? '-' : `${Math.round(a.calidad)}%`}`);
    l.push(`*Kilos entregados CEDI: ${kilosDelDia(m) == null ? '-' : `${miles(kilosDelDia(m)!)} kg`}`, '');
    l.push(`*Piezas revisadas en inspección: ${a ? a.revisadas : '-'}`, '');

    l.push('*PAROS REALES:');
    const reales = PROCESOS_PARO_REAL.filter(({ lista }) => conCausa(m[lista]).length);
    if (!reales.length) l.push('-Sin paros reales', '');
    reales.forEach(({ lista, nombre }) => l.push(`-${nombre}`, ...conCausa(m[lista]).map(paro), ''));

    l.push('*REFLEJADOS:');
    const refl = conCausa(m.reflejados);
    l.push(...(refl.length ? refl.map(paro) : ['-Sin paros reflejados']), '');

    l.push('*RRC');
    (a?.rrc || RRC_MS.map(d => ({ nombre: d.nombre, cantidad: 0 }))).forEach(d => l.push(`*${d.nombre}: ${a ? d.cantidad : '-'}`));
    l.push('');

    l.push('*OTROS:');
    l.push(`*Piezas de reparación: ${valor(m.reparacion)}`, `*Piezas desgelcadas: ${m.desgelcadas.trim() === '' && a ? miles(a.desgelcadas ?? 0) : valor(m.desgelcadas)}`, `*Mesones: ${valor(m.mesones)}`,
        `*Mesa de trabajo: ${valor(m.mesaTrabajo)}`, `*Barras: ${valor(m.barras)}`, `*Total mesones: ${totalMesones(m) ?? '-'}`, '');
    l.push(`*Línea: ${valor(m.linea)}`, `*Línea buffer: ${valor(m.lineaBuffer)}`, `*Pulido: ${valor(m.pulido)}`);

    const hoy = totalEmpaque(m, 'hoy');
    if (!hoy.vacio) {
        l.push('', '*PIEZAS EMPACADAS (se entregan mañana):');
        TIPOS_EMPAQUE.forEach(x => l.push(`*${x.nombre}: ${valor(m[x.hoy] ?? '')}`));
        l.push(`*Total piezas empacadas: ${miles(hoy.piezas)} pz · ${miles(hoy.kilos)} kg`);
    }

    return l.join('\n');
}

// ---------------------------------------------------------------------------
// Texto para el Excel "Nivel de productividad" (hojas BD_MS y BD_PAROS): se pega en Claude para Excel,
// por eso usa los nombres exactos de las columnas y va separado por tabulaciones
// ---------------------------------------------------------------------------

export function construirTextoExcelMs(fecha: string, m: ManualMs, a: DatosAutoMs | null): string {
    const [y, mes, d] = fecha.split('-').map(Number);
    const dia = `${mes}/${d}/${y}`; // mismo formato de la columna Dia / FECHA del Excel
    const n = (s: string) => (num(s) == null ? '' : String(num(s)));
    const ultracaster = m.ultracaster.trim() === '' && a ? String(ultracasterPorDefecto(m, a)) : n(m.ultracaster);
    const desgelcadas = m.desgelcadas.trim() === '' && a ? String(a.desgelcadas ?? 0) : n(m.desgelcadas);
    const aus = m.ausentismos.filter(x => x.nombre.trim());
    const limpio = (s: string) => s.replace(/[\t\n]+/g, ' ').trim().toUpperCase();
    // Horario del día como en BD_MS: lunes a viernes 6:00 a 16:27 (alimentación 48, no producción 20); sábado 6:00 a 13:20 (20 y 20)
    const j = jornadaMs(fecha);

    const bdMs: [string, string][] = [
        ['Dia', dia],
        ['PLANTA', 'MS'],
        ['Hora_inicio_Produccion', j.inicio],
        ['Hora_fin_Produccion', j.fin],
        ['Tiempo_Alimentacion', String(j.alimentacion)],
        ['Tiempo_NO_Producion', String(j.noProduccion)],
        ...(m.dotacion ? m.dotacion.turnos.slice(0, 3).flatMap((t, i): [string, string][] => [[`TIEMPO_T${i + 1}`, String(t.minutos)], [`MO_TEORICA_MS_T${i + 1}`, String(t.personas)]]) : []),
        ['OBJ PIEZAS', n(m.programado)],
        ['AUSENTISMO_GENERAL', String(aus.length)],
        ['Real Pintura Linea 1', a ? String(a.pintura.l1) : ''],
        ['Real Pintura Linea 2', a ? String(a.pintura.l2) : ''],
        ['Real Pintura Linea 3', a ? String(a.pintura.l3) : ''],
        ['Real Vaciado', a ? String(a.vaciado.total) : ''],
        ['ADM', n(m.adm)],
        ['CNC Pulido', n(m.cnc)],
        ['Real Acabado', piezasDelDia(m) == null ? '' : String(piezasDelDia(m))],
        ['CALIDAD', a?.calidad == null ? '' : `${Math.round(a.calidad)}%`],
        ['Kg entregados al CEDI', kilosDelDia(m) == null ? '' : String(kilosDelDia(m))],
        ['Mesones', totalMesones(m) == null ? '' : String(totalMesones(m))],   // mesones + mesas de trabajo + barras
        ...(m.dotacion ? [['OBJ PHH', String(m.dotacion.objPhh)] as [string, string]] : [])
    ];

    const paros = [
        ...PROCESOS_PARO_REAL.flatMap(({ lista, proceso }) => conCausa(m[lista]).map(p => ({ proceso, p, tipo: 'REAL' }))),
        ...conCausa(m.reflejados).map(p => ({ proceso: '', p, tipo: 'REFLEJADO' }))
    ];

    const l: string[] = [];
    l.push(`Llena el informe MS del ${dia} en el Excel "Nivel de productividad" (hojas BD_MS y BD_PAROS) con los datos de abajo, siguiendo cómo se han llenado los días anteriores:`);
    l.push(
        '1. BD_MS: agrega una fila nueva para el día. Las columnas en gris son fórmulas: no escribas valores en ellas, cópiales la fórmula de la fila anterior.',
        m.dotacion
            ? '2. La mano de obra teórica (MO_TEORICA_MS_T1, T2, T3) y los tiempos (TIEMPO_T1, T2, T3) vienen en los datos: salen del Esquema de Personal (sin nuevos ni personas con novedad). OBJ PIEZAS ya está calculado con esos datos.'
            : '2. La mano de obra teórica (MO_TEORICA_MS_T1, T2, T3 y total) y las demás columnas de personas son las mismas durante toda la semana: tómalas de la fila anterior si es la misma semana. Si cambió la semana, pregúntame antes de llenarlas.',
        '3. TOTAL_PERSONAS y PRESENTISMO se calculan con el ausentismo del día, igual que en las filas anteriores.',
        '4. Horarios y tiempos vienen en los datos (el sábado es distinto: solo trabaja el T3). Las columnas que no vienen en los datos (OBJ PROD, OBJ TMP, OBJ FPPM…): usa los mismos valores de la fila anterior.',
        '5. BD_PAROS: una fila por cada paro. Si la FAMILIA viene en los datos, úsala tal cual; si no, y para MODO PERDIDA, EQUIPO, AREA RESPONSABLE y RESPONSABLE2, clasifícalos según cómo se han clasificado paros parecidos en el histórico. Antes de escribir, muéstrame una tabla con la clasificación sugerida de cada paro para revisarla.',
        '6. No modifiques filas de otros días.', ''
    );
    l.push('DATOS PARA BD_MS:');
    l.push(bdMs.map(c => c[0]).join('\t'), bdMs.map(c => c[1]).join('\t'), '');
    l.push('DATOS PARA BD_PAROS (falta clasificar MODO PERDIDA, EQUIPO, AREA RESPONSABLE y RESPONSABLE2, y la FAMILIA cuando venga vacía):');
    l.push(['FECHA', 'PLANTA', 'PROCESO', 'FAMILIA', 'DESCRIPCIÓN', 'TIEMPO TOTAL (MIN)', 'TIPO DE PARO'].join('\t'));
    paros.forEach(({ proceso, p, tipo }) => l.push([dia, 'MS', proceso, ((p as { familia?: string }).familia || '').toUpperCase(), limpio(p.causa), n(p.minutos), tipo].join('\t')));
    if (!paros.length) l.push('(sin paros)');
    l.push('');
    l.push('DATOS DE REFERENCIA (no tienen columna en BD_MS):');
    if (m.dotacion?.metaKilos != null) l.push(`KG OBJETIVO DIA\t${m.dotacion.metaKilos}`);
    if (m.dotacion?.tiempoReal != null && m.dotacion.metaKilos != null && kilosDelDia(m) != null) l.push(`TIEMPO A REPORTAR (min)\t${tiempoAReportarMs(m.dotacion.metaKilos, kilosDelDia(m), m.dotacion.tiempoReal)}`);
    l.push(`Piezas vaciadas Ultracaster\t${ultracaster}`, `Colores\t${a ? a.colores : ''}`, `Piezas revisadas en inspección\t${a ? a.revisadas : ''}`);
    l.push(`Ausentismos\t${aus.map(x => `${x.nombre.trim()}${x.motivo.trim() ? ` (${x.motivo.trim().toLowerCase()})` : ''}`).join('; ')}`);
    l.push(`Piezas de reparación\t${n(m.reparacion)}`, `Piezas desgelcadas\t${desgelcadas}`, `Mesa de trabajo\t${n(m.mesaTrabajo)}`, `Barras\t${n(m.barras)}`);
    l.push(`Línea\t${n(m.linea)}`, `Línea buffer\t${n(m.lineaBuffer)}`, `Pulido\t${n(m.pulido)}`);
    if (a) l.push(`RRC\t${a.rrc.map(r => `${r.nombre}: ${r.cantidad}`).join('; ')}`);

    // El mismo informe que antes llegaba por WhatsApp, como respaldo para Claude
    l.push('', 'INFORME DEL SUPERVISOR (formato WhatsApp):', construirTextoMs(fecha, m, a));

    return l.join('\n');
}

// ---------------------------------------------------------------------------
// Guardado (tabla informe_turno_ms, ver informe_turno_ms.sql). Nunca se borra: un informe por día que se actualiza.
// ---------------------------------------------------------------------------

const mensajeTabla = (e: { message?: string; code?: string }) =>
    /informe_turno_ms/.test(e?.message || '') && /(does not exist|schema cache|not find)/i.test(e?.message || '')
        ? 'Falta ejecutar informe_turno_ms.sql en Supabase para poder guardar.'
        : e?.message || 'No se pudo guardar el informe';

export async function cargarInformesMs(client: SupabaseClient): Promise<InformeMsGuardado[]> {
    const { data, error } = await client
        .from('informe_turno_ms')
        .select('id, fecha, usuario_email, datos, texto, updated_at')
        .eq('activo', true)
        .order('fecha', { ascending: false })
        .limit(60);
    if (error) throw new Error(mensajeTabla(error));
    return (data as InformeMsGuardado[]) || [];
}

// El mismo informe anterior, leído en el momento: otra persona pudo completar sus piezas empacadas con esta pantalla ya abierta
export async function cargarInformeAnteriorMs(client: SupabaseClient, fecha: string): Promise<InformeMsGuardado | null> {
    const { data, error } = await client
        .from('informe_turno_ms')
        .select('id, fecha, usuario_email, datos, texto, updated_at')
        .eq('activo', true)
        .lt('fecha', fecha)
        .order('fecha', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(1);
    if (error) throw new Error(mensajeTabla(error));
    return (data as InformeMsGuardado[])?.[0] || null;
}

export async function guardarInformeMs(
    client: SupabaseClient,
    info: { id?: number; fecha: string; manual: ManualMs; auto: DatosAutoMs | null; texto: string }
): Promise<number> {
    const { data: u } = await client.auth.getUser();
    const fila = {
        fecha: info.fecha,
        usuario_uuid: u?.user?.id ?? null,
        usuario_email: u?.user?.email ?? null,
        datos: { manual: info.manual, auto: info.auto },
        texto: info.texto,
        updated_at: new Date().toISOString()
    };
    if (info.id) {
        const { error } = await client.from('informe_turno_ms').update(fila).eq('id', info.id);
        if (error) throw new Error(mensajeTabla(error));
        return info.id;
    }
    const { data, error } = await client.from('informe_turno_ms').insert(fila).select('id').single();
    if (error) throw new Error(mensajeTabla(error));
    return (data as { id: number }).id;
}
