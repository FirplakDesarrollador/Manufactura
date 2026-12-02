import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { guardarResumenDiario, hoyColombia } from '@/lib/mantenimiento/resumenDiario';
import { sumarDiasIso } from '@/lib/mantenimiento/distribucionSemana';

// Barrido diario de las 6:00 a. m. hora Colombia (vercel.json: 11:00 UTC): guarda la foto de la ejecución de
// mantenimiento del día anterior (quién cerró, quién no, qué no se cumplió y novedades) en mant_resumen_diario.
// ?fecha=YYYY-MM-DD recalcula un día puntual (botón "Actualizar" de la pestaña Novedades).
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams.get('fecha');
    const fecha = p && /^\d{4}-\d{2}-\d{2}$/.test(p) ? p : sumarDiasIso(hoyColombia(), -1);
    const r = await guardarResumenDiario(supabase, fecha);
    return NextResponse.json({ success: true, fecha, totales: r.totales, novedades: r.novedades.length });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || String(e) }, { status: 500 });
  }
}
