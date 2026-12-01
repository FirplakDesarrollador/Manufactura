-- Técnicos de Mantenimiento: permiso para eliminar desde Configuración → "Técnicos de Mantenimiento" (30/11/2026)
-- y eliminación definitiva de Anderson David Plata Peña (id 1, ya no trabaja en la compañía).
-- Al eliminar un técnico: sus órdenes abiertas pasan a Pendientes por Asignar, las cerradas conservan su nombre
-- (tecnico_nombre) y se borran sus turnos.

-- 1. Permiso de borrado para los usuarios de la app
grant delete on public.mantenimiento_tecnicos to authenticated;
do $$
begin
    if (select relrowsecurity from pg_class where oid = 'public.mantenimiento_tecnicos'::regclass) then
        drop policy if exists mantenimiento_tecnicos_borrar on public.mantenimiento_tecnicos;
        create policy mantenimiento_tecnicos_borrar on public.mantenimiento_tecnicos for delete to authenticated using (true);
    end if;
end $$;

-- 2. Anderson David Plata Peña (id 1)
begin;
update public.mantenimiento_ordenes set id_tecnico = null, tecnico_nombre = 'Sin asignar'
 where id_tecnico = 1 and estado not in ('Completado', 'Resuelta', 'Cerrada', 'cerrada', 'Cancelada');
update public.mantenimiento_ordenes set tecnico_nombre = 'Sin asignar'
 where id_tecnico is null and tecnico_nombre = 'Anderson David Plata Peña' and estado not in ('Completado', 'Resuelta', 'Cerrada', 'cerrada', 'Cancelada');
update public.tarjetas_falla_anomalia set tecnico_asignado = 'Sin asignar'
 where tecnico_asignado = 'Anderson David Plata Peña' and coalesce(estado, '') <> 'cerrada';
update public.mantenimiento_ordenes set id_tecnico = null where id_tecnico = 1;   -- cerradas: conservan el nombre
delete from public.mant_turnos_semana where tecnico_id = 1;
delete from public.mant_turnos_orden  where tecnico_id = 1;
delete from public.mantenimiento_tecnicos where id = 1 and nombre = 'Anderson David Plata Peña';
commit;

-- 3. Los 4 que estaban quitados de la tabla de turnos vuelven a salir (la lista de técnicos es una sola)
update public.mant_turnos_orden set oculto = false where oculto;

-- Verificación
select id, nombre, modalidad_operativa, activo from public.mantenimiento_tecnicos order by nombre;
