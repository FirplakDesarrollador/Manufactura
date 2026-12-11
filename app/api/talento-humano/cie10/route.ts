import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// Busca códigos de incapacidad (CIE-10) en Talento Humano para el Informe de Turno (11/12/2026).
// GET ?q=texto  → [{ codigo, descripcion }] (máx. 30), por código o por descripción.
// Solo usuarios con sesión; usa la función manufactura_buscar_cie10 con la clave TH_CLAVE_AUSENTISMOS.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const h = request.headers.get('authorization') || '';
    const token = h.toLowerCase().startsWith('bearer ') ? h.slice(7) : '';
    const { data: u, error: eu } = token ? await supabase.auth.getUser(token) : { data: null, error: true };
    if (eu || !u?.user) return NextResponse.json({ ok: false, error: 'Inicie sesión' }, { status: 401 });

    const url = process.env.NEXT_PUBLIC_TALENTO_HUMANO_URL;
    const key = process.env.NEXT_PUBLIC_TALENTO_HUMANO_ANON_KEY;
    const clave = process.env.TH_CLAVE_AUSENTISMOS;
    if (!url || !key || !clave) return NextResponse.json({ ok: false, error: 'Falta configurar la conexión con Talento Humano' }, { status: 503 });

    const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 60);
    if (q.length < 2) return NextResponse.json({ ok: true, codigos: [] });

    const r = await fetch(`${url}/rest/v1/rpc/manufactura_buscar_cie10`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_clave: clave, p_buscar: q }),
        cache: 'no-store'
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
        const msg = j?.message || `Talento Humano respondió ${r.status}`;
        const falta = /manufactura_buscar_cie10/.test(msg) && /(not find|does not exist)/i.test(msg);
        return NextResponse.json({ ok: false, error: falta ? 'Falta ejecutar th_cie10_desde_manufactura.sql en Talento Humano' : msg }, { status: 502 });
    }
    return NextResponse.json({ ok: true, codigos: Array.isArray(j) ? j : [] });
}
