import { supabase } from '@/lib/supabase'
import { revisarEnBloque, type ResultadoEntrega } from '@/lib/revisionEntregaSap'

// Guarda la revisión de componentes para la entrega en public.revision_entrega_of (servidor).
// Si SAP falla para una OF que ya tenía revisión, se conserva la anterior y solo se anota el error.
// Existencia compartida (30/11/2026): la existencia de un componente en su bodega la comparten todas las OF abiertas
// que lo usan (de TODAS las plantas). Después de cada revisión se reparte por fecha de liberación en SAP (primero la
// más antigua; empate por número de OF): la OF a la que ya no le alcanza queda "faltante" aunque sola estuviera
// cubierta. Una OF a la que no le alcanza no toma nada, así una OF posterior más pequeña puede quedar cubierta.

export type FilaRevision = {
    orden_fabricacion: string; planta: string | null
    estado: 'completo' | 'faltante' | 'sin_dato' | 'error'
    exigidos: number; cubiertos: number; faltantes: number; sin_dato: number
    detalle: ResultadoEntrega['detalle']; error: string | null
    calculado_at: string; visto_at: string
    fecha_liberacion?: string | null; estado_sap?: string | null
}

const TABLA = 'revision_entrega_of'
const LOTE_LECTURA = 200

export async function leerFilas(ofs: string[]): Promise<Map<string, FilaRevision>> {
    const m = new Map<string, FilaRevision>()
    for (let i = 0; i < ofs.length; i += LOTE_LECTURA) {
        const { data, error } = await supabase.from(TABLA).select('*').in('orden_fabricacion', ofs.slice(i, i + LOTE_LECTURA))
        if (error) throw new Error(`No se pudo leer la revisión guardada: ${error.message}`)
        for (const f of (data || []) as FilaRevision[]) m.set(f.orden_fabricacion, f)
    }
    return m
}

/** Consulta SAP en bloque para estas OF y guarda el resultado. Devuelve las filas como quedaron. */
export async function revisarYGuardar(ofs: string[], planta: string | null, previas?: Map<string, FilaRevision>, opciones: { cruce?: boolean } = {}): Promise<Map<string, FilaRevision>> {
    const anteriores = previas ?? await leerFilas(ofs)
    const resultados = await revisarEnBloque(ofs)
    const ahora = new Date().toISOString()
    const filas: FilaRevision[] = []
    for (const of of ofs) {
        const r = resultados.get(of)
        const previa = anteriores.get(of)
        if (!r) continue
        if ('error' in r) {
            if (previa && previa.estado !== 'error') filas.push({ ...previa, error: r.error })
            else filas.push({
                orden_fabricacion: of, planta: planta ?? previa?.planta ?? null, estado: 'error',
                exigidos: 0, cubiertos: 0, faltantes: 0, sin_dato: 0, detalle: [], error: r.error, calculado_at: ahora, visto_at: previa?.visto_at ?? ahora,
                fecha_liberacion: previa?.fecha_liberacion ?? null, estado_sap: previa?.estado_sap ?? null,
            })
            continue
        }
        filas.push({
            orden_fabricacion: of, planta: planta ?? previa?.planta ?? null, estado: r.estado,
            exigidos: r.exigidos, cubiertos: r.cubiertos, faltantes: r.faltantes, sin_dato: r.sin_dato,
            detalle: r.detalle, error: null, calculado_at: r.calculado_at, visto_at: previa?.visto_at ?? ahora,
            fecha_liberacion: r.fecha_liberacion, estado_sap: r.estado_sap,
        })
    }
    if (filas.length) await guardar(filas)
    const salida = new Map(anteriores)
    for (const f of filas) salida.set(f.orden_fabricacion, f)
    if (opciones.cruce !== false) {
        const cambiadas = await repartirExistencia(ofs)
        for (const [of, f] of cambiadas) if (salida.has(of)) salida.set(of, f)
    }
    return salida
}

// Sin las columnas nuevas (falta revision_entrega_cruce.sql) se guarda sin ellas
let sinColumnasCruce = false
async function guardar(filas: FilaRevision[]) {
    const limpiar = (f: FilaRevision) => { const { fecha_liberacion, estado_sap, ...resto } = f; void fecha_liberacion; void estado_sap; return resto }
    let { error } = await supabase.from(TABLA).upsert(sinColumnasCruce ? filas.map(limpiar) : filas, { onConflict: 'orden_fabricacion' })
    if (error && /fecha_liberacion|estado_sap/i.test(error.message) && !sinColumnasCruce) {
        sinColumnasCruce = true
        ;({ error } = await supabase.from(TABLA).upsert(filas.map(limpiar), { onConflict: 'orden_fabricacion' }))
    }
    if (error) throw new Error(`No se pudo guardar la revisión: ${error.message}`)
}

const CERRADA_SAP = /closed|cancel/i
const resumen = (f: FilaRevision): FilaRevision => {
    const n = (e: string) => f.detalle.filter(d => d.estado === e).length
    return { ...f, estado: n('faltante') ? 'faltante' : n('sin_dato') ? 'sin_dato' : 'completo', exigidos: f.detalle.length, cubiertos: n('ok') + n('consumido'), faltantes: n('faltante'), sin_dato: n('sin_dato') }
}

/** Reparte la existencia de cada componente entre las OF abiertas en seguimiento (todas las plantas), por fecha de
 *  liberación. Guarda las OF cuyo resultado cambió y las devuelve. `incluir`: OF que deben entrar aunque no se hayan
 *  visto en los últimos 2 días. */
export async function repartirExistencia(incluir: string[] = []): Promise<Map<string, FilaRevision>> {
    const universo = new Map<string, FilaRevision>()
    const desde = new Date(Date.now() - 2 * 24 * 60 * 60000).toISOString()
    for (let i = 0; ; i += 1000) {
        const { data, error } = await supabase.from(TABLA).select('*').gte('visto_at', desde).neq('estado', 'error').order('orden_fabricacion').range(i, i + 999)
        if (error) throw new Error(`No se pudo leer la revisión para repartir la existencia: ${error.message}`)
        for (const f of (data || []) as FilaRevision[]) universo.set(f.orden_fabricacion, f)
        if (!data || data.length < 1000) break
    }
    const faltan = incluir.filter(o => !universo.has(o))
    if (faltan.length) for (const [o, f] of await leerFilas(faltan)) if (f.estado !== 'error') universo.set(o, f)

    // Demanda por componente y bodega (solo lo que la OF sola tendría cubierto) y la existencia más reciente
    type Pedido = { of: string; fecha: string; pendiente: number }
    const pedidos = new Map<string, Pedido[]>()
    const existencia = new Map<string, { valor: number; at: string }>()
    for (const f of universo.values()) {
        if (CERRADA_SAP.test(f.estado_sap || '')) continue
        for (const d of f.detalle || []) {
            const k = `${d.item}|${(d.bodega || '').toUpperCase()}`
            if (d.existencia !== null && d.existencia !== undefined) {
                const e = existencia.get(k)
                if (!e || f.calculado_at > e.at) existencia.set(k, { valor: Number(d.existencia), at: f.calculado_at })
            }
            if ((d.propio ?? d.estado) !== 'ok') continue
            const l = pedidos.get(k) || []
            l.push({ of: f.orden_fabricacion, fecha: f.fecha_liberacion || '9999-12-31', pendiente: Number(d.pendiente) || 0 })
            pedidos.set(k, l)
        }
    }
    const asignacion = new Map<string, ComponenteEntregaCruce>()   // `${of}|${k}` -> resultado
    for (const [k, l] of pedidos) {
        l.sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(a.of) - Number(b.of))
        let disp = existencia.get(k)?.valor ?? 0, antes = 0, ofs = 0
        for (const p of l) {
            if (p.pendiente <= disp + Math.max(1e-6, p.pendiente * 0.001)) { disp -= p.pendiente; antes += p.pendiente; ofs++; asignacion.set(`${p.of}|${k}`, null) }
            else asignacion.set(`${p.of}|${k}`, { antes: red(antes), ofs, disponible: red(Math.max(0, disp)) })
        }
    }

    const cambiadas: FilaRevision[] = []
    for (const f of universo.values()) {
        const cerrada = CERRADA_SAP.test(f.estado_sap || '')
        const detalle = (f.detalle || []).map(d => {
            const propio = d.propio ?? d.estado
            const { cruce: _c, propio: _p, ...base } = d; void _c; void _p
            if (cerrada || propio !== 'ok') return { ...base, estado: propio, propio }
            const k = `${d.item}|${(d.bodega || '').toUpperCase()}`
            const cruce = asignacion.get(`${f.orden_fabricacion}|${k}`)
            return cruce ? { ...base, estado: 'faltante' as const, propio, cruce } : { ...base, estado: 'ok' as const, propio }
        })
        const nueva = resumen({ ...f, detalle })
        if (JSON.stringify(nueva.detalle) !== JSON.stringify(f.detalle) || nueva.estado !== f.estado) cambiadas.push(nueva)
    }
    if (cambiadas.length) for (let i = 0; i < cambiadas.length; i += 200) await guardar(cambiadas.slice(i, i + 200))
    return new Map(cambiadas.map(f => [f.orden_fabricacion, f]))
}
type ComponenteEntregaCruce = { antes: number; ofs: number; disponible: number } | null
const red = (n: number) => Math.round(n * 10000) / 10000

/** Marca las OF como vistas en pantalla (el cron solo mantiene al día las vistas en los últimos 2 días). */
export async function marcarVistas(ofs: string[]) {
    const ahora = new Date().toISOString()
    for (let i = 0; i < ofs.length; i += LOTE_LECTURA) {
        await supabase.from(TABLA).update({ visto_at: ahora }).in('orden_fabricacion', ofs.slice(i, i + LOTE_LECTURA))
    }
}
