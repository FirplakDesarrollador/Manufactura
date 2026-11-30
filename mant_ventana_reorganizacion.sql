-- Preventivos con ventana de varios días y reorganización de la semana (28/11/2026). Se puede volver a ejecutar.

-- 1) Parámetros del mantenimiento: ventana_dias = días hacia adelante que programa el proceso de las 5:00 a. m.
create table if not exists public.mantenimiento_parametros (
    clave text primary key,
    valor text not null,
    actualizado_at timestamptz not null default now()
);
insert into public.mantenimiento_parametros (clave, valor) values ('ventana_dias', '7') on conflict (clave) do nothing;
alter table public.mantenimiento_parametros enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'mantenimiento_parametros' and policyname = 'mant_parametros_select') then
    create policy mant_parametros_select on public.mantenimiento_parametros for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mantenimiento_parametros' and policyname = 'mant_parametros_write') then
    create policy mant_parametros_write on public.mantenimiento_parametros for all to authenticated using (true) with check (true);
  end if;
end $$;

-- 2) Semanas confirmadas (Configuración → Turnos → Próxima semana → "Confirmar semana")
create table if not exists public.mant_semanas_confirmadas (
    semana date primary key,                 -- domingo de la semana
    confirmada_por text,
    confirmada_en timestamptz not null default now()
);
alter table public.mant_semanas_confirmadas enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'mant_semanas_confirmadas' and policyname = 'mant_semanas_confirmadas_all') then
    create policy mant_semanas_confirmadas_all on public.mant_semanas_confirmadas for all to authenticated using (true) with check (true);
  end if;
end $$;

-- 3) Orden fijada a mano: al reasignarla o cambiarle la fecha en el Planificador / Mis Tareas queda fijada y la
--    reorganización de la semana no la toca
alter table public.mantenimiento_ordenes add column if not exists asignacion_manual boolean not null default false;

-- 4) El proceso de las 5:00 a. m. corre sin sesión: necesita LEER los turnos y el horario de plantas para asignar
--    cada día con su rotación (solo lectura)
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'mant_turnos_semana' and policyname = 'mant_turnos_semana_select_anon') then
    create policy mant_turnos_semana_select_anon on public.mant_turnos_semana for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mant_horario_plantas' and policyname = 'mant_horario_plantas_select_anon') then
    create policy mant_horario_plantas_select_anon on public.mant_horario_plantas for select to anon using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mant_turnos_orden' and policyname = 'mant_turnos_orden_select_anon') then
    create policy mant_turnos_orden_select_anon on public.mant_turnos_orden for select to anon using (true);
  end if;
end $$;

-- 5) Proteger lo que ya organizaron Andrés Alarcón (técnico 10) y Hector Chinchilla (técnico 20), que están probando la
--    app: sus órdenes abiertas quedan FIJADAS (la reorganización de la semana no las toca). No cambia técnico, fecha
--    ni estado: solo pone la marca.
update public.mantenimiento_ordenes
set asignacion_manual = true
where id_tecnico in (10, 20)
  and coalesce(estado, '') not in ('Completado', 'Resuelta', 'Cerrada');

-- Verificación
select * from public.mantenimiento_parametros;
select id_tecnico, tecnico_nombre, count(*) as fijadas
from public.mantenimiento_ordenes
where asignacion_manual and id_tecnico in (10, 20)
group by id_tecnico, tecnico_nombre;
select count(*) filter (where asignacion_manual) as fijadas, count(*) as total from public.mantenimiento_ordenes;
