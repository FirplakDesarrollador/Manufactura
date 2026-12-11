// Avisa por correo a la coordinadora cada movimiento de inventario de repuestos (11/12/2026).
// Se llama después de guardar el movimiento; si el correo falla, el movimiento ya quedó guardado.
export type MovimientoRepuesto = {
  repuesto_id: number;
  descripcion?: string | null;
  sku?: string | null;
  maquina?: string | null;
  stock_anterior: number;
  stock_nuevo: number;
  tipo?: string | null;
  referencia?: string | null;
  usuario_nombre?: string | null;
  usuario_email?: string | null;
};

export function avisarMovimientoRepuesto(m: MovimientoRepuesto) {
  if (Number(m.stock_anterior) === Number(m.stock_nuevo)) return;
  fetch('/api/mantenimiento/aviso-repuesto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) })
    .then(r => r.json())
    .then(j => { if (!j?.ok) console.warn('Aviso de movimiento de repuesto no enviado:', j?.error); })
    .catch(e => console.warn('Aviso de movimiento de repuesto no enviado:', e));
}
