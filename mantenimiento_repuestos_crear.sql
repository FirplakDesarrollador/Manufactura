-- Gestor de Mantenimiento → Repuestos → "+ Nuevo repuesto" (02/12/2026): permiso para crear repuestos y subir su foto.
-- El botón solo lo ven los usuarios con el permiso "Repuestos (crear y asignar máquinas)" (Configuración → Usuarios).

-- 1. Crear repuestos
grant insert on public.mantenimiento_repuestos to authenticated;
do $$
begin
    if (select relrowsecurity from pg_class where oid = 'public.mantenimiento_repuestos'::regclass) then
        drop policy if exists mantenimiento_repuestos_crear on public.mantenimiento_repuestos;
        create policy mantenimiento_repuestos_crear on public.mantenimiento_repuestos for insert to authenticated with check (true);
    end if;
end $$;

-- 2. Subir la foto al almacenamiento "Repuestos" (público para ver, usuarios de la app para subir)
drop policy if exists repuestos_fotos_subir on storage.objects;
create policy repuestos_fotos_subir on storage.objects for insert to authenticated with check (bucket_id = 'Repuestos');
drop policy if exists repuestos_fotos_reemplazar on storage.objects;
create policy repuestos_fotos_reemplazar on storage.objects for update to authenticated using (bucket_id = 'Repuestos') with check (bucket_id = 'Repuestos');

-- Verificación: el consecutivo más alto (el nuevo repuesto usa el siguiente)
select max("Modified") as ultimo_id, count(*) as repuestos from public.mantenimiento_repuestos;
