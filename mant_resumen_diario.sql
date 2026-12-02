-- Gestor de Mantenimiento → pestaña Novedades (02/12/2026): foto diaria de la ejecución de mantenimiento.
-- El barrido de las 6:00 a. m. (api/cron/mant-resumen-diario) guarda una fila por día con el resumen del día anterior:
-- programadas, cumplidas, no cumplidas, cierres por técnico, horas y novedades.

create table if not exists public.mant_resumen_diario (
    fecha       date primary key,
    generado_at timestamptz not null default now(),
    datos       jsonb not null
);

alter table public.mant_resumen_diario enable row level security;
grant select, insert, update on public.mant_resumen_diario to anon, authenticated;
drop policy if exists mant_resumen_diario_leer on public.mant_resumen_diario;
create policy mant_resumen_diario_leer on public.mant_resumen_diario for select to anon, authenticated using (true);
drop policy if exists mant_resumen_diario_guardar on public.mant_resumen_diario;
create policy mant_resumen_diario_guardar on public.mant_resumen_diario for insert to anon, authenticated with check (true);
drop policy if exists mant_resumen_diario_actualizar on public.mant_resumen_diario;
create policy mant_resumen_diario_actualizar on public.mant_resumen_diario for update to anon, authenticated using (true) with check (true);

-- Verificación
select fecha, generado_at, datos->'totales' as totales from public.mant_resumen_diario order by fecha desc limit 10;
