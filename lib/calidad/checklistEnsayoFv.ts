// Checklist del ensayo de la bañera (Inspección 2 · Ensayo de Calidad FV), tomado de "Lista de chequeo visual para
// jacuzzis" F-P-36 V.9, pestaña "ensayo" (03/12/2026). Cada punto: SI / NO / N.A. + observación; algunos piden además
// el # de serie, el voltaje, la cantidad o el lado del faldón.

export type Respuesta = 'SI' | 'NO' | 'NA' | ''
export type ExtraPunto = 'serie' | 'voltaje' | 'cantidad' | 'lado'
export type PuntoChecklist = { id: string; texto: string; extra?: ExtraPunto; ayuda?: string }
export type SeccionChecklist = { id: string; titulo: string; puntos: PuntoChecklist[] }

export const CHECKLIST_ENSAYO: SeccionChecklist[] = [
    {
        id: '1', titulo: '1. Según la orden de producción', puntos: [
            { id: '1.1', texto: 'Tiene el plano' },
            { id: '1.2', texto: 'Está ubicado el equipo según el plano' },
            { id: '1.3', texto: 'El jacuzzi es llenado por Tee' },
            { id: '1.4', texto: 'Información completa en la etiqueta de trazabilidad' },
        ],
    },
    {
        id: '2', titulo: '2. Funcionamiento', puntos: [
            { id: '2.1', texto: 'Funcionan los hidrojets (girar varias veces)' },
            { id: '2.2', texto: 'Verificar el caudal de salida en hidrojets' },
            { id: '2.3', texto: 'Funcionan los microjets' },
            { id: '2.4', texto: 'El blower del hidroaéreo funciona' },
            { id: '2.4.1', texto: 'Funcionan los jets de aire' },
            { id: '2.5', texto: 'Funciona la motobomba' },
            { id: '2.5.1', texto: 'Motobomba a 110V / 220V', extra: 'voltaje' },
            { id: '2.5.2', texto: 'Regulador de aire (girar varias veces)' },
            { id: '2.6', texto: 'Lleva la caja de control' },
            { id: '2.6.1', texto: '¿Las prensaestopas están bien ajustadas?' },
            { id: '2.6.2', texto: '¿El panel funciona?' },
            { id: '2.6.3', texto: '¿Las roscas del panel están a tope?' },
            { id: '2.6.4', texto: '¿Se programó el panel según la descripción del producto? (Multipersonales)', extra: 'cantidad' },
            { id: '2.6.5', texto: '¿Está conectado a la red?' },
            { id: '2.7', texto: '¿Lleva mantenedor?' },
            { id: '2.7.1', texto: 'Bombillo de mantenedor encendido', extra: 'serie' },
            { id: '2.8', texto: '¿Lleva termostato digital 10A para calentador?' },
            { id: '2.8.1', texto: '¿El termostato está bien programado?', ayuda: '10n 36.7°C / 10f 36.8°C · 20n 36.7°C / 20f 36.8°C' },
            { id: '2.9', texto: 'Las luces de la cromoterapia cambian al tiempo', extra: 'serie' },
            { id: '2.10', texto: 'Verificar que la manguera roja (caliente) esté a la derecha y la azul (fría) a la izquierda' },
            { id: '2.11', texto: 'El tapón automático sube y baja al accionar el botón' },
        ],
    },
    {
        id: '3', titulo: '3. Fugas en el sistema de mangueras', puntos: [
            { id: '3.1', texto: 'Fugas en hidrojets' },
            { id: '3.2', texto: 'Fugas en microjets' },
            { id: '3.3', texto: 'Fuga en Tee' },
            { id: '3.4', texto: 'Fugas en el desagüe' },
            { id: '3.5', texto: 'Fuga en mangueras en tubería PVC' },
            { id: '3.6', texto: 'Fugas en la teleducha' },
            { id: '3.7', texto: 'Fugas en la cascada' },
            { id: '3.8', texto: 'Fuga en cromoterapias' },
            { id: '3.9', texto: 'Fuga en succión' },
            { id: '3.10', texto: 'Fugas en jets de aire' },
            { id: '3.11', texto: 'Fugas en mangueras de grifería' },
            { id: '3.12', texto: 'Fugas en motobomba' },
            { id: '3.13', texto: 'Fugas cuando el producto NO está funcionando' },
            { id: '3.14', texto: '¿Fugas en tapón M 66304?' },
            { id: '3.15', texto: '¿Tuerca en el desagüe está reventada?' },
            { id: '3.16', texto: 'Halar manguera del desagüe (garantizar empaque)' },
            { id: '3.17', texto: 'Segundo ensayo para verificación de fugas (si aplica)' },
            { id: '3.18', texto: 'Al finalizar el ensayo, ¿queda agua estancada al realizar el vaciado? (verificar desniveles en la evacuación del agua)' },
        ],
    },
    {
        id: '4', titulo: '4. Verificación de accesorios', puntos: [
            { id: '4.1', texto: 'Están completos los accesorios según la lista de empaque' },
            { id: '4.2', texto: 'Sticker en la manguera de succión' },
            { id: '4.3', texto: 'Sticker de precaución de los hidrojets' },
            { id: '4.4', texto: 'Se sujeta con las correas de amarre la manguera de succión' },
            { id: '4.5', texto: 'Se sujeta con las correas de amarre el cableado del equipo' },
            { id: '4.6', texto: 'Se sujeta con las correas de amarre las mangueras de la grifería' },
        ],
    },
    {
        id: '5', titulo: '5. Verificación del faldón', puntos: [
            { id: '5.1', texto: 'El jacuzzi lleva faldón' },
            { id: '5.2', texto: 'Faldón izquierdo / derecho', extra: 'lado' },
            { id: '5.2.1', texto: 'Se instaló el faldón según lo indicado en el plano' },
        ],
    },
]

export const PUNTOS_ENSAYO = CHECKLIST_ENSAYO.flatMap(s => s.puntos)

// corregido: si el punto quedó en NO, si el problema se corrigió en el ensayo (SI / NO)
export type RespuestaPunto = { r: Respuesta; obs?: string; serie?: string; voltaje?: string; cantidad?: string; lado?: string; corregido?: 'SI' | 'NO' | '' }
export type ChecklistEnsayo = {
    formato: 'F-P-36 V.9'
    fecha_fabricacion?: string
    hora_inicial?: string
    hora_final?: string
    responsable_ensamble?: string
    responsable_ensayo?: string
    responsable_revision?: string
    pedido?: string
    respuestas: Record<string, RespuestaPunto>
}

export const checklistVacio = (): ChecklistEnsayo => ({ formato: 'F-P-36 V.9', respuestas: {} })

/** Puntos sin responder (todos deben quedar en SI, NO o N.A.) */
export const puntosSinResponder = (c: ChecklistEnsayo) => PUNTOS_ENSAYO.filter(p => !c.respuestas[p.id]?.r)

/** Puntos en NO sin decir si se corrigió */
export const noSinCorreccion = (c: ChecklistEnsayo) => PUNTOS_ENSAYO.filter(p => c.respuestas[p.id]?.r === 'NO' && !c.respuestas[p.id]?.corregido)

/** Puntos en NO que NO se corrigieron: la bañera no puede pasar a la Inspección 3 (va a Reparación o Destrucción) */
export const noSinCorregir = (c: ChecklistEnsayo | null | undefined) => PUNTOS_ENSAYO.filter(p => c?.respuestas?.[p.id]?.r === 'NO' && c?.respuestas?.[p.id]?.corregido !== 'SI')

/** Resumen para el histórico: cuántos SI / NO / N.A. y cuáles NO */
export function resumenChecklist(c: ChecklistEnsayo | null | undefined) {
    const r = c?.respuestas || {}
    const no = PUNTOS_ENSAYO.filter(p => r[p.id]?.r === 'NO')
    return {
        si: PUNTOS_ENSAYO.filter(p => r[p.id]?.r === 'SI').length,
        no: no.length,
        na: PUNTOS_ENSAYO.filter(p => r[p.id]?.r === 'NA').length,
        corregidos: no.filter(p => r[p.id]?.corregido === 'SI').length,
        puntosNo: no.map(p => `${p.id} ${p.texto}${r[p.id]?.obs ? ` (${r[p.id]!.obs})` : ''} — ${r[p.id]?.corregido === 'SI' ? 'corregido' : 'sin corregir'}`),
    }
}
