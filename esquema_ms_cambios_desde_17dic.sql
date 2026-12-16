-- =====================================================================
-- Esquema MS: los cambios hechos el 16/12/2026 rigen desde el 17/12/2026.
-- El 16 vuelve a contar el personal que había al empezar el día. Ejecutar UNA vez en Supabase.
-- No borra datos: solo corrige desde y hasta cuándo rige cada cambio de ese día.
-- =====================================================================
do $$
declare
  v_planta bigint;
  v_ini timestamptz := '2026-12-16 00:00:00-05';
  v_fin timestamptz := '2026-12-17 00:00:00-05';
begin
  select id into v_planta from public.esquema_plantas where upper(trim(codigo)) = 'MS' and activo;
  if v_planta is null then raise exception 'No se encontró la planta MS'; end if;

  -- Lo que ya estaba y se quitó el 16: termina al empezar el 17
  update public.esquema_asignaciones a set updated_at = v_fin
  from public.esquema_puestos p
  where p.id = a.puesto_id and p.planta_id = v_planta
    and not a.activo and a.created_at < v_ini and a.updated_at >= v_ini and a.updated_at < v_fin;
  update public.esquema_novedades set updated_at = v_fin
  where planta_id = v_planta and not activo and created_at < v_ini and updated_at >= v_ini and updated_at < v_fin;
  update public.esquema_puestos set updated_at = v_fin
  where planta_id = v_planta and not activo and created_at < v_ini and updated_at >= v_ini and updated_at < v_fin;

  -- Lo que se puso el 16 y sigue vigente: empieza el 17
  update public.esquema_asignaciones a set created_at = v_fin
  from public.esquema_puestos p
  where p.id = a.puesto_id and p.planta_id = v_planta
    and a.activo and a.created_at >= v_ini and a.created_at < v_fin;
  update public.esquema_novedades set created_at = v_fin
  where planta_id = v_planta and activo and created_at >= v_ini and created_at < v_fin;
end $$;

-- Verificar: personas que cuentan cada día (en puestos que suman + novedades que suman)
select d.dia,
  (select count(*) from public.esquema_asignaciones a
     join public.esquema_puestos p on p.id = a.puesto_id
     join public.esquema_plantas pl on pl.id = p.planta_id and upper(trim(pl.codigo)) = 'MS' and pl.activo
   where p.cuenta_fte and a.estado = 'ocupado' and a.empleado_id is not null
     and p.created_at <= d.corte and (p.activo or p.updated_at > d.corte)
     and a.created_at <= d.corte and (a.activo or a.updated_at > d.corte))
  + (select count(*) from public.esquema_novedades n
     join public.esquema_plantas pl on pl.id = n.planta_id and upper(trim(pl.codigo)) = 'MS' and pl.activo
   where n.cuenta_fte and n.created_at <= d.corte and (n.activo or n.updated_at > d.corte)) as personas
from (values ('16 de diciembre', timestamptz '2026-12-16 23:59:59-05'), ('17 de diciembre', timestamptz '2026-12-17 23:59:59-05')) as d(dia, corte);
