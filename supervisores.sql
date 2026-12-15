-- Tablero de Control → Indicadores Supervisores (15/12/2026). Reemplaza el Excel "RENDIMIENTO GLOBAL SUPERVISORES".
-- Información reservada: solo las personas de puede_ver_supervisores() leen y escriben. Nada se borra (sin política de delete).
-- Después de este archivo, ejecutar datos-locales/supervisores/1_supervisores_historico.sql (no se sube al repositorio).

-- Quién puede entrar: Estiven Londoño (2 correos), Héctor Chinchilla, Roberto Aguilar, Juliana Ramírez,
-- María Isabel Escobar (supervisorcalidad3) y Jakeline Chaverra
create or replace function public.puede_ver_supervisores() returns boolean language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'estiven.londono@firplak.com', 'coordinacioncalidad@firplak.com', 'hector.chinchilla@firplak.com', 'roberto.aguilar@firplak.com',
    'juliana.ramirez@firplak.com', 'supervisorcalidad3@firplak.com', 'jakeline.chaverra@firplak.com')
$$;

create table if not exists public.sup_personas (
  id         text primary key,
  nombre     text not null,
  nombre_th  text not null,                       -- como está en Talento Humano (para HILU, OPT y Hora-Hora)
  esquema    text not null default 'supervisor',  -- supervisor | manuf (Tatiana: todas las plantas)
  orden      integer not null default 0,
  activo     boolean not null default true        -- false = solo histórico
);

-- Planta(s) que se le miden a cada persona, con vigencia
create table if not exists public.sup_plantas (
  persona  text not null references public.sup_personas (id),
  desde    text not null check (desde ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  hasta    text check (hasta ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  plantas  text[] not null,
  primary key (persona, desde)
);

-- De quién se cuentan los Hora-Hora de cada supervisor, desde qué mes. Sin fila = los propios
create table if not exists public.sup_hora_hora (
  persona         text not null references public.sup_personas (id),
  desde           text not null check (desde ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  responsable     text not null,
  actualizado_por text,
  updated_at      timestamptz not null default now(),
  primary key (persona, desde)
);

-- Pesos de cada esquema desde un mes (fracción; deben sumar 1)
create table if not exists public.sup_pesos (
  esquema         text not null,
  desde           text not null check (desde ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  pesos           jsonb not null,
  actualizado_por text,
  updated_at      timestamptz not null default now(),
  primary key (esquema, desde)
);

-- Cumplimiento por persona, mes e indicador (fracción: 0,85 = 85 %).
-- El que cuenta: el escrito a mano; si no, el del Excel; si no, el guardado al cerrar el mes; si no, el calculado por la app.
create table if not exists public.sup_valores (
  persona         text not null references public.sup_personas (id),
  mes             text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  indicador       text not null check (indicador in ('ns', 'productividad', 'calidad', 'ajuste', 'destruccion', 'hilu', 'opt', 'hora_hora', 'entregas', 'total')),
  valor_excel     numeric,
  peso_excel      numeric,
  valor_cierre    numeric,
  detalle_cierre  text,
  valor_manual    numeric,
  nota            text,
  actualizado_por text,
  updated_at      timestamptz not null default now(),
  primary key (persona, mes, indicador)
);

do $$
declare t text;
begin
  foreach t in array array['sup_personas', 'sup_plantas', 'sup_hora_hora', 'sup_pesos', 'sup_valores'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_select') then
      execute format('create policy %I on public.%I for select to authenticated using (public.puede_ver_supervisores())', t || '_select', t);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_insert') then
      execute format('create policy %I on public.%I for insert to authenticated with check (public.puede_ver_supervisores())', t || '_insert', t);
    end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_update') then
      execute format('create policy %I on public.%I for update to authenticated using (public.puede_ver_supervisores()) with check (public.puede_ver_supervisores())', t || '_update', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Verificación: deben salir las 5 tablas con seguridad activa (true)
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename in ('sup_personas', 'sup_plantas', 'sup_hora_hora', 'sup_pesos', 'sup_valores') order by 1;
