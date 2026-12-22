-- =====================================================================
-- Reactivar en Control de Piso MS las OF que se eliminaron desde la app
-- pero siguen LIBERADAS en SAP (revisado en SAP el 22/12/2026).
-- Solo cambia pendiente a true: no borra nada.
-- La sincronización de SAP no reactiva solas las OF eliminadas en la app;
-- después de esto, la siguiente sincronización les pone la cantidad de SAP.
-- =====================================================================

update public.ordenes_fabricacion
set pendiente = true,
    modificado_por = 'Reactivada 22/12/2026: sigue liberada en SAP',
    cantidad = case orden_fabricacion
                 when '2265759' then 8   -- en SAP bajó de 10 a 8
                 else cantidad
               end
where orden_fabricacion in ('2265759', '2265596', '2265607', '2265668', '2265758')
  and pendiente = false
  and modificado_por = 'Eliminado/Cancelado por Usuario App';

-- Para ver cómo quedaron
select orden_fabricacion, producto_descripcion, cantidad, pendiente, modificado_por
from public.ordenes_fabricacion
where orden_fabricacion in ('2265759', '2265596', '2265607', '2265668', '2265758');
