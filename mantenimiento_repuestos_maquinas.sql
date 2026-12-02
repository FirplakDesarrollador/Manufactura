-- Gestor de Mantenimiento → Repuestos: máquinas asignadas a cada repuesto (02/12/2026).
-- Igual que los planes PMP, cada repuesto se relaciona con máquinas del catálogo (mantenimiento_maquinas_equipos).
-- Un repuesto puede servir a varias máquinas (p. ej. una boquilla para las 5 Multicolor). La columna de texto
-- "Maquina" de la lista vieja se conserva como referencia.
-- Solo los usuarios con el permiso "Repuestos (asignar máquinas)" pueden asignar o quitar máquinas.

create table if not exists public.mantenimiento_repuestos_maquinas (
    repuesto_id   bigint not null,               -- clave del repuesto en mantenimiento_repuestos (columna "Modified")
    maquina_id    bigint not null references public.mantenimiento_maquinas_equipos(id) on delete cascade,
    asignado_por  text,
    asignado_at   timestamptz not null default now(),
    primary key (repuesto_id, maquina_id)
);
create index if not exists mant_rep_maq_maquina on public.mantenimiento_repuestos_maquinas (maquina_id);

alter table public.mantenimiento_repuestos_maquinas enable row level security;
grant select, insert, delete on public.mantenimiento_repuestos_maquinas to authenticated;
drop policy if exists mant_rep_maq_leer on public.mantenimiento_repuestos_maquinas;
create policy mant_rep_maq_leer on public.mantenimiento_repuestos_maquinas for select to authenticated using (true);
drop policy if exists mant_rep_maq_guardar on public.mantenimiento_repuestos_maquinas;
create policy mant_rep_maq_guardar on public.mantenimiento_repuestos_maquinas for insert to authenticated with check (true);
drop policy if exists mant_rep_maq_borrar on public.mantenimiento_repuestos_maquinas;
create policy mant_rep_maq_borrar on public.mantenimiento_repuestos_maquinas for delete to authenticated using (true);

-- Permiso "Repuestos (asignar máquinas)" para Héctor, Roberto, María Elena y Gustavo (conserva sus demás permisos)
update public.usuarios
set permisos = jsonb_set(coalesce(permisos, '{}'::jsonb), '{gestor_mantenimiento,repuestos_editar}', 'true'::jsonb, true)
where nombre ilike '%chinchilla%' or nombre ilike '%roberto%aguilar%' or nombre ilike '%maria elena%perez%' or nombre ilike '%gustavo%gonzalez%';

-- Verificación
select nombre, correo, permisos->'gestor_mantenimiento'->'repuestos_editar' as asignar_maquinas
from public.usuarios
where permisos->'gestor_mantenimiento'->>'repuestos_editar' = 'true'
order by nombre;
