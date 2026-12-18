import { supabase } from '@/lib/supabase';
import { supabaseTH } from '@/lib/mtto-autonomo/supabaseTH';

// Ausentismos del Informe de Turno que pasan solos a la app de Talento Humano (tabla "ausentismos" de TH),
// para que el supervisor no haga doble registro (11/12/2026).
// - Incapacidad: si trae tipo, código y constancia se crea completa; si falta algo queda "Pendiente" y TH la completa.
// - Motivos que TH tiene igual se pasan con ese nombre; el resto queda "Pendiente" con el motivo del informe en las observaciones.
// - La función de TH no crea dos registros de la misma persona en fechas que se cruzan.

export const MOTIVO_INCAPACIDAD = 'Incapacitado';
export const TIPOS_INCAPACIDAD = ['Incapacidad Enfermedad General', 'Incapacidad ARL', 'Incapacidad Accidente de Tránsito'];

export interface RegistroTH { id: number; motivo: string; existente?: boolean }
export interface CamposAusentismoTH {
    tipoIncapacidad?: string;
    codigo?: string;
    diagnostico?: string; // descripción del código CIE-10 elegido
    descontar?: boolean;  // "Descontar de nómina" de la app de TH (el tiempo no se remunera)
    soporte?: string;     // URL de la constancia
    comentario?: string;  // nota del supervisor que va a Observaciones de TH
    desde?: string;       // primer día de la incapacidad (yyyy-mm-dd); por defecto el día del informe
    hasta?: string;       // último día de la incapacidad (yyyy-mm-dd); por defecto el día del informe
    th?: RegistroTH;      // registro creado en Talento Humano
    errorTh?: string;
}

const MOTIVOS_IGUALES: Record<string, string> = {
    'permiso': 'Permiso',
    'calamidad doméstica': 'Calamidad Domestica',
    'vacaciones': 'Vacaciones',
    'licencia': 'Licencia'
};

export const esIncapacidad = (motivo: string) => motivo.trim().toLowerCase().startsWith('incapacit');
export const incapacidadCompleta = (x: CamposAusentismoTH) => !!(x.tipoIncapacidad && x.codigo?.trim() && x.soporte);

// Motivo con que queda en TH
export function motivoTH(motivo: string, x: CamposAusentismoTH): string {
    if (esIncapacidad(motivo)) return incapacidadCompleta(x) ? x.tipoIncapacidad! : 'Pendiente';
    return MOTIVOS_IGUALES[motivo.trim().toLowerCase()] || 'Pendiente';
}

// Sube la constancia al almacenamiento de Manufactura y devuelve su enlace (TH guarda el enlace en "Datos adjuntos")
export async function subirSoporteIncapacidad(file: File): Promise<string> {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const ruta = `ausentismos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('fichas-media').upload(ruta, file, { contentType: file.type || undefined });
    if (error) throw new Error(`No se pudo subir la constancia: ${error.message}`);
    return supabase.storage.from('fichas-media').getPublicUrl(ruta).data.publicUrl;
}

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// Cédula de la persona por su nombre (empleados activos de TH; si hay varias con el mismo nombre se prefiere la de la planta)
async function cedulaDe(nombre: string, planta: string): Promise<number> {
    const n = nombre.trim();
    const { data, error } = await supabaseTH.from('empleados').select('id, nombreCompleto, planta').eq('activo', true).ilike('nombreCompleto', `%${n.split(/\s+/)[0]}%`).limit(500);
    if (error) throw new Error(`Talento Humano: ${error.message}`);
    const iguales = (data || []).filter(e => normal(e.nombreCompleto || '') === normal(n));
    const elegido = iguales.find(e => e.planta === planta) || (iguales.length === 1 ? iguales[0] : null);
    if (!elegido) throw new Error(iguales.length ? `Hay varias personas llamadas ${n}` : `No se encontró a ${n} en Talento Humano`);
    return Number(elegido.id);
}

// Crea (o encuentra) el ausentismo en TH para una fila del informe
export async function enviarAusentismoTH(fila: { nombre: string; motivo: string } & CamposAusentismoTH, fecha: string, planta: string, informe: string): Promise<RegistroTH> {
    const cedula = await cedulaDe(fila.nombre, planta);
    const motivo = motivoTH(fila.motivo, fila);
    const incap = esIncapacidad(fila.motivo);
    const desde = incap && fila.desde ? fila.desde : fecha;
    const hasta = incap && fila.hasta && fila.hasta >= desde ? fila.hasta : (desde > fecha ? desde : fecha);
    const faltan = incap && !incapacidadCompleta(fila)
        ? [!fila.tipoIncapacidad && 'tipo', !fila.codigo?.trim() && 'código', !fila.soporte && 'constancia'].filter(Boolean).join(', ')
        : '';
    const dmy = (d: string) => d.split('-').reverse().join('/');
    const observaciones = [
        `${informe} del ${dmy(fecha)}: ${fila.motivo.trim()}`,
        incap && fila.tipoIncapacidad && !incapacidadCompleta(fila) ? fila.tipoIncapacidad : '',
        incap && fila.codigo?.trim() ? `Código ${fila.codigo.trim()}${fila.diagnostico ? ` (${fila.diagnostico})` : ''}` : '',
        incap && (desde !== fecha || hasta !== fecha) ? `Incapacidad del ${dmy(desde)} al ${dmy(hasta)}` : '',
        faltan ? `Pendiente por soportes: falta ${faltan}` : '',
        fila.comentario?.trim() ? `Comentario: ${fila.comentario.trim()}` : ''
    ].filter(Boolean).join(' · ');

    const { data: s } = await supabase.auth.getSession();
    const r = await fetch('/api/talento-humano/ausentismos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token || ''}` },
        body: JSON.stringify({
            cedula, motivo, inicio: desde, final: hasta, observaciones,
            codigo: incap ? fila.codigo?.trim() || null : null,
            adjunto: incap ? fila.soporte || null : null,
            descontar: !!fila.descontar
        })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `Talento Humano respondió ${r.status}`);
    return { id: Number(j.id), motivo, existente: !!j.existente };
}

// Envía a TH las filas que aún no están allá. Devuelve las filas con el resultado y un resumen para el mensaje.
export async function sincronizarAusentismosTH<T extends { nombre: string; motivo: string } & CamposAusentismoTH>(
    filas: T[], fecha: string, planta: string, informe: string
): Promise<{ filas: T[]; resumen: string }> {
    let creados = 0, pendientes = 0, ya = 0, fallas = 0;
    const out: T[] = [];
    for (const f of filas) {
        if (!f.nombre.trim() || !f.motivo.trim() || f.th) { out.push(f); continue; }
        try {
            const th = await enviarAusentismoTH(f, fecha, planta, informe);
            if (th.existente) ya++; else if (th.motivo === 'Pendiente') pendientes++; else creados++;
            out.push({ ...f, th, errorTh: undefined });
        } catch (e: any) {
            fallas++;
            out.push({ ...f, errorTh: e?.message || String(e) });
        }
    }
    const partes = [
        creados && `${creados} registrado(s)`,
        pendientes && `${pendientes} como Pendiente`,
        ya && `${ya} ya estaba(n)`,
        fallas && `${fallas} no se pudo(ieron) enviar`
    ].filter(Boolean);
    return { filas: out, resumen: partes.length ? ` Talento Humano: ${partes.join(', ')}.` : '' };
}

// Códigos de incapacidad (CIE-10) de Talento Humano que coinciden con el texto (código o descripción)
export interface CodigoCie10 { codigo: string; descripcion: string; frecuente?: boolean }
export async function buscarCie10(q: string): Promise<CodigoCie10[]> {
    if (q.trim().length < 2) return [];
    const { data: s } = await supabase.auth.getSession();
    const r = await fetch(`/api/talento-humano/cie10?q=${encodeURIComponent(q.trim())}`, { headers: { Authorization: `Bearer ${s.session?.access_token || ''}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `Talento Humano respondió ${r.status}`);
    return j.codigos || [];
}
