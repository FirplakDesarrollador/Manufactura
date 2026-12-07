// Calidad FV por etapas (03/12/2026). La pieza (registro de trazabilidad_fv, clave "registrer") se inspecciona en 3 etapas:
//   1 · Acabado 1  → antes no tenía notificación: la inspección queda como su registro (la pieza sigue en estado 'Ensayo')
//   2 · Ensayo     → reemplaza "Registrar Ensayo" de producción: pasa a Guacales, Reparación o Destrucción
//   3 · Huacales   → reemplaza "Registrar Guacal" de producción: pasa a Empaque (pendiente de digitar) o Reparación
// Los defectos son ACUMULATIVOS: cada inspección guarda en fv_reporte_defectos solo los defectos nuevos de esa etapa
// (etapa, registrer, destino); la pieza muestra lo marcado en las etapas anteriores, con quién y cuándo.
// El movimiento manual de Administración (y del Mapa de procesos) no se toca: sigue moviendo la pieza a cualquier proceso.

import { supabase } from '@/lib/supabase'
import { registrarEnsayoConDestino } from '@/lib/supabase/queries/fibra_ensayo'
import { registrarEmpaque } from '@/lib/supabase/queries/fibra_empaque'
import { revisarEntrega } from '@/lib/fibra/revisionEntrega'
import { noSinCorregir, type ChecklistEnsayo } from '@/lib/calidad/checklistEnsayoFv'

export type EtapaFv = 1 | 2 | 3
export type DestinoFv = 'Continua' | 'Guacales' | 'Empaque' | 'Reparacion' | 'Destruccion'

export const ETAPAS_FV: Record<EtapaFv, {
    nombre: string; corto: string; proceso: string
    estados: string[]                                  // estados de la pieza que se inspeccionan en esta etapa
    destinos: { id: DestinoFv; label: string }[]        // el primero es el normal
}> = {
    1: {
        nombre: 'Inspección 1 · Acabado 1', corto: 'Insp. 1', proceso: 'Acabado 1', estados: ['Ensayo'],
        destinos: [{ id: 'Continua', label: 'Continúa a Ensamble / Ensayo' }, { id: 'Reparacion', label: 'Enviar a Reparación' }],
    },
    2: {
        nombre: 'Inspección 2 · Ensayo', corto: 'Insp. 2', proceso: 'Ensayo', estados: ['Ensayo'],
        destinos: [{ id: 'Guacales', label: 'Pasa a Huacales' }, { id: 'Reparacion', label: 'Enviar a Reparación' }, { id: 'Destruccion', label: 'Destrucción' }],
    },
    3: {
        // Ensayo también: la inspección 2 no siempre se hace (la bañera puede ir directo de la inspección 1 a la 3)
        nombre: 'Inspección 3 · Huacales', corto: 'Insp. 3', proceso: 'Huacales', estados: ['Guacales', 'Acabado', 'Ensayo'],
        destinos: [{ id: 'Empaque', label: 'Registrar guacal (pasa a Digitado)' }, { id: 'Reparacion', label: 'Enviar a Reparación' }],
    },
}

export type PiezaFv = { registrer: string; molde_serial: string; molde_descripcion: string; estado: string; orden_fabricacion: string; producto_descripcion: string }
// noSinCorregir: puntos del checklist del ensayo (inspección 2) que quedaron en NO sin corregir
export type InspeccionPrevia = { id: number; created_at: string; etapa: number | null; defectos: string[]; destino: string | null; usuario: string; noSinCorregir: string[] }

// Unidad de una OF que NO tiene piezas en el control de piso (OF escrita a mano o piezas sin registrar) (05/12/2026):
// el inspector escoge "Unidad N de M" y los defectos quedan en esa unidad (nunca generales de la OF).
export const unidadSinPiso = (of: string, n: number) => `OF-${of}-U${n}`
export const esUnidadSinPiso = (r: string | null | undefined) => !!r && /^OF-.+-U\d+$/.test(r)
export const numeroUnidadSinPiso = (r: string) => Number(r.match(/-U(\d+)$/)?.[1] || 0)

/** Nombre del estado del control de piso para Calidad */
export const NOMBRE_ESTADO_FV: Record<string, string> = {
    Pintura: 'Pintura', Vaciado: 'Vaciado', Desgelcada: 'Vaciado', Herrajes: 'Herrajes', Pulido: 'Pulido',
    Ensayo: 'Insp. 1 / 2 · Ensayo', Acabado: 'Insp. 1 / 2 · Ensayo', Guacales: 'Insp. 3 · Huacales', Empaque: 'Digitado', Digitado: 'Digitado',
    Transito: 'Tránsito', Cedi: 'CEDI', Reparacion: 'Reparación', Reparacion_larga: 'Reparación larga', Saldo: 'Saldo', Destruccion: 'Destrucción',
}

/** Todas las unidades (piezas) de la OF en el control de piso, en cualquier proceso */
export async function piezasTodasDeOf(of: string): Promise<PiezaFv[]> {
    const { data, error } = await supabase.from('query_trazabilidad_fv')
        .select('registrer, molde_serial, molde_descripcion, estado, orden_fabricacion, producto_descripcion')
        .eq('orden_fabricacion', of)
    if (error) throw new Error(error.message)
    return ((data || []) as PiezaFv[]).filter(p => p.registrer).sort((a, b) => String(a.molde_serial).localeCompare(String(b.molde_serial), 'es', { numeric: true }) || String(a.registrer).localeCompare(String(b.registrer)))
}

/** Etapas de Calidad (1, 2, 3) que ya tiene cada pieza */
export async function etapasPorPieza(registrers: string[]): Promise<Map<string, number[]>> {
    const out = new Map<string, number[]>()
    const unicos = [...new Set(registrers.filter(Boolean))]
    for (let i = 0; i < unicos.length; i += 200) {
        const { data, error } = await supabase.from('fv_reporte_defectos').select('registrer, etapa').in('registrer', unicos.slice(i, i + 200)).not('etapa', 'is', null)
        if (error) throw new Error(error.message)
        ;((data || []) as { registrer: string; etapa: number }[]).forEach(r => {
            const l = out.get(r.registrer) || []
            if (!l.includes(r.etapa)) l.push(r.etapa)
            out.set(r.registrer, l.sort())
        })
    }
    return out
}

/** Piezas de la OF que están en el proceso de la etapa */
export async function piezasDeOf(of: string, etapa: EtapaFv): Promise<PiezaFv[]> {
    const { data, error } = await supabase.from('query_trazabilidad_fv')
        .select('registrer, molde_serial, molde_descripcion, estado, orden_fabricacion, producto_descripcion')
        .eq('orden_fabricacion', of).in('estado', ETAPAS_FV[etapa].estados)
    if (error) throw new Error(error.message)
    return ((data || []) as PiezaFv[]).filter(p => p.registrer).sort((a, b) => String(a.molde_serial).localeCompare(String(b.molde_serial), 'es', { numeric: true }))
}

const nombreDefecto = (d: unknown) => (typeof d === 'string' ? d : String((d as { defecto?: string })?.defecto || '')).trim()

/** Inspecciones anteriores de la pieza; o, si no hay pieza (OF sin piezas en el proceso o escrita a mano), las de la OF sin pieza */
export async function inspeccionesDePieza(registrer: string, of?: string): Promise<InspeccionPrevia[]> {
    let q = supabase.from('fv_reporte_defectos').select('id, created_at, etapa, defecto, destino, create_by, checklist')
    q = registrer ? q.eq('registrer', registrer) : q.eq('orden_fabricacion', of || '').is('registrer', null).not('etapa', 'is', null)
    const { data, error } = await q.order('created_at')
    if (error) throw new Error(/etapa|registrer|destino/.test(error.message) ? 'Falta ejecutar calidad_fv_inspecciones.sql en Supabase.' : error.message)
    const filas = (data || []) as { id: number; created_at: string; etapa: number | null; defecto: unknown; destino: string | null; create_by: number | null; checklist?: unknown }[]
    const ids = [...new Set(filas.map(f => f.create_by).filter(Boolean))] as number[]
    const { data: us } = ids.length ? await supabase.from('usuarios').select('id, nombre').in('id', ids) : { data: [] }
    const nom = new Map(((us || []) as { id: number; nombre: string }[]).map(u => [u.id, u.nombre]))
    return filas.map(f => ({
        id: f.id, created_at: f.created_at, etapa: f.etapa, destino: f.destino, usuario: (f.create_by && nom.get(f.create_by)) || '—',
        defectos: (Array.isArray(f.defecto) ? f.defecto : []).map(nombreDefecto).filter(Boolean),
        noSinCorregir: noSinCorregir(f.checklist as ChecklistEnsayo | null).map(p => `${p.id} ${p.texto}`),
    }))
}

/** De una lista de piezas, cuáles ya tienen inspección en la etapa */
export async function piezasInspeccionadas(etapa: EtapaFv, registrers: string[]): Promise<Set<string>> {
    const out = new Set<string>()
    for (let i = 0; i < registrers.length; i += 200) {
        const { data } = await supabase.from('fv_reporte_defectos').select('registrer').eq('etapa', etapa).in('registrer', registrers.slice(i, i + 200))
        ;((data || []) as { registrer: string }[]).forEach(r => out.add(r.registrer))
    }
    return out
}

/** Notificación en el control de piso según la etapa y el destino que decidió el inspector */
export async function notificarInspeccion(registrer: string, usuarioEmail: string, etapa: EtapaFv, destino: DestinoFv, of?: string) {
    const aReparacion = async () => {
        const { error } = await supabase.from('trazabilidad_fv').update({ estado: 'Reparacion' }).eq('registrer', registrer)
        if (error) throw new Error(`No se pudo pasar la pieza a Reparación: ${error.message}`)
    }
    if (etapa === 1) { if (destino === 'Reparacion') await aReparacion(); return }
    if (etapa === 2) { await registrarEnsayoConDestino(registrer, usuarioEmail, destino === 'Reparacion' ? 'Reparacion' : destino === 'Destruccion' ? 'Destruccion' : 'Guacales'); return }
    if (destino === 'Reparacion') { await aReparacion(); return }
    await registrarEmpaque(registrer, usuarioEmail)
    if (of) revisarEntrega(of)   // componentes para la entrega (en segundo plano), como hacía "Registrar Guacal"
}

/** Bañeras para la Inspección 2 · Ensayo: las que ya tienen la inspección 1 (por pieza o por OF) y aún no tienen la 2.
 *  Las de pieza deben seguir en el control de piso en el proceso de Ensayo. Últimos 60 días. */
export type BaneraEnsayo = { clave: string; of: string; registrer: string; molde: string; referencia: string; producto_id: number | null; insp1: string }
export async function banerasParaEnsayo(): Promise<BaneraEnsayo[]> {
    const desde = new Date(Date.now() - 60 * 86400000).toISOString()
    const { data, error } = await supabase.from('fv_reporte_defectos')
        .select('created_at, etapa, registrer, orden_fabricacion, molde_serial, producto_id, producto:fv_referencias (Referencia)')
        .in('etapa', [1, 2]).gte('created_at', desde).order('created_at', { ascending: false }).limit(3000)
    if (error) throw new Error(error.message)
    const m = new Map<string, BaneraEnsayo & { con2: boolean }>()
    for (const r of (data || []) as any[]) {
        if (!r.registrer && !r.orden_fabricacion) continue
        const clave = r.registrer ? `p:${r.registrer}` : `of:${r.orden_fabricacion}`
        let b = m.get(clave)
        if (!b) {
            b = { clave, of: String(r.orden_fabricacion || ''), registrer: r.registrer || '', molde: r.molde_serial || '', referencia: (Array.isArray(r.producto) ? r.producto[0] : r.producto)?.Referencia || '', producto_id: r.producto_id ?? null, insp1: '', con2: false }
            m.set(clave, b)
        }
        if (r.etapa === 2) b.con2 = true
        if (r.etapa === 1 && !b.insp1) b.insp1 = r.created_at
    }
    let lista = [...m.values()].filter(b => b.insp1 && !b.con2)
    // Las de pieza: solo si la pieza sigue en Ensayo en el control de piso
    const regs = lista.filter(b => b.registrer && !esUnidadSinPiso(b.registrer)).map(b => b.registrer)
    if (regs.length) {
        const enEnsayo = new Set<string>()
        for (let i = 0; i < regs.length; i += 200) {
            const { data: t } = await supabase.from('query_trazabilidad_fv').select('registrer').in('registrer', regs.slice(i, i + 200)).eq('estado', 'Ensayo')
            ;((t || []) as { registrer: string }[]).forEach(x => enEnsayo.add(x.registrer))
        }
        lista = lista.filter(b => !b.registrer || esUnidadSinPiso(b.registrer) || enEnsayo.has(b.registrer))
    }
    return lista.sort((a, b) => a.insp1.localeCompare(b.insp1)).map(({ con2, ...b }) => b)   // la más antigua primero
}
