import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { fotoEntrenamientoEstandarizado, fotoSupervisoresEE } from '@/lib/sistema-produccion/entrenamientoEstandarizado';

// Tarea de los domingos a las 11 p. m. (hora Colombia; vercel.json: lunes 04:00 UTC): toma la foto del Entrenamiento
// Estandarizado por planta (% de operarios en nivel L o U de la HILU) de la semana que termina y la guarda en
// sp_ee_semanal con la función sp_ee_guardar (las rutas del servidor no tienen sesión). Así ninguna semana queda sin
// dato aunque nadie abra el tablero, y la foto de esa semana queda "quemada" (las semanas pasadas no se recalculan).
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET() {
    // Fecha en Colombia (UTC-5): a las 04:00 UTC del lunes todavía es domingo en Colombia
    const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
    try {
        const { actual, errores } = await fotoEntrenamientoEstandarizado(hoy);
        if (errores.length) return NextResponse.json({ ok: false, fecha: hoy, errores }, { status: 500 });
        const { data, error } = await supabase.rpc('sp_ee_guardar', { p_filas: actual });
        if (error) return NextResponse.json({ ok: false, fecha: hoy, error: error.message }, { status: 500 });
        // Foto por supervisor (operarios directos): congela la historia por persona
        const { filas: sup, errores: errSup } = await fotoSupervisoresEE(hoy);
        if (errSup.length) return NextResponse.json({ ok: false, fecha: hoy, errores: errSup }, { status: 500 });
        const { data: dataSup, error: errorSup } = await supabase.rpc('sp_ee_sup_guardar', { p_filas: sup });
        if (errorSup) return NextResponse.json({ ok: false, fecha: hoy, error: errorSup.message }, { status: 500 });
        return NextResponse.json({ ok: true, fecha: hoy, semana: actual[0]?.semana ?? null, plantas: actual.length, guardadas: data, supervisores: sup.length, guardadasSup: dataSup });
    } catch (e: any) {
        return NextResponse.json({ ok: false, fecha: hoy, error: e?.message || String(e) }, { status: 500 });
    }
}
