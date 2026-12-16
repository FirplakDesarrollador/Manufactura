import { supabase } from '@/lib/supabase'
import { OrdenFabricacion, RegistroTrazabilidad, Molde } from '@/types/pintura'

export async function getOrdenesFabricacion(): Promise<OrdenFabricacion[]> {
    const { data, error } = await supabase
        .from('query_ordenes_fabricacion')
        .select('*')
        .eq('pendiente', true)
        .order('fecha_ideal_produccion', { ascending: true })

    if (error) {
        console.error('Error fetching ordenes fabricacion:', error)
        return []
    }

    const filtered = (data || []).filter((ord: any) => {
        const cantReq = Number(ord.cantidad) || 1
        const cediCount = Number(ord.cedi) || 0
        // Desaparecer automáticamente de la programación las OFs entregadas en su totalidad a CEDI
        return cediCount < cantReq
    })

    // Enriquecer órdenes que tengan molde_sku o molde_descripcion nulo en la vista con datos de ordenes_fabricacion
    const missingMoldeOfs = filtered
        .filter((o: any) => !o.molde_sku || !o.molde_descripcion)
        .map((o: any) => o.orden_fabricacion)

    if (missingMoldeOfs.length > 0) {
        try {
            const { data: rawOfs } = await supabase
                .from('ordenes_fabricacion')
                .select('orden_fabricacion, molde_sku, molde_descripcion, tamano')
                .in('orden_fabricacion', missingMoldeOfs)

            if (rawOfs) {
                const rawMap = new Map(rawOfs.map(r => [String(r.orden_fabricacion), r]))
                filtered.forEach((o: any) => {
                    const raw = rawMap.get(String(o.orden_fabricacion))
                    if (raw) {
                        if (!o.molde_sku) o.molde_sku = raw.molde_sku
                        if (!o.molde_descripcion) o.molde_descripcion = raw.molde_descripcion
                        if (!o.tamano) o.tamano = raw.tamano
                    }
                })
            }
        } catch (enrichErr) {
            console.error('Error enriqueciendo molde_sku desde ordenes_fabricacion:', enrichErr)
        }
    }

    return filtered
}

export async function getRegistrosTrazabilidad(): Promise<RegistroTrazabilidad[]> {
    const { data, error } = await supabase
        .from('query_trazabilidad_ms')
        .select('*')
        .order('pintura_fecha', { ascending: false })
        .limit(5000)

    if (error) {
        console.error('Error fetching registros trazabilidad:', error)
        return []
    }

    return data || []
}

export async function getRegistrosTrazabilidadHoy(): Promise<RegistroTrazabilidad[]> {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    
    const todayStr = today.toISOString()
    
    const { data, error } = await supabase
        .from('query_trazabilidad_ms')
        .select('*')
        .or(`pintura_fecha.gte.${todayStr},vaciado_fecha.gte.${todayStr},acabado_fecha.gte.${todayStr},cedi_fecha.gte.${todayStr},digitado_fecha.gte.${todayStr},transito_fecha.gte.${todayStr},estado.eq.Digitado,estado.eq.Transito`)
        .order('vaciado_fecha', { ascending: false })
        .limit(10000)

    if (error) {
        console.error('Error fetching registros trazabilidad hoy:', error)
        return []
    }

    return data || []
}

export async function getRegistrosTrazabilidadActivos(): Promise<RegistroTrazabilidad[]> {
    const { data, error } = await supabase
        .from('query_trazabilidad_ms')
        .select('*')
        .not('estado', 'eq', 'Cedi')
        .order('pintura_fecha', { ascending: false })
        .limit(500)

    if (error) {
        console.error('Error fetching registros trazabilidad activos:', error)
        return []
    }

    return data || []
}

export async function getRegistrosTrazabilidadPorOrden(ordenFabricacion: string): Promise<RegistroTrazabilidad[]> {
    const { data, error } = await supabase
        .from('query_trazabilidad_ms')
        .select('*')
        .eq('orden_fabricacion', ordenFabricacion)
        .order('pintura_fecha', { ascending: false })

    if (error) {
        console.error('Error fetching registros trazabilidad por orden:', error)
        return []
    }

    return data || []
}

// Los seriales con la letra T (ej. 0062-73T) no se deben mostrar ni escoger en Mármol
export const serialConT = (serial: string | null | undefined) => /t/i.test(serial || '')

// Límite de desmanchado del molde: columna Vueltas_Desmanchado (debe ser mayor que cero).
// Con vueltas actuales >= límite el molde sale solo a desmanchar (Supabase lo pasa a "Por desmanchar").
// Si el molde no trae Vueltas_Desmanchado (p. ej. listas de Fibra que no lo consultan) se usa lo que tenga, solo para avisar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const limiteDesmanchado = (m: any): number => {
    for (const v of [m?.Vueltas_Desmanchado, m?.Vuletas_MTO, m?.vueltas_mtto_atipicas ?? m?.vueltas_mto_atipicas,
        m?.vueltas_mtto ?? m?.vueltas_mto, m?.vueltas_totales]) {
        const n = Number(v ?? 0)
        if (n > 0) return n
    }
    return 0
}

// ¿Se puede pintar con este molde? (límite L = Vueltas_Desmanchado)
//  - Disponible con menos de L vueltas: normal.
//  - Ya cumplió L vueltas (Por desmanchar, o Disponible si Supabase aún no lo cambió): se permite 1 sola vuelta más,
//    con alerta obligatoria (ultima = true).
//  - Con L + 1 vueltas o más: bloqueado, debe salir a desmanchar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function puedePintarMolde(m: any): { ok: boolean; ultima: boolean; limite: number; motivo?: string } {
    const limite = limiteDesmanchado(m)
    const v = Number(m?.vueltas_actuales ?? 0)
    const estado = String(m?.estado || '')
    if (estado !== 'Disponible' && estado !== 'Por desmanchar') return { ok: false, ultima: false, limite, motivo: `El molde está ${estado || 'sin estado'}` }
    if (limite > 0 && v > limite) {
        return { ok: false, ultima: false, limite, motivo: `El molde ${m?.serial ?? ''} ya usó su vuelta extra (${v} de ${limite}): está bloqueado y debe salir a desmanchar.` }
    }
    if (estado === 'Por desmanchar' && limite <= 0) return { ok: false, ultima: false, limite, motivo: 'El molde está Por desmanchar' }
    return { ok: true, ultima: limite > 0 && v >= limite, limite }
}

export async function getMoldesDisponibles(moldeSku: string): Promise<Molde[]> {
    const { data, error } = await supabase
        .from('query_moldes')
        .select('*')
        .in('estado', ['Disponible', 'Por desmanchar'])
        .eq('molde_sku', moldeSku)
        .order('vueltas_actuales', { ascending: true })

    if (error) {
        console.error('Error fetching moldes disponibles:', error)
        return []
    }

    // Por desmanchar solo mientras le quede su única vuelta extra
    return (await conVueltasMto((data || []).filter(m => !serialConT(m.serial)))).filter(m => puedePintarMolde(m).ok)
}

// La vista query_moldes no trae Vueltas_Desmanchado ni Vuletas_MTO: se toman de la tabla moldes
async function conVueltasMto<T extends { id: number }>(moldes: T[]): Promise<T[]> {
    if (!moldes.length) return moldes
    const { data } = await supabase.from('moldes').select('id, Vuletas_MTO, Vueltas_Desmanchado').in('id', moldes.map(m => m.id))
    const mapa = new Map((data || []).map((r: { id: number; Vuletas_MTO: number | null; Vueltas_Desmanchado: number | null }) => [r.id, r]))
    return moldes.map(m => ({ ...m, Vuletas_MTO: mapa.get(m.id)?.Vuletas_MTO ?? null, Vueltas_Desmanchado: mapa.get(m.id)?.Vueltas_Desmanchado ?? null }))
}

export async function getAllMoldes(): Promise<Molde[]> {
    try {
        const [viewRes, rawRes] = await Promise.all([
            supabase.from('query_moldes').select('*').neq('estado', 'Destruido'),
            supabase.from('moldes').select('id, nombre_articulo, descripcion_molde, tipo_molde_sku, Vuletas_MTO, Vueltas_Desmanchado').neq('estado', 'Destruido')
        ])

        if (viewRes.error) {
            console.error('Error fetching all moldes:', viewRes.error)
            return []
        }

        const rawMap = new Map((rawRes.data || []).map(r => [r.id, r]))

        return (viewRes.data || []).map((m: any) => {
            const raw = rawMap.get(m.id)
            return {
                ...m,
                // Nombre propio del molde (para descartar moldes asignados por error a otro tipo)
                nombre_articulo: m.nombre_articulo ?? raw?.nombre_articulo ?? null,
                // Vueltas de desmanchado y MTO del molde (la vista no las trae)
                Vuletas_MTO: raw?.Vuletas_MTO ?? null,
                Vueltas_Desmanchado: raw?.Vueltas_Desmanchado ?? null,
                molde_sku: m.molde_sku || m.tipo_molde_sku || raw?.tipo_molde_sku || '',
                molde_descripcion: m.molde_descripcion || m.nombre_articulo || raw?.nombre_articulo || raw?.descripcion_molde || ''
            }
        })
    } catch (e) {
        console.error('Error fetching all moldes:', e)
        return []
    }
}

export async function updateMoldeEstado(moldeId: number, nuevoEstado: string) {
    const { data, error } = await supabase
        .from('moldes')
        .update({ estado: nuevoEstado })
        .eq('id', moldeId)
        .select()

    if (error) {
        console.error('Error updating molde estado:', error)
        throw error
    }

    return data
}

export async function registrarPintura(pinturaData: {
    orden_fabricacion_id: number
    molde_id: number
    linea: string
    usuario_email: string
}) {
    // ============================================================
    // ESQUEMA REAL (descubierto vía OpenAPI spec):
    //
    // trazabilidad_ms - 37 columnas
    // REQUERIDOS: id (auto), pintura_fecha, orden_fabricacion_id,
    //   molde_id, pintura_user_id, pintura_linea, contramolde,
    //   enviar_reparar_molde, registrer, estado, kilos_vaciados
    //
    // moldes - 22 columnas
    //   Audit: modificado_por, modificado_desde, modified_at
    //   Desc:  descripcion_molde, nombre_articulo
    // ============================================================

    // 1. Obtener orden de fabricación
    const { data: orden, error: ordenError } = await supabase
        .from('query_ordenes_fabricacion')
        .select('*')
        .eq('id', pinturaData.orden_fabricacion_id)
        .single()

    if (ordenError || !orden) {
        throw new Error(`Error al buscar la orden: ${ordenError?.message || 'No encontrada'}`)
    }

    // 1.1 Verificar piezas ya registradas (conteo real en trazabilidad)
    // Se cuentan las piezas registradas en etapas para evitar que la sumatoria supere la cantidad de la orden.
    // Las desgelcadas y las destruidas no cuentan: esa pieza se pierde y se debe poder pintar otra (igual que en la pantalla).
    const { data: piezasOrden, error: countError } = await supabase
        .from('query_trazabilidad_ms')
        .select('estado')
        .eq('orden_fabricacion_id', pinturaData.orden_fabricacion_id)

    if (countError) {
        // Sin conteo no se puede saber si la OF ya está completa: se bloquea (antes dejaba registrar y la OF podía
        // quedar con piezas de más). La base de datos también lo bloquea (trazabilidad_ms_bloqueo_cantidad.sql).
        console.error('Error al contar piezas:', countError)
        throw new Error(`No se pudo verificar cuántas piezas lleva la OF ${orden.orden_fabricacion}. Revise la conexión e intente de nuevo.`)
    } else {
        const piezasRegistradas = (piezasOrden || []).filter(p => !/desgelc|destru/i.test(p.estado || '')).length
        const piezasPermitidas = orden.cantidad || orden.cantidad_programada || 0

        if (piezasRegistradas >= piezasPermitidas && piezasPermitidas > 0) {
            throw new Error(`Acción bloqueada: La orden ${orden.orden_fabricacion} ya completó la sumatoria máxima de sus ${piezasPermitidas} piezas (${piezasRegistradas} registradas en etapas).`)
        }
    }

    // 2. Kilos de la pieza (kilos_vaciados es requerido): primero los de SAP (MEZCLA POLIMERO COLADO de la lista de
    //    materiales del producto); si SAP no responde o no los tiene, los de la app (Parámetros).
    let masa = 0
    const kilosSap = async () => {
        if (!orden.producto_sku || typeof window === 'undefined') return 0
        // Dos intentos: el 15/12/2026 SAP falló unos minutos y varias piezas quedaron en 0 kg o con el peso de la app
        for (let intento = 0; intento < 2; intento++) {
            try {
                const r = await fetch(`/api/sap/kilos-ms?skus=${encodeURIComponent(orden.producto_sku)}`, { signal: AbortSignal.timeout(7000) })
                if (r.ok) return Number((await r.json()).kilos?.[orden.producto_sku]) || 0
            } catch { /* SAP no respondió */ }
        }
        return 0 // se usan los kilos de la app
    }
    masa = await kilosSap()
    if (!masa && orden.producto_sku) {
        // Último peso leído de SAP (Parámetros se actualiza cada lunes)
        const { data: deSap } = await supabase.from('ms_productos_sap').select('kilos').eq('sku', orden.producto_sku).maybeSingle()
        masa = Number(deSap?.kilos) || 0
    }
    if (!masa) masa = orden.molde_masa_teorica || orden.producto_masa || 0
    if (!masa && orden.producto_sku) {
        const { data: producto } = await supabase
            .from('query_productos_ms')
            .select('masa')
            .eq('producto_sku', orden.producto_sku)
            .maybeSingle()
        if (producto) masa = producto.masa || 0
    }
    if (!masa && orden.producto_sku) {
        // Último respaldo: el peso de la pieza más reciente de la misma referencia
        const { data: anterior } = await supabase
            .from('query_trazabilidad_ms')
            .select('kilos_vaciados')
            .eq('producto_sku', orden.producto_sku)
            .gt('kilos_vaciados', 0)
            .order('id', { ascending: false })
            .limit(1)
            .maybeSingle()
        masa = Number(anterior?.kilos_vaciados) || 0
    }
    // Si no hay masa, usar 0 (es requerido pero 0 es válido) y se avisa al registrar
    if (!masa) masa = 0

    // 3. Obtener información del molde
    const { data: molde, error: moldeError } = await supabase
        .from('moldes')
        .select('*')
        .eq('id', pinturaData.molde_id)
        .single()

    if (moldeError || !molde) {
        throw new Error('Error al obtener información del molde.')
    }

    // 4. Buscar el ID numérico del usuario (pintura_user_id es REQUERIDO)
    //    La tabla usuarios usa 'correo' (NO 'email') y tiene columna 'uuid'
    let userId: number | null = null

    // Intento 1: Buscar por correo
    const { data: userByCorreo } = await supabase
        .from('usuarios')
        .select('id')
        .eq('correo', pinturaData.usuario_email || '')
        .maybeSingle()
    
    if (userByCorreo) {
        userId = userByCorreo.id
    }

    // Intento 2: Si no encontró por correo, buscar por UUID del auth user
    if (!userId) {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (authUser?.id) {
            const { data: userByUuid } = await supabase
                .from('usuarios')
                .select('id')
                .eq('uuid', authUser.id)
                .maybeSingle()
            
            if (userByUuid) {
                userId = userByUuid.id
            }
        }
    }

    if (!userId) {
        throw new Error(`No se encontró el usuario. Correo: ${pinturaData.usuario_email}. Verifique que esté registrado en la tabla usuarios.`)
    }


    // 5. Verificar que el molde no esté en proceso (Pintura o Vaciado)
    const { data: trazaReciente, error: trazaError } = await supabase
        .from('query_trazabilidad_ms')
        .select('estado, molde_serial')
        .eq('molde_serial', molde.serial)
        .order('pintura_fecha', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (trazaError) {
        throw new Error('Error al verificar estado del molde.')
    }

    if (trazaReciente && (trazaReciente.estado === 'Pintura' || trazaReciente.estado === 'Vaciado')) {
        throw new Error(`Acción no permitida: El molde ${molde.serial} ya está en proceso de ${trazaReciente.estado}.`)
    }

    // 5.1 Límite de desmanchado: ya cumplió sus vueltas → 1 sola vuelta más; con límite + 1 o más → bloqueado
    const { data: moldeTabla } = await supabase.from('moldes')
        .select('estado, vueltas_actuales, Vueltas_Desmanchado, Vuletas_MTO').eq('id', pinturaData.molde_id).maybeSingle()
    const limiteMolde = limiteDesmanchado(moldeTabla)
    const vueltasAntes = Number(moldeTabla?.vueltas_actuales ?? molde.vueltas_actuales ?? 0)
    if (limiteMolde > 0 && vueltasAntes > limiteMolde) {
        throw new Error(`Molde bloqueado: el molde ${molde.serial} ya usó su vuelta extra (${vueltasAntes} de ${limiteMolde} vueltas). Debe salir a desmanchar.`)
    }

    // 6. Actualizar molde: estado + vueltas
    //    Columnas reales: estado, vueltas_actuales, vueltas_acumuladas, 
    //    modificado_por, modificado_desde, modified_at
    const now = new Date()
    const { error: updateError } = await supabase
        .from('moldes')
        .update({ 
            estado: 'En uso',
            vueltas_actuales: (molde.vueltas_actuales || 0) + 1,
            vueltas_acumuladas: (molde.vueltas_acumuladas || 0) + 1,
            modificado_por: pinturaData.usuario_email,
            modified_at: now.toISOString()
        })
        .eq('id', pinturaData.molde_id)

    if (updateError) {
        throw new Error(`Error al actualizar el molde: ${updateError.message}`)
    }

    // 6.1 Aviso de desmanchado (el cambio a "Por desmanchar" lo hace Supabase cuando el molde se libera, no al pintar)
    const vueltasNuevas = (molde.vueltas_actuales || 0) + 1
    const limite = limiteMolde
    const avisoMolde = limite <= 0 || vueltasNuevas < limite ? null
        : vueltasNuevas === limite
            ? `El molde ${molde.serial} completa sus ${limite} vueltas con esta pieza.\n\n` +
              `Al desmoldar queda POR DESMANCHAR. Solo se permite 1 vuelta más antes de bloquearlo.`
            : `El molde ${molde.serial} usó su vuelta extra (${vueltasNuevas} de ${limite}).\n\n` +
              `Al desmoldar SÁQUELO A DESMANCHAR: ya no se podrá volver a pintar con él.`

    // 7. Generar registrer: AAAAMMDDHHMMSS + Serial
    const timestamp = now.toISOString().replace(/[-:T.]/g, '').slice(0, 14)
    const registrer = `${timestamp}${molde.serial}`

    // 8. INSERT en trazabilidad_ms - SOLO columnas que existen en la tabla
    //    Campos requeridos: pintura_fecha, orden_fabricacion_id, molde_id,
    //    pintura_user_id, pintura_linea, contramolde, enviar_reparar_molde,
    //    registrer, estado, kilos_vaciados
    const insertPayload = {
        pintura_fecha: now.toISOString(),
        orden_fabricacion_id: pinturaData.orden_fabricacion_id,
        molde_id: pinturaData.molde_id,
        pintura_user_id: userId,
        pintura_linea: pinturaData.linea,       // Campo real: pintura_linea (NO linea)
        contramolde: false,                      // Requerido, default false
        enviar_reparar_molde: false,             // Requerido, default false
        registrer: registrer,
        estado: 'Pintura',
        kilos_vaciados: masa
    }

    console.log('INSERT payload:', JSON.stringify(insertPayload, null, 2))

    const { data, error: insertError } = await supabase
        .from('trazabilidad_ms')
        .insert(insertPayload)
        .select()
        .single()

    if (insertError) {
        console.error('Error completo de Supabase:', JSON.stringify(insertError))
        throw new Error(`Error al crear registro: [${insertError.code}] ${insertError.message || JSON.stringify(insertError)}`)
    }

    const avisoKilos = masa > 0 ? null
        : `La pieza de la OF ${orden.orden_fabricacion} (${orden.producto_descripcion || orden.producto_sku || 'sin producto'}) quedó registrada con 0 kg: ni SAP ni la app entregaron su peso.\n\n` +
          `Avise para corregir "Kilos Vaciados" en Administración, Registros de Trazabilidad (código ${registrer}).`

    return { ...data, aviso_molde: avisoMolde, aviso_kilos: avisoKilos }
}

export async function eliminarRegistroPintura(registroId: number, moldeSerial: string) {
    // 1. Obtener info del molde para restarle vueltas y cambiar a Disponible
    const { data: molde, error: moldeError } = await supabase
        .from('moldes')
        .select('vueltas_actuales, vueltas_acumuladas')
        .eq('serial', moldeSerial)
        .single()
        
    if (!moldeError && molde) {
        await supabase
            .from('moldes')
            .update({ 
                estado: 'Disponible',
                vueltas_actuales: Math.max(0, (molde.vueltas_actuales || 0) - 1),
                vueltas_acumuladas: Math.max(0, (molde.vueltas_acumuladas || 0) - 1)
            })
            .eq('serial', moldeSerial)
    }

    // 2. Eliminar el registro
    const { error: deleteError } = await supabase
        .from('trazabilidad_ms')
        .delete()
        .eq('id', registroId)

    if (deleteError) {
        throw new Error(`Error al eliminar registro: ${deleteError.message}`)
    }
}
