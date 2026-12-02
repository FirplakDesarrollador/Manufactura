import { supabase } from '@/lib/supabase'
import { OrdenMueble, MetricasMuebles, Defecto, ConteoDefecto, ReposicionMueble, Turno, Supervisor, SupervisorTurno } from '@/types/muebles'

// Columnas que usan las pantallas de proceso. NO se pide la lista de componentes (columna 'componentes', ~2/3 del peso:
// 7,4 MB → 2,4 MB con 3.000 OF); quien la necesita la lee aparte con getComponentesByOF.
const COLUMNAS_OF_MUEBLES = 'id,created_at,numero_pedido,orden_fabricacion,cantidad,fecha_entrega_estimada,pendiente,fecha_entrega_real,modificado_por,cliente,ensayo,producto_sku,producto_descripcion,planta,por_cortar,piezas_pendientes,corte,enchape,inspeccion,empaque,digitado,transito,cedi,sum_cortados,sum_enchapado,sum_inspeccion,sum_empacado,sum_digitado,sum_transito,piezas,canto,rh_metros,reposiciones,por_reponer,reponer_corte,reponer_enchape,reponer_inspeccion'

export async function getOrdenesMuebles(planta?: string, soloPendientes: boolean = false) {
    let query = supabase
        .from('query_of_muebles')
        .select(COLUMNAS_OF_MUEBLES)
        .order('id', { ascending: false })

    if (planta) {
        query = query.eq('planta', planta)
    }

    if (soloPendientes) {
        query = query.eq('pendiente', true)
    }

    const { data, error } = await query

    if (error) throw error
    return data as unknown as OrdenMueble[]
}

// Indicadores del día. La vista metricas_turno_dia_muebles es pesada y a veces la base la corta por tiempo: NUNCA
// debe bloquear la carga de las órdenes (antes un error aquí dejaba la pantalla en 0 órdenes). Máximo 4 s; si no
// responde o falla, se devuelve vacío y las órdenes se muestran igual.
export async function getMetricasMueblesHoy(turno?: string, planta: string = 'Muebles'): Promise<MetricasMuebles[]> {
    const today = new Date().toISOString().split('T')[0]
    let query = supabase
        .from('metricas_turno_dia_muebles')
        .select('*')
        .eq('fecha', today)
        .eq('planta', planta)

    if (turno) {
        query = query.eq('turno', turno)
    }

    try {
        const r = await Promise.race([
            Promise.resolve(query),
            new Promise<null>(res => setTimeout(() => res(null), 4000)),
        ])
        if (!r) { console.warn('Indicadores de Muebles: la consulta tardó más de 4 s; se muestran las órdenes sin ellos.'); return [] }
        if (r.error) { console.warn('Indicadores de Muebles no disponibles:', r.error.message); return [] }
        return (r.data || []) as MetricasMuebles[]
    } catch (e) {
        console.warn('Indicadores de Muebles no disponibles:', e)
        return []
    }
}

export async function registrarTrazabilidadMueble(payload: {
    orden_fabricacion: string,
    cantidad: number,
    creado_por: string,
    proceso: string,
    cedula_operario: string,
    nombre_operario: string,
    fecha_inicio: string,
    taladro?: string
}) {
    const { data, error } = await supabase
        .from('trazabilidad_muebles')
        .insert([{
            orden_fabricacion: payload.orden_fabricacion,
            cantidad: payload.cantidad,
            creado_por: payload.creado_por,
            proceso: payload.proceso,
            cedula_operario: payload.cedula_operario,
            nombre_operario: payload.nombre_operario,
            fecha_inicio: payload.fecha_inicio,
            taladro: payload.taladro || 'NO APLICA',
            created_at: new Date().toISOString()
        }])

    if (error) throw error
    return data
}

export async function getCediActual(planta: string) {
    const { data, error } = await supabase
    .from('query_cedi_actual_muebles')
    .select('*')
    .eq('planta', planta)
    .maybeSingle()

    if (error) throw error
    return data
}

export async function getDefectos(activeOnly?: boolean) {
    let query = supabase
        .from('defectos')
        .select('*')
        .order('nombre', { ascending: true })

    if (activeOnly !== undefined) {
        query = query.eq('estado', activeOnly)
    }

    const { data, error } = await query
    if (error) throw error
    return data as Defecto[]
}

export async function upsertDefecto(defecto: Partial<Defecto>) {
    const { data, error } = await supabase
        .from('defectos')
        .upsert([defecto])
        .select()

    if (error) throw error
    return data
}

export async function deleteDefecto(id: number) {
    const { error } = await supabase
        .from('defectos')
        .delete()
        .eq('id', id)

    if (error) throw error
}

export async function getConteoDefectos(filters: {
    fecha: string,
    planta: string,
    turno?: string,
    taladros?: string[],
    tipos?: boolean[]
}) {
    let query = supabase
        .from('query_conteo_defectos_mb')
        .select('*')
        .eq('fecha', filters.fecha)
        .eq('planta', filters.planta)

    if (filters.turno) {
        query = query.eq('turno', filters.turno)
    }

    if (filters.taladros && filters.taladros.length > 0) {
        query = query.in('taladro', filters.taladros)
    }

    if (filters.tipos && filters.tipos.length > 0) {
        query = query.in('reparable', filters.tipos)
    }

    const { data, error } = await query
    if (error) throw error
    return data as ConteoDefecto[]
}

// Reposiciones (piezas sueltas a rehacer): avanzan Corte → Enchape → Inspección → Empaque (= completada). Cada fila es
// una pieza. La vista query_of_muebles las cuenta por etapa (reponer_corte, reponer_enchape, reponer_inspeccion).
export const SIGUIENTE_ETAPA_REPOSICION: Record<string, string> = { Corte: 'Enchape', Enchape: 'Inspeccion', Inspeccion: 'Empaque' }

export async function getReposicionesPendientes(ordenFabricacion: string, etapa: string) {
    const { data, error } = await supabase
        .from('query_reposiciones_muebles')
        .select('*')
        .eq('orden_fabricacion', ordenFabricacion)
        .eq('estado', etapa)
        .order('id', { ascending: true })
    if (error) throw error
    return (data || []) as ReposicionMueble[]
}

/** Pasa las piezas de reposición elegidas a la etapa siguiente. Devuelve cuántas se movieron. */
export async function avanzarReposiciones(ids: number[], etapaActual: string) {
    const siguiente = SIGUIENTE_ETAPA_REPOSICION[etapaActual]
    if (!siguiente || !ids.length) return 0
    const { data, error } = await supabase
        .from('reposiciones_muebles')
        .update({ estado: siguiente })
        .in('id', ids)
        .eq('estado', etapaActual)
        .select('id')
    if (error) throw error
    return (data || []).length
}

export async function getReposicionesByIds(ids: number[]) {
    if (!ids || ids.length === 0) return []
    
    const { data, error } = await supabase
        .from('query_reposiciones_muebles')
        .select('*')
        .in('id', ids)
        .order('id', { ascending: false })

    if (error) throw error
    return data as ReposicionMueble[]
}

export async function getMetricasDashboard(planta: string) {
    const fifteenDaysAgo = new Date()
    fifteenDaysAgo.setHours(fifteenDaysAgo.getHours() - 360)

    const { data, error } = await supabase
        .from('metricas_turno_dia_muebles')
        .select('*')
        .gte('fecha', fifteenDaysAgo.toISOString().split('T')[0])
        .eq('planta', planta)
        .order('fecha', { ascending: false })
        .order('turno', { ascending: false })

    if (error) throw error
    return data as MetricasMuebles[]
}

export async function getTurnos() {
    const { data, error } = await supabase
        .from('turnos')
        .select('*')
        .order('turno', { ascending: true })

    if (error) throw error
    return data as Turno[]
}

export async function updateTurno(id: number, updates: Partial<Turno>) {
    const { data, error } = await supabase
        .from('turnos')
        .update(updates)
        .eq('id', id)
        .select()

    if (error) throw error
    return data
}

export async function getSupervisores() {
    const { data, error } = await supabase
        .from('supervisores')
        .select('*')
        .order('supervisor', { ascending: true })

    if (error) throw error
    return data as Supervisor[]
}

export async function getSupervisoresTurno() {
    const { data, error } = await supabase
        .from('query_supervisores_turno')
        .select('*')
        .order('turno', { ascending: true })

    if (error) throw error
    return data as SupervisorTurno[]
}

export async function updateSupervisorTurno(id: number, supervisor_id: number) {
    const { data, error } = await supabase
        .from('supervisores_turno')
        .update({ supervisor_id })
        .eq('id', id)
        .select()

    if (error) throw error
    return data
}

export async function updateUserPlant(userUuid: string, newPlant: string) {
    const { data, error } = await supabase
        .from('usuarios')
        .update({ planta_muebles: newPlant })
        .eq('uuid', userUuid)
        .select()

    if (error) throw error
    return data
}

export async function getComponentesByOF(ordenFabricacion: string) {
    if (!ordenFabricacion) return []
    const { data, error } = await supabase
        .from('ordenes_fabricacion_muebles')
        .select('orden_fabricacion, producto_sku, producto_descripcion, componentes')
        .eq('orden_fabricacion', ordenFabricacion)
        .maybeSingle()

    if (error) {
        console.error('Error fetching componentes for OF:', error)
        return []
    }
    
    if (!data || !data.componentes) return []
    
    return data.componentes as Array<{
        sku?: string
        componente?: string
        cantidad?: number
    }>
}

export async function uploadFotoDefectoMuebles(file: File | Blob, customName?: string): Promise<string> {
    const fileExt = file.type ? file.type.split('/')[1] || 'jpg' : 'jpg'
    const fileName = customName || `${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`
    const filePath = `defectos/${fileName}`

    // Try primary bucket Calidad_muebles, fallback to fichas-media if error
    let bucketName = 'Calidad_muebles'
    let { data, error } = await supabase.storage
        .from(bucketName)
        .upload(filePath, file, {
            contentType: file.type || 'image/jpeg',
            upsert: true
        })

    if (error) {
        console.warn('Fallback to bucket fichas-media:', error)
        bucketName = 'fichas-media'
        const fallbackRes = await supabase.storage
            .from(bucketName)
            .upload(filePath, file, {
                contentType: file.type || 'image/jpeg',
                upsert: true
            })
        if (fallbackRes.error) throw fallbackRes.error
        data = fallbackRes.data
    }

    const { data: publicUrlData } = supabase.storage
        .from(bucketName)
        .getPublicUrl(filePath)

    return publicUrlData.publicUrl
}

export interface RegistrarDefectoPayload {
    orden_fabricacion: string
    componente: string
    sku?: string
    defecto_id: number
    reparable: boolean
    foto?: string
    cantidad: number
    turno?: string
    taladro?: string
    supervisor?: string
    created_by: string
    estado?: string
}

export async function registrarDefectosMuebles(payload: RegistrarDefectoPayload) {
    const records = []
    const count = Math.max(1, payload.cantidad || 1)
    
    for (let i = 0; i < count; i++) {
        records.push({
            orden_fabricacion: payload.orden_fabricacion,
            componente: payload.componente || 'GENERAL',
            sku: payload.sku || 'N/A',
            defecto_id: payload.defecto_id,
            reparable: payload.reparable,
            foto: payload.foto || 'null',
            turno: payload.turno || '1',
            taladro: payload.taladro || 'HUAHUA',
            supervisor: payload.supervisor || 'N/A',
            created_by: payload.created_by,
            estado: payload.estado || 'Inspeccion',
            created_at: new Date().toISOString()
        })
    }

    const { data, error } = await supabase
        .from('reposiciones_muebles')
        .insert(records)
        .select()

    if (error) throw error
    return data
}

export interface TrazabilidadRecord {
    id: number;
    created_at: string;
    fecha_inicio: string;
    cedula_operario: string;
    nombre_operario: string;
    cantidad: number;
    orden_fabricacion: string;
    proceso: string;
}

export async function getTrazabilidadOperarios(proceso: string, fecha: string) {
    // fecha parameter should be 'YYYY-MM-DD'
    const nextDay = new Date(fecha)
    nextDay.setDate(nextDay.getDate() + 1)
    const nextDayStr = nextDay.toISOString().split('T')[0]

    const { data, error } = await supabase
        .from('trazabilidad_muebles')
        .select('*')
        .eq('proceso', proceso)
        .gte('created_at', `${fecha}T00:00:00`)
        .lt('created_at', `${nextDayStr}T00:00:00`)
        .order('created_at', { ascending: false })

    if (error) throw error
    return data as TrazabilidadRecord[]
}


export async function getTrazabilidadMueblesHoy(planta?: string) {
    const today = new Date().toISOString().split('T')[0]
    const nextDay = new Date()
    nextDay.setDate(nextDay.getDate() + 1)
    const nextDayStr = nextDay.toISOString().split('T')[0]

    let query = supabase
        .from('trazabilidad_muebles')
        .select('*')
        .gte('created_at', `${today}T00:00:00`)
        .lt('created_at', `${nextDayStr}T00:00:00`)

    const { data, error } = await query
    if (error) throw error
    return data as TrazabilidadRecord[]
}

export async function moverTransitoACediMuebles(usuarioNombre: string, planta: string) {
    // Fetch all transit trazabilidad records for muebles
    const { data: transitoOrdenes, error: fetchError } = await supabase
        .from('query_of_muebles')
        .select('orden_fabricacion, transito')
        .eq('planta', planta)
        .eq('pendiente', true)
        .gt('transito', 0)

    if (fetchError) throw fetchError
    if (!transitoOrdenes || transitoOrdenes.length === 0) return

    for (const orden of transitoOrdenes) {
        await supabase
            .from('trazabilidad_muebles')
            .insert([{
                orden_fabricacion: orden.orden_fabricacion,
                cantidad: orden.transito,
                creado_por: usuarioNombre,
                proceso: 'Cedi',
                cedula_operario: 'CEDI_BULK',
                nombre_operario: usuarioNombre,
                fecha_inicio: new Date().toISOString(),
                taladro: 'NO APLICA',
                created_at: new Date().toISOString()
            }])
    }
}


