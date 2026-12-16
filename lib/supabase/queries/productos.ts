import { supabase } from '@/lib/supabase'
import { ProductoMS } from '@/types/pintura'

export async function getProductosMS(): Promise<ProductoMS[]> {
    const { data, error } = await supabase
        .from('query_productos_ms')
        .select('*')
        .order('producto_descripcion', { ascending: true })

    if (error) {
        console.error('Error fetching products:', error)
        return []
    }

    return data || []
}

/** Referencias activas y kilos de SAP (los actualiza /api/cron/parametros-ms cada lunes) */
export interface ProductoSapMs { sku: string; descripcion: string; kilos: number; kilos_anterior: number | null; cambio_at: string | null; actualizado_at: string }
export async function getProductosSapMs(): Promise<ProductoSapMs[]> {
    const { data, error } = await supabase.from('ms_productos_sap')
        .select('sku, descripcion, kilos, kilos_anterior, cambio_at, actualizado_at').eq('activo', true).order('sku').limit(1000)
    if (error) throw new Error(/ms_productos_sap/.test(error.message) ? 'Falta ejecutar parametros_ms_sap.sql en Supabase.' : error.message)
    return (data || []) as ProductoSapMs[]
}

export async function updateProductosBulk(
    ids: number[],
    data: {
        porcentaje_reduccion?: number,
        kilos_reduccion?: number,
        modified_by: string
    }
) {
    interface ProductUpdatePayload {
        modified_at: string
        modified_by: string
        porcentaje_reduccion?: number
        kilos_reduccion?: number
    }

    const updatePayload: ProductUpdatePayload = {
        modified_at: new Date().toISOString(),
        modified_by: data.modified_by
    }

    if (data.porcentaje_reduccion !== undefined) {
        updatePayload.porcentaje_reduccion = data.porcentaje_reduccion
    }

    if (data.kilos_reduccion !== undefined) {
        updatePayload.kilos_reduccion = data.kilos_reduccion
    }

    const { data: result, error } = await supabase
        .from('productos')
        .update(updatePayload)
        .in('id', ids)
        .select()

    if (error) {
        console.error('Error updating products bulk:', error)
        throw error
    }

    return result
}
