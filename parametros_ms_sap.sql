-- =====================================================================
-- Parámetros MS: pesos y referencias de SAP, actualizados cada lunes (16/12/2026)
-- Ejecutar UNA vez en el SQL Editor de Supabase.
-- Solo crea una tabla y una función nuevas. No cambia la tabla productos (cada actualización de esa tabla
-- dispara un flujo externo de Power Automate) ni borra datos.
-- =====================================================================
create table if not exists public.ms_productos_sap (
  sku text primary key,
  descripcion text not null,
  kilos numeric not null check (kilos > 0 and kilos < 500),  -- MEZCLA POLIMERO COLADO en la lista de materiales
  kilos_anterior numeric,                                    -- peso que tenía antes del último cambio
  cambio_at timestamptz,                                     -- cuándo cambió el peso
  activo boolean not null default true,                      -- false = ya no está activa en SAP (nunca se borra)
  created_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);

alter table public.ms_productos_sap enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'ms_productos_sap' and policyname = 'mps_select_autenticados') then
    create policy "mps_select_autenticados" on public.ms_productos_sap for select to authenticated using (true);
  end if;
end $$;

-- La tarea semanal corre sin sesión y guarda con esta función. Si la lista llega incompleta (falla de SAP),
-- actualiza lo que llegó pero no marca ninguna referencia como inactiva.
create or replace function public.ms_productos_sap_guardar(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n_items integer := coalesce(jsonb_array_length(p_items), 0);
  n_activas integer;
  n_nuevas integer;
  n_cambios integer;
  n_inactivas integer := 0;
begin
  select count(*) into n_activas from ms_productos_sap where activo;

  select count(*) filter (where s.sku is null), count(*) filter (where s.kilos is distinct from x.kilos and s.sku is not null)
  into n_nuevas, n_cambios
  from jsonb_to_recordset(p_items) as x(sku text, descripcion text, kilos numeric)
  left join ms_productos_sap s on s.sku = x.sku;

  insert into ms_productos_sap as t (sku, descripcion, kilos)
  select x.sku, x.descripcion, x.kilos
  from jsonb_to_recordset(p_items) as x(sku text, descripcion text, kilos numeric)
  on conflict (sku) do update set
    descripcion = excluded.descripcion,
    kilos_anterior = case when t.kilos is distinct from excluded.kilos then t.kilos else t.kilos_anterior end,
    cambio_at = case when t.kilos is distinct from excluded.kilos then now() else t.cambio_at end,
    kilos = excluded.kilos,
    activo = true,
    actualizado_at = now();

  if n_items >= 300 and n_items >= n_activas * 0.8 then
    update ms_productos_sap s set activo = false, actualizado_at = now()
    where s.activo and not exists (select 1 from jsonb_array_elements(p_items) e where e->>'sku' = s.sku);
    get diagnostics n_inactivas = row_count;
  end if;

  return jsonb_build_object('recibidas', n_items, 'nuevas', n_nuevas, 'pesos_cambiados', n_cambios, 'inactivas', n_inactivas);
end $$;

grant execute on function public.ms_productos_sap_guardar(jsonb) to anon, authenticated;
notify pgrst, 'reload schema';

select 'Listo: abra Parámetros MS y oprima Actualizar de SAP' as resultado;
