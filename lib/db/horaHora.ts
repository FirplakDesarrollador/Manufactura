import { createClient } from "@/lib/supabase/client";
import { EvaluacionHoraHora } from "@/lib/store";

const TABLE = "Hora_Hora";

// Map app model → DB columns
function toDbRow(ev: EvaluacionHoraHora) {
    // Combine compromiso into comentario_general if present to preserve data in Supabase without schema errors
    const comentarioCompleto = ev.compromiso && ev.compromiso.trim() !== ""
        ? `${ev.comentarioGeneral || ""}\n\n[Compromiso / Retroalimentación]: ${ev.compromiso}`.trim()
        : (ev.comentarioGeneral || "");

    return {
        id: ev.id,
        fecha: ev.fecha,
        turno: ev.turno || "",
        planta: ev.planta || "",
        linea: ev.linea || "",
        puesto: ev.puesto || "",
        supervisor: ev.supervisor || "",
        // Operación hecha por dos personas (FV acabado/ensamble): se guardan las dos en Operario, "A y B"
        operario: [ev.operario, ev.operario2].map(n => (n || "").trim()).filter(Boolean).join(" y "),
        creado_por: ev.realizadoPor || ev.creadoPor || "",
        creado_por_email: ev.creadoPorEmail || "",
        tiempo_ciclo_teorico: ev.tiempoCicloTeorico,
        tipo_producto: ev.tipoProducto || null,
        descripcion_producto: ev.descripcionProducto || null,
        tiempo_inicio: ev.tiempoInicio,
        tiempo_fin: ev.tiempoFin,
        tiempo_total: ev.tiempoTotal,
        ciclos_totales: Math.round(ev.ciclosTotales || 0),
        tiempo_promedio: ev.tiempoPromedio,
        piezas_teoricas: Math.round(ev.piezasTeoricas || 0),
        piezas_reales: Math.round(ev.piezasReales || 0),
        rendimiento: ev.rendimiento,
        piezas_totales_calidad: Math.round(ev.piezasTotalesCalidad || 0),
        piezas_buenas: Math.round(ev.piezasBuenas || 0),
        piezas_defectuosas: Math.round(ev.piezasDefectuosas || 0),
        calidad: ev.calidad,
        hdt_cumple: ev.hdtCumple,
        hdt_comentario: ev.hdtComentario || "",
        desperdicios: ev.desperdicios || [],
        comentario_general: comentarioCompleto,
        // Sin firma cargada (listas del Historial): no se envía, para no borrar la guardada
        ...(ev.firmaOperario === undefined ? {} : { firma_operario: ev.firmaOperario || "" }),
        estado_global: ev.estadoGlobal,
        ciclos: ev.ciclos || [],
    };
}

// Map DB row → app model
function fromDbRow(row: any): EvaluacionHoraHora {
    let comentarioGeneral = row.comentario_general || "";
    let compromiso = row.compromiso || row.retroalimentacion || "";

    // Parse compromise back if embedded in comentario_general
    if (comentarioGeneral.includes("\n\n[Compromiso / Retroalimentación]: ")) {
        const parts = comentarioGeneral.split("\n\n[Compromiso / Retroalimentación]: ");
        comentarioGeneral = parts[0];
        compromiso = parts[1] || "";
    } else if (comentarioGeneral.includes("[Compromiso / Retroalimentación]: ")) {
        const parts = comentarioGeneral.split("[Compromiso / Retroalimentación]: ");
        comentarioGeneral = parts[0].trim();
        compromiso = parts[1] || "";
    }

    return {
        id: row.id,
        consecutivo: row.consecutivo,
        fecha: row.fecha,
        turno: row.turno,
        planta: row.planta,
        linea: row.linea,
        puesto: row.puesto,
        supervisor: row.supervisor,
        operario: row.operario,
        creadoPor: row.creado_por,
        creadoPorEmail: row.creado_por_email,
        realizadoPor: row.realizado_por || row.creado_por || "",
        compromiso: compromiso,
        tiempoCicloTeorico: Number(row.tiempo_ciclo_teorico),
        tipoProducto: row.tipo_producto || "",
        descripcionProducto: row.descripcion_producto || "",
        tiempoInicio: Number(row.tiempo_inicio),
        tiempoFin: row.tiempo_fin ? Number(row.tiempo_fin) : null,
        tiempoTotal: Number(row.tiempo_total),
        ciclosTotales: row.ciclos_totales,
        tiempoPromedio: Number(row.tiempo_promedio),
        piezasTeoricas: row.piezas_teoricas,
        piezasReales: row.piezas_reales,
        rendimiento: Number(row.rendimiento),
        piezasTotalesCalidad: row.piezas_totales_calidad,
        piezasBuenas: row.piezas_buenas,
        piezasDefectuosas: row.piezas_defectuosas,
        calidad: Number(row.calidad),
        hdtCumple: row.hdt_cumple,
        hdtComentario: row.hdt_comentario,
        desperdicios: row.desperdicios || [],
        comentarioGeneral: comentarioGeneral,
        firmaOperario: row.firma_operario,
        estadoGlobal: row.estado_global,
        ciclos: row.ciclos || [],
    };
}

// Mientras no se ejecute hora_hora_tipo_producto.sql, las columnas nuevas no existen: se guarda sin ellas
// y el tipo y la descripción quedan al inicio del comentario para no perderlos.
const COLS_NUEVAS = /tipo_producto|descripcion_producto/;
function sinColumnasNuevas(row: ReturnType<typeof toDbRow>) {
    const { tipo_producto, descripcion_producto, ...resto } = row;
    const etiqueta = [tipo_producto, descripcion_producto].filter(Boolean).join(" · ");
    return etiqueta ? { ...resto, comentario_general: `[Bañera: ${etiqueta}] ${String(resto.comentario_general || "").replace(/^\[Bañera: [^\]]*\]\s*/, "")}`.trim() } : resto;
}

// ─── CRUD Operations ─────────────────────────────────────────────

export async function insertEvaluacion(ev: EvaluacionHoraHora) {
    const supabase = createClient();
    let { data, error } = await supabase
        .from(TABLE)
        .insert(toDbRow(ev))
        .select("consecutivo")
        .single();
    if (error && COLS_NUEVAS.test(error.message)) {
        ({ data, error } = await supabase.from(TABLE).insert(sinColumnasNuevas(toDbRow(ev))).select("consecutivo").single());
    }
    if (error) throw error;
    return data?.consecutivo as number;
}

// Columnas de las listas (Historial, Indicadores): todas menos la firma. La firma es una imagen de decenas de KB por
// registro; traerla de todos hacía la descarga tan pesada que en el celular con datos fallaba ("Failed to fetch").
const COLUMNAS_LISTA = "id,consecutivo,created_at,updated_at,fecha,turno,planta,linea,puesto,supervisor,operario,creado_por,creado_por_email,"
    + "tiempo_ciclo_teorico,tiempo_inicio,tiempo_fin,tiempo_total,ciclos_totales,tiempo_promedio,piezas_teoricas,piezas_reales,rendimiento,"
    + "piezas_totales_calidad,piezas_buenas,piezas_defectuosas,calidad,hdt_cumple,hdt_comentario,desperdicios,comentario_general,estado_global,ciclos";
let columnasNuevasExisten = true;

// Firma de un registro (se pide al abrir su detalle)
export async function fetchFirma(id: string): Promise<string> {
    const { data, error } = await createClient().from(TABLE).select("firma_operario").eq("id", id).maybeSingle();
    if (error) throw error;
    return (data?.firma_operario as string) || "";
}

export async function fetchEvaluaciones(): Promise<EvaluacionHoraHora[]> {
    // Por páginas: Supabase entrega máximo 1000 filas por consulta y los registros más viejos no aparecían
    const supabase = createClient();
    const PAGINA = 1000;
    const filas: any[] = [];
    for (let desde = 0; ; desde += PAGINA) {
        const consultar = () => supabase
            .from(TABLE)
            .select(columnasNuevasExisten ? `${COLUMNAS_LISTA},tipo_producto,descripcion_producto` : COLUMNAS_LISTA)
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .range(desde, desde + PAGINA - 1);
        let { data, error } = await consultar();
        // Sin hora_hora_tipo_producto.sql las columnas del tipo de bañera no existen: se consulta sin ellas
        if (error && columnasNuevasExisten && COLS_NUEVAS.test(error.message)) {
            columnasNuevasExisten = false;
            ({ data, error } = await consultar());
        }
        if (error) throw error;
        filas.push(...(data || []));
        if (!data || data.length < PAGINA) break;
    }
    return filas.map(fromDbRow);
}

// Libera espacio del equipo: borra de la copia local (historialHoraHora) los registros que ya están en la base.
// Antes se copiaba cada Hora a Hora con su firma y el almacenamiento del navegador se llenaba.
// Solo borra lo confirmado en la base; lo pendiente por subir se conserva.
export async function limpiarCopiasSubidas(): Promise<number> {
    let locales: { id?: string }[] = [];
    try { locales = JSON.parse(localStorage.getItem("historialHoraHora") || "[]"); } catch { return 0; }
    if (!Array.isArray(locales) || locales.length === 0) return 0;
    const ids = locales.map(l => l?.id).filter((x): x is string => !!x);
    const supabase = createClient();
    const enBase = new Set<string>();
    for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await supabase.from(TABLE).select("id").in("id", ids.slice(i, i + 200));
        if (error) throw error;
        (data || []).forEach((r: { id: string }) => enBase.add(r.id));
    }
    const pendientes = locales.filter(l => l?.id && !enBase.has(l.id));
    if (pendientes.length === locales.length) return 0;
    try { localStorage.setItem("historialHoraHora", JSON.stringify(pendientes)); } catch { /* sin acceso */ }
    return locales.length - pendientes.length;
}

export async function updateEvaluacion(ev: EvaluacionHoraHora) {
    const supabase = createClient();
    let { error } = await supabase
        .from(TABLE)
        .update(toDbRow(ev))
        .eq("id", ev.id);
    if (error && COLS_NUEVAS.test(error.message)) {
        ({ error } = await supabase.from(TABLE).update(sinColumnasNuevas(toDbRow(ev))).eq("id", ev.id));
    }
    if (error) throw error;
}

export async function deleteEvaluacion(id: string) {
    const supabase = createClient();
    const { error } = await supabase
        .from(TABLE)
        .delete()
        .eq("id", id);
    if (error) throw error;
}
