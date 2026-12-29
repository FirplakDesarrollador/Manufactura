import { supabase } from '@/lib/supabase';
import { getNextConsecutiveCode } from '@/lib/consecutivos';

// Crea una tarjeta de anomalía TPM y su orden correctiva "Sin asignar" con los mismos campos que
// app/mantenimiento/tarjetas-falla (28/12/2026: se usa desde la OPT operativa).

export type ColorTpm = 'roja' | 'azul' | 'amarilla' | 'verde';

export const NOMBRE_COLOR_TPM: Record<ColorTpm, string> = {
  roja: '🔴 Roja (Mantenimiento)',
  azul: '🔵 Azul (Autónomo)',
  amarilla: '🟡 Amarilla (Seguridad/5S)',
  verde: '🟢 Verde (Mejora Kaizen)',
};

const TITULO_COLOR: Record<ColorTpm, string> = {
  roja: '🔴 Tarjeta Roja (Mantenimiento)',
  azul: '🔵 Tarjeta Azul (Autónomo)',
  amarilla: '🟡 Tarjeta Amarilla (Seguridad/5S)',
  verde: '🟢 Tarjeta Verde (Mejora Kaizen)',
};

const TIPO_AVISO: Record<ColorTpm, string> = {
  roja: 'mantenimiento_planeado',
  azul: 'mantenimiento_autonomo',
  amarilla: 'seguridad',
  verde: 'otros',
};

export interface TarjetaTpmNueva {
  planta: string;
  maquina: string;
  color: ColorTpm;
  prioridad: 'Alta' | 'Media' | 'Baja';
  descripcion: string;
  detectadaPor: string;
  userEmail: string;
  observaciones?: string;
}

/** Devuelve el código de la tarjeta creada (TPM-N). Lanza error si no se pudo guardar la tarjeta. */
export async function crearTarjetaTpm(t: TarjetaTpmNueva): Promise<string> {
  const codigo = await getNextConsecutiveCode('TPM');
  const fecha = new Date().toISOString().split('T')[0];
  const maquina = t.maquina.trim() || 'Equipo General';
  const descripcion = t.descripcion.trim();

  const { error } = await supabase.from('tarjetas_falla_anomalia').insert([{
    codigo,
    codigo_tarjeta: codigo,
    planta_proceso: t.planta,
    planta: t.planta,
    maquina,
    tipo_aviso: TIPO_AVISO[t.color],
    tipo_tarjeta: t.color,
    prioridad: t.prioridad === 'Alta' ? 'A' : t.prioridad === 'Media' ? 'B' : 'C',
    fecha_apertura: fecha,
    detectada_por: t.detectadaPor,
    descripcion_que: descripcion,
    observaciones: t.observaciones || undefined,
    estado: 'abierta',
    fotos: [],
  }]);
  if (error) throw new Error(error.message);

  // Orden en el Planificador de Mantenimiento, igual que al crear la tarjeta desde su módulo
  const { error: errOrden } = await supabase.from('mantenimiento_ordenes').insert([{
    origen: 'TARJETA_TPM',
    tipo_orden: 'CORRECTIVO',
    id_tarjeta_falla: null,
    codigo,
    titulo: `[${TITULO_COLOR[t.color]}] ${descripcion}`,
    maquina,
    planta: t.planta,
    id_tecnico: null,
    tecnico_nombre: 'Sin asignar',
    turno: 'General',
    prioridad: t.prioridad,
    estado: 'Abierta',
    fecha_programada: fecha,
    duracion_estimada_min: 30,
    sintoma_falla: descripcion,
    accion_realizada: t.observaciones || undefined,
    comentarios_ejecucion: `Reportado por: ${t.detectadaPor} (${t.userEmail})`,
    reportado_por: t.detectadaPor,
    fotos_antes: [],
  }]);
  if (errOrden) console.error('Tarjeta TPM creada pero sin orden de mantenimiento:', errOrden);

  return codigo;
}
