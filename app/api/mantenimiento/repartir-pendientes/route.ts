import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { generarPreventivos } from '@/lib/mantenimiento/generarPreventivos';

// Botón "Repartir pendientes" del Planificador (10/12/2026): reparte YA las órdenes preventivas sin técnico entre los
// técnicos con turno y capacidad libre (mismo paso 10 del generador de las 5:00 a. m.), sin generar órdenes nuevas.
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST() {
  try {
    const r = await generarPreventivos(supabase, new Date(), { soloRepartir: true });
    return NextResponse.json({ success: true, reasignadas: r.reasignadasDelPool ?? 0 });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || String(e) }, { status: 500 });
  }
}
