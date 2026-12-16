import { GRUPOS_SAP_MARMOL } from '@/lib/calidad/skuSapMs'

// Referencias activas de Mármol en SAP con sus kilos: MEZCLA POLIMERO COLADO (PINP01-…) de la lista de materiales.
// Solo estos comienzos de código tienen mezcla (revisado el 16/12/2026 en las 10.606 listas VBAN, VCOC y VROP).
export const PREFIJOS_MS = ['VBAN01', 'VBAN02', 'VBAN28', 'VBAN29', 'VBAN34', 'VCOC04', 'VCOC05', 'VROP01', 'VROP02', 'VROP06', 'VROP14']

export interface GrupoSap { Number: number; GroupName: string }
export interface ItemMs { ItemCode: string; ItemName: string | null; ItemsGroupCode: number; Valid?: string; Frozen?: string; ValidFrom?: string | null; ValidTo?: string | null }
export interface ArbolMs { TreeCode: string; Quantity?: number; ProductTreeLines?: { ItemCode?: string; ItemName?: string; Quantity?: number }[] }
export interface PesoMs { sku: string; descripcion: string; kilos: number }

export function kilosMezcla(arbol: ArbolMs): number | null {
    const base = Number(arbol.Quantity) > 0 ? Number(arbol.Quantity) : 1
    const suma = (arbol.ProductTreeLines || [])
        .filter(l => /^PINP01/i.test(String(l.ItemCode || '')) || /MEZCLA\s+POLIMERO/i.test(String(l.ItemName || '')))
        .reduce((a, l) => a + (Number(l.Quantity) || 0), 0) / base
    return suma > 0 ? Math.round(suma * 100) / 100 : null
}

export function armarPesosMs(grupos: GrupoSap[], items: ItemMs[], arboles: ArbolMs[], hoy: string): PesoMs[] {
    const deMarmol = new Set(grupos.filter(g => GRUPOS_SAP_MARMOL.includes(g.GroupName)).map(g => g.Number))
    const kilos = new Map(arboles.map(a => [a.TreeCode, kilosMezcla(a)]))
    const salida = new Map<string, PesoMs>()
    for (const it of items) {
        const desde = it.ValidFrom?.slice(0, 10), hasta = it.ValidTo?.slice(0, 10)
        const activo = it.Valid === 'tYES' && it.Frozen === 'tNO' && !(desde && hoy < desde) && !(hasta && hoy > hasta)
        const kg = kilos.get(it.ItemCode)
        if (!activo || !deMarmol.has(it.ItemsGroupCode) || !kg) continue
        salida.set(it.ItemCode, { sku: it.ItemCode, descripcion: (it.ItemName || '').replace(/\s+/g, ' ').trim() || it.ItemCode, kilos: kg })
    }
    return [...salida.values()]
}
