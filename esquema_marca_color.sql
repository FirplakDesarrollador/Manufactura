-- Esquema de personal: color para resaltar a una persona en su celda.
--   entrenamiento = amarillo · novedad = rojo · temporal = verde (se moverá a otra parte o es temporal)
-- Solo agrega una columna; no borra ni cambia datos. Ejecutar en el proyecto Supabase de MANUFACTURA.

alter table public.esquema_asignaciones add column if not exists marca text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'esquema_asignaciones_marca_check') then
    alter table public.esquema_asignaciones
      add constraint esquema_asignaciones_marca_check check (marca is null or marca in ('entrenamiento', 'novedad', 'temporal'));
  end if;
end $$;

notify pgrst, 'reload schema';
