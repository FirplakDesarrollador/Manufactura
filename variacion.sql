-- Tablero de Control → Variación (15/12/2026). Reemplaza el Excel "Variación 2026".
-- Nada se borra: no hay política de delete; el detalle que ya no viene de SAP queda con activo = false.
-- Después de este archivo, ejecutar el histórico (datos-locales/variacion/variacion_historico.sql, no se sube al repositorio).

-- Un valor por mes, planta y concepto. El valor que se ve = el escrito a mano si existe; si no, el del Excel; si no, SAP o la producción de la app.
create table if not exists public.variacion_mensual (
  mes             text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  planta          text not null check (planta in ('FV', 'MBL', 'RTM', 'MS', 'CEFI', 'EMPRESA')),
  concepto        text not null check (concepto in ('ajuste', 'destruccion', 'entregas', 'piezas', 'kg', 'muebles', 'metros', 'logistica', 'id', 'ventas', 'contribucion')),
  valor_excel     numeric,                     -- valor oficial del Excel (ene 2025 – nov 2026)
  valor_sap       numeric,                     -- traído de SAP con el botón "Traer de SAP"
  sap_hasta       date,                        -- hasta qué día se consultó SAP
  sap_consultado  timestamptz,
  valor_manual    numeric,                     -- escrito a mano en la app: manda sobre los demás (null = automático)
  nota            text,
  actualizado_por text,
  updated_at      timestamptz not null default now(),
  primary key (mes, planta, concepto)
);

-- Artículos que explican cada valor (la hoja BD del Excel)
create table if not exists public.variacion_detalle (
  mes         text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  planta      text not null,
  concepto    text not null check (concepto in ('ajuste', 'destruccion', 'entregas')),
  item_code   text not null,
  item_name   text,
  cantidad    numeric not null default 0,
  valor       numeric not null default 0,
  movimientos integer not null default 0,
  activo      boolean not null default true,
  carga       timestamptz not null default now(),
  primary key (mes, planta, concepto, item_code)
);

-- Quién puede traer de SAP y corregir valores (estos valores califican a los supervisores)
create or replace function public.puede_editar_variacion() returns boolean language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'jakeline.chaverra@firplak.com', 'estiven.londono@firplak.com', 'coordinacioncalidad@firplak.com',
    'hector.chinchilla@firplak.com', 'roberto.aguilar@firplak.com', 'juliana.ramirez@firplak.com', 'supervisorcalidad3@firplak.com',
    'tatiana.sepulveda@firplak.com')
$$;

do $$
declare t text;
begin
  foreach t in array array['variacion_mensual', 'variacion_detalle'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_select') then
      execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_select', t);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_insert') then
      execute format('create policy %I on public.%I for insert to authenticated with check (public.puede_editar_variacion())', t || '_insert', t);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_update') then
      execute format('create policy %I on public.%I for update to authenticated using (public.puede_editar_variacion()) with check (public.puede_editar_variacion())', t || '_update', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Verificación
select 'variacion_mensual' tabla, count(*) from public.variacion_mensual union all select 'variacion_detalle', count(*) from public.variacion_detalle;
