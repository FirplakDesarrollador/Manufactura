import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// Crea un ausentismo en la app de Talento Humano desde el Informe de Turno (11/12/2026).
// POST { cedula, motivo, inicio, final, observaciones?, codigo?, adjunto?, descontar? }
// Solo usuarios con sesión en Manufactura. Llama la función manufactura_registrar_ausentismo de la base de TH,
// que exige la clave TH_CLAVE_AUSENTISMOS (solo en el servidor) y no duplica ausentismos de la misma persona y fechas.
export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export async function POST(request: Request) {
    const h = request.headers.get('authorization') || '';
    const token = h.toLowerCase().startsWith('bearer ') ? h.slice(7) : '';
    const { data: u, error: eu } = token ? await supabase.auth.getUser(token) : { data: null, error: true };
    if (eu || !u?.user) return NextResponse.json({ ok: false, error: 'Inicie sesión para registrar ausentismos' }, { status: 401 });

    const url = process.env.NEXT_PUBLIC_TALENTO_HUMANO_URL;
    const key = process.env.NEXT_PUBLIC_TALENTO_HUMANO_ANON_KEY;
    const clave = process.env.TH_CLAVE_AUSENTISMOS;
    if (!url || !key || !clave) return NextResponse.json({ ok: false, error: 'Falta configurar la conexión con Talento Humano (TH_CLAVE_AUSENTISMOS)' }, { status: 503 });

    const b = await request.json().catch(() => ({}));
    const cedula = Number(b.cedula);
    const motivo = texto(b.motivo, 80);
    if (!Number.isFinite(cedula) || cedula <= 0 || !motivo || !FECHA.test(b.inicio || '') || !FECHA.test(b.final || ''))
        return NextResponse.json({ ok: false, error: 'Datos del ausentismo incompletos' }, { status: 400 });
    const adjunto = texto(b.adjunto, 500);
    if (adjunto && !/^https:\/\//.test(adjunto)) return NextResponse.json({ ok: false, error: 'Enlace de la constancia no válido' }, { status: 400 });

    const r = await fetch(`${url}/rest/v1/rpc/manufactura_registrar_ausentismo`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            p_clave: clave, p_cedula: cedula, p_motivo: motivo, p_inicio: b.inicio, p_final: b.final,
            p_observaciones: texto(b.observaciones, 500), p_codigo: texto(b.codigo, 30), p_adjunto: adjunto,
            p_creado_por: u.user.email ?? null, p_descontar: b.descontar === true
        }),
        cache: 'no-store'
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
        const msg = j?.message || `Talento Humano respondió ${r.status}`;
        const falta = /manufactura_registrar_ausentismo/.test(msg) && /(not find|does not exist)/i.test(msg);
        return NextResponse.json({ ok: false, error: falta ? 'Falta ejecutar th_ausentismos_desde_manufactura.sql en Talento Humano' : msg }, { status: 502 });
    }
    return NextResponse.json({ ok: true, id: j?.id, existente: !!j?.existente });
}
