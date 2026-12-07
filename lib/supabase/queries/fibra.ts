import { supabase } from '@/lib/supabase'
import { OrdenFabricacion, RegistroTrazabilidad, Molde } from '@/types/pintura'
import { conCompletadaSap } from '@/lib/fibra/completadaSap'

export async function getOrdenesFabricacion(): Promise<OrdenFabricacion[]> {
    const [fvRes, fibRes] = await Promise.all([
        supabase.from('ordenes_fabricacion_fv').select('*'),
        supabase
            .from('ordenes_fabricacion_fibra')
            .select('orden_fabricacion, molde_descripcion, fecha_entrega_lote, fecha_real_liberacion, fecha_ideal_entrega_produccion, fecha_prometida_entrega, fechas_semaforo_actualizadas')
            .eq('pendiente', true)
    ])

    if (fvRes.error) {
        console.error('Error fetching ordenes fabricacion:', fvRes.error)
        return []
    }

    const mapaFechas = new Map((fibRes.data || []).map(r => [String(r.orden_fabricacion).trim(), r]))

    const combinadas: OrdenFabricacion[] = (fvRes.data || []).map((o: any) => {
        const fechas = mapaFechas.get(String(o.orden_fabricacion).trim())
        return {
            ...o,
            // Sin producto en las tablas de productos (p. ej. la masilla): la descripción que trae SAP (07/12/2026)
            producto_descripcion: o.producto_descripcion || fechas?.molde_descripcion || null,
            fecha_entrega_lote: fechas?.fecha_entrega_lote || o.fecha_entrega_lote || null,
            fecha_real_liberacion: fechas?.fecha_real_liberacion || o.fecha_real_liberacion || null,
            fecha_ideal_entrega_produccion: fechas?.fecha_ideal_entrega_produccion || o.fecha_ideal_entrega_produccion || null,
            fecha_prometida_entrega: fechas?.fecha_prometida_entrega || o.fecha_prometida_entrega || null,
            fechas_semaforo_actualizadas: fechas?.fechas_semaforo_actualizadas || null
        }
    })

    // Siempre ordenar de lo más atrasado a lo más reciente por Fecha Entrega Lote (columna T del Semáforo)
    return (await conCompletadaSap(combinadas)).sort((a, b) => {
        const rawA = a.fecha_entrega_lote || a.fecha_ideal_produccion || a.fecha_entrega_estimada
        const rawB = b.fecha_entrega_lote || b.fecha_ideal_produccion || b.fecha_entrega_estimada
        const timeA = rawA ? new Date(rawA).getTime() : Infinity
        const timeB = rawB ? new Date(rawB).getTime() : Infinity
        const valA = isNaN(timeA) ? Infinity : timeA
        const valB = isNaN(timeB) ? Infinity : timeB
        return valA - valB
    })
}

export async function getRegistrosTrazabilidad(): Promise<RegistroTrazabilidad[]> {
    const { data, error } = await supabase
        .from('query_trazabilidad_fv')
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
        .from('query_trazabilidad_fv')
        .select('*')
        .or(`pintura_fecha.gte.${todayStr},vaciado_fecha.gte.${todayStr},acabado_fecha.gte.${todayStr},cedi_fecha.gte.${todayStr},transito_fecha.gte.${todayStr},estado.eq.Digitado,estado.eq.Transito`)
        .order('vaciado_fecha', { ascending: false })
        .limit(10000)

    if (error) {
        console.error('Error fetching registros trazabilidad hoy:', error)
        return []
    }

    return data || []
}

// Indicadores del encabezado de piso FV: lo de getRegistrosTrazabilidadHoy más lo pulido y lo puesto en guacal hoy
// (consulta aparte para no cambiar el historial de Pintura, que lista lo que devuelve getRegistrosTrazabilidadHoy)
export async function getRegistrosTrazabilidadHoyMetricas(): Promise<RegistroTrazabilidad[]> {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayStr = today.toISOString()

    const { data, error } = await supabase
        .from('query_trazabilidad_fv')
        .select('*')
        .or(`pintura_fecha.gte.${todayStr},vaciado_fecha.gte.${todayStr},pulido_fecha.gte.${todayStr},acabado_fecha.gte.${todayStr},empaque_fecha.gte.${todayStr},cedi_fecha.gte.${todayStr},transito_fecha.gte.${todayStr},estado.eq.Digitado,estado.eq.Transito`)
        .limit(10000)

    if (error) {
        console.error('Error fetching registros trazabilidad hoy (métricas):', error)
        return []
    }

    return data || []
}

export async function getRegistrosTrazabilidadActivos(): Promise<RegistroTrazabilidad[]> {
    const { data, error } = await supabase
        .from('query_trazabilidad_fv')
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
        .from('query_trazabilidad_fv')
        .select('*')
        .eq('orden_fabricacion', ordenFabricacion)
        .order('pintura_fecha', { ascending: false })

    if (error) {
        console.error('Error fetching registros trazabilidad por orden:', error)
        return []
    }

    return data || []
}

export async function getMoldesDisponibles(moldeSku: string): Promise<Molde[]> {
    const { data, error } = await supabase
        .from('query_moldes')
        .select('*')
        .eq('estado', 'Disponible')
        .eq('molde_sku', moldeSku)
        .order('vueltas_actuales', { ascending: true })

    if (error) {
        console.error('Error fetching moldes disponibles:', error)
        return []
    }

    return data || []
}

export async function getAllMoldes(): Promise<Molde[]> {
    // El nombre propio de cada molde (moldes.nombre_articulo) no viene en la vista: sirve para descartar moldes
    // asignados por error a otro tipo de molde
    const [{ data, error }, crudos] = await Promise.all([
        supabase.from('query_moldes').select('*').neq('estado', 'Destruido'),
        supabase.from('moldes').select('id, nombre_articulo').neq('estado', 'Destruido')
    ])

    if (error) {
        console.error('Error fetching all moldes:', error)
        return []
    }
    const nombre = new Map((crudos.data || []).map((r: any) => [r.id, r.nombre_articulo as string | null]))

    return (data || []).map((m: any) => ({
        ...m,
        nombre_articulo: m.nombre_articulo ?? nombre.get(m.id) ?? null,
        molde_sku: m.molde_sku || m.tipo_molde_sku || '',
        molde_descripcion: m.molde_descripcion || m.nombre_articulo || ''
    }))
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
    // 1. Obtener orden de fabricación
    const { data: orden, error: ordenError } = await supabase
        .from('ordenes_fabricacion_fv')
        .select('*')
        .eq('id', pinturaData.orden_fabricacion_id)
        .single()

    if (ordenError || !orden) {
        throw new Error(`Error al buscar la orden: ${ordenError?.message || 'No encontrada'}`)
    }

    // 1.1 Verificar piezas ya registradas
    const { count, error: countError } = await supabase
        .from('trazabilidad_fv')
        .select('*', { count: 'exact', head: true })
        .eq('orden_fabricacion_id', pinturaData.orden_fabricacion_id)

    if (!countError) {
        const piezasRegistradas = count || 0
        const piezasPermitidas = orden.cantidad || orden.programado || 0

        if (piezasRegistradas >= piezasPermitidas && piezasPermitidas > 0) {
            throw new Error(`Acción bloqueada: La orden ${orden.orden_fabricacion} ya completó la sumatoria máxima de sus ${piezasPermitidas} piezas (${piezasRegistradas} registradas en etapas).`)
        }
    }

    // 2. Obtener masa teórica
    let masa = orden.producto_masa || 0
    if (!masa && orden.producto_sku) {
        const { data: producto } = await supabase
            .from('productos')
            .select('masa')
            .eq('producto_sku', orden.producto_sku)
            .maybeSingle()
        if (producto) masa = producto.masa || 0
    }
    if (!masa) masa = 0

    // 3. Obtener información del molde
    const { data: molde, error: moldeError } = await supabase
        .from('query_moldes')
        .select('*')
        .eq('id', pinturaData.molde_id)
        .single()

    if (moldeError || !molde) {
        throw new Error('Error al obtener información del molde.')
    }

    // 4. Buscar el ID numérico del usuario
    let userId: number | null = null

    const { data: userByCorreo } = await supabase
        .from('usuarios')
        .select('id')
        .eq('correo', pinturaData.usuario_email || '')
        .maybeSingle()
    
    if (userByCorreo) {
        userId = userByCorreo.id
    }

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
        throw new Error(`No se encontró el usuario. Correo: ${pinturaData.usuario_email}.`)
    }

    // 5. Verificar proceso del molde (en Fibra no es restrictivo; se permite continuar)
    const { data: trazaReciente, error: trazaError } = await supabase
        .from('trazabilidad_fv')
        .select('estado')
        .eq('molde_id', molde.id)
        .order('pintura_fecha', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (!trazaError && trazaReciente && (trazaReciente.estado === 'Pintura' || trazaReciente.estado === 'Vaciado')) {
        console.warn(`Aviso Fibra: El molde ${molde.serial} tiene registro previo en ${trazaReciente.estado}, pero se permite continuar según configuración operativa.`)
    }

    // 6. Actualizar molde
    const now = new Date()
    const vueltasNuevas = (molde.vueltas_actuales || 0) + 1
    let avisoMolde: string | null = null
    const { error: updateError } = await supabase
        .from('moldes')
        .update({
            estado: 'En uso',
            vueltas_actuales: vueltasNuevas,
            vueltas_acumuladas: (molde.vueltas_acumuladas || 0) + 1,
            modificado_por: pinturaData.usuario_email,
            modified_at: now.toISOString()
        })
        .eq('id', pinturaData.molde_id)

    if (updateError) {
        // Los triggers de desmanchado de la tabla moldes (llevan el molde a Registro moldes, BD_moldes) pueden fallar
        // cuando el molde llega a sus vueltas. La pieza se registra igual: se marca el molde En uso sin sumar la vuelta
        // (así no se vuelve a disparar el trigger) y se avisa que hay que sacar el molde a desmanchar.
        if (!/BD_moldes|FECHA|of type date|desmanch/i.test(updateError.message || '')) {
            throw new Error(`Error al actualizar el molde: ${updateError.message}`)
        }
        console.error('Trigger de desmanchado falló al sumar la vuelta:', updateError)
        const { error: e2 } = await supabase.from('moldes')
            .update({ estado: 'En uso', modificado_por: pinturaData.usuario_email, modified_at: now.toISOString() })
            .eq('id', pinturaData.molde_id)
        if (e2) throw new Error(`Error al actualizar el molde: ${e2.message}`)
        avisoMolde = `El molde ${molde.serial} llegó a sus vueltas: SE DEBE SACAR A DESMANCHAR.\n\n` +
            `La pieza se registró, pero no se pudo sumar la vuelta ni pasar el molde a Registro moldes ` +
            `(error en la base de datos: ${updateError.message}). Avise para que lo registren a mano.`
    } else {
        // ¿El molde quedó para desmanchar? (los triggers lo pasan a "Por desmanchar" o "En reparacion" al llegar a sus vueltas)
        const { data: despues } = await supabase.from('moldes')
            .select('estado, vueltas_actuales, Vueltas_Desmanchado, Vuletas_MTO').eq('id', pinturaData.molde_id).maybeSingle()
        const d = despues as { estado?: string; vueltas_actuales?: number; Vueltas_Desmanchado?: number; Vuletas_MTO?: number } | null
        const limite = Number(d?.Vueltas_Desmanchado || d?.Vuletas_MTO || 0)
        if (d && (d.estado === 'Por desmanchar' || d.estado === 'En reparacion' || (limite > 0 && vueltasNuevas >= limite))) {
            avisoMolde = `El molde ${molde.serial} llegó a sus vueltas${limite ? ` (${vueltasNuevas} de ${limite})` : ''}: ` +
                `SE DEBE SACAR A DESMANCHAR.\n\nLa pieza quedó registrada.`
        }
    }

    // 7. Generar registrer
    const timestamp = now.toISOString().replace(/[-:T.]/g, '').slice(0, 14)
    const registrer = `${timestamp}${molde.serial}`

    // 8. INSERT en trazabilidad_fv
    const insertPayload = {
        pintura_fecha: now.toISOString(),
        orden_fabricacion_id: pinturaData.orden_fabricacion_id,
        molde_id: pinturaData.molde_id,
        pintura_user_id: userId,
        pintura_linea: pinturaData.linea,
        contramolde: false,
        enviar_reparar_molde: false,
        registrer: registrer,
        estado: 'Pintura',
        kilos_vaciados: masa
    }

    const { data, error: insertError } = await supabase
        .from('trazabilidad_fv')
        .insert(insertPayload)
        .select()
        .single()

    if (insertError) {
        console.error('Error completo de Supabase:', JSON.stringify(insertError))
        throw new Error(`Error al crear registro: [${insertError.code}] ${insertError.message || JSON.stringify(insertError)}`)
    }

    return { ...data, aviso_molde: avisoMolde }
}

export async function eliminarRegistroPintura(registrer: string, moldeSerial: string) {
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
        .from('trazabilidad_fv')
        .delete()
        .eq('registrer', registrer)

    if (deleteError) {
        throw new Error(`Error al eliminar registro: ${deleteError.message}`)
    }
}
