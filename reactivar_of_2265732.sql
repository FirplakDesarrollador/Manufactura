-- =====================================================================
-- Reactivar en Control de Piso MS la OF 2265732 (Lavarropas Aqua 48x60
-- brillante con flauta blanco, 5 pz). Se eliminó desde la app pero sigue
-- LIBERADA en SAP (revisado en SAP el 22/12/2026).
-- Solo cambia pendiente a true: no borra nada.
-- =====================================================================

update public.ordenes_fabricacion
set pendiente = true,
    modificado_por = 'Reactivada 22/12/2026: sigue liberada en SAP'
where orden_fabricacion = '2265732'
  and pendiente = false
  and modificado_por = 'Eliminado/Cancelado por Usuario App';

-- Para ver cómo quedó
select orden_fabricacion, producto_descripcion, cantidad, pendiente, modificado_por
from public.ordenes_fabricacion
where orden_fabricacion = '2265732';
