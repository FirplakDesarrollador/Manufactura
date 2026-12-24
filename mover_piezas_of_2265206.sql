-- =====================================================================
-- Mesón cocina Eco 150x55 granito perla Mabe (VCOC05-0023-SNG-0901)
-- La OF 2265206 está CANCELADA en SAP y se reemplazó por la OF 2266208
-- (2 pz, liberada el 24/12/2026). Las 2 piezas que siguen en proceso en
-- Control de Piso (1 en Pulido y 1 en Empaque) pasan a la OF 2266208,
-- con sus kilos, su historial y su estado. No borra nada.
-- =====================================================================

update public.trazabilidad_ms
set orden_fabricacion_id = (select id from public.ordenes_fabricacion where orden_fabricacion = '2266208' and pendiente = true)
where id in (322952, 322954)
  and orden_fabricacion_id = (select id from public.ordenes_fabricacion where orden_fabricacion = '2265206');

-- Para ver cómo quedaron
select id, orden_fabricacion, of_pendiente, estado, kilos_vaciados
from public.query_trazabilidad_ms
where id in (322952, 322954);
