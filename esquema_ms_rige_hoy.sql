-- Esquema de Personal MS (28/12/2026): los cambios que se guardaron "desde mañana" (29/12/2026)
-- pasan a regir desde hoy. No borra nada: solo adelanta la fecha de inicio (created_at) de lo nuevo
-- y la fecha de cierre (updated_at) de lo que se quitó, de las 00:00 del 29/12 a este momento.
-- "Desde mañana" guarda los cambios con 2026-12-29 00:00 hora Colombia = 2026-12-29 05:00:00 UTC.

-- 1) Revisar primero qué se va a mover (solo planta MS)
with ms as (select id from esquema_plantas where upper(trim(codigo)) = 'MS' and activo)
select 'asignaciones' as tabla, a.id, a.activo, a.created_at, a.updated_at
from esquema_asignaciones a join esquema_puestos p on p.id = a.puesto_id
where p.planta_id in (select id from ms)
  and (a.created_at = '2026-12-29 05:00:00+00' or (not a.activo and a.updated_at = '2026-12-29 05:00:00+00'))
union all
select 'novedades', n.id, n.activo, n.created_at, n.updated_at
from esquema_novedades n
where n.planta_id in (select id from ms)
  and (n.created_at = '2026-12-29 05:00:00+00' or (not n.activo and n.updated_at = '2026-12-29 05:00:00+00'))
order by 1, 2;

-- 2) Adelantar a hoy
begin;

update esquema_asignaciones a set created_at = now()
from esquema_puestos p
where p.id = a.puesto_id
  and p.planta_id in (select id from esquema_plantas where upper(trim(codigo)) = 'MS' and activo)
  and a.created_at = '2026-12-29 05:00:00+00';

update esquema_asignaciones a set updated_at = now()
from esquema_puestos p
where p.id = a.puesto_id
  and p.planta_id in (select id from esquema_plantas where upper(trim(codigo)) = 'MS' and activo)
  and not a.activo and a.updated_at = '2026-12-29 05:00:00+00';

update esquema_novedades set created_at = now()
where planta_id in (select id from esquema_plantas where upper(trim(codigo)) = 'MS' and activo)
  and created_at = '2026-12-29 05:00:00+00';

update esquema_novedades set updated_at = now()
where planta_id in (select id from esquema_plantas where upper(trim(codigo)) = 'MS' and activo)
  and not activo and updated_at = '2026-12-29 05:00:00+00';

commit;
