-- Muebles / CEFI → Traslados diarios: recibo físico en planta de cada traslado de entrada (02/12/2026).
-- Quien recibe valida el traslado con la foto del documento firmado: recibido completo, con diferencias (cantidad
-- recibida por artículo) o no llegó. Sirve para detectar traslados "virtuales" que están en SAP y nunca llegan.

create table if not exists public.traslados_recepcion_fisica (
    doc_num         bigint primary key,            -- Nº del traslado en SAP (DocNum)
    planta          text not null,                 -- mbl | cefi
    estado          text not null check (estado in ('recibido', 'diferencias', 'no_llego')),
    recibido_por    text not null,
    recibido_email  text,
    recibido_at     timestamptz not null default now(),
    foto            text,                          -- foto del documento firmado (Storage fichas-media)
    comentario      text,
    diferencias     jsonb                          -- [{ item, descripcion, enviada, recibida, unidad }]
);
create index if not exists traslados_recepcion_fisica_planta on public.traslados_recepcion_fisica (planta, recibido_at desc);

alter table public.traslados_recepcion_fisica enable row level security;
grant select, insert, update on public.traslados_recepcion_fisica to authenticated;
drop policy if exists traslados_recepcion_leer on public.traslados_recepcion_fisica;
create policy traslados_recepcion_leer on public.traslados_recepcion_fisica for select to authenticated using (true);
drop policy if exists traslados_recepcion_guardar on public.traslados_recepcion_fisica;
create policy traslados_recepcion_guardar on public.traslados_recepcion_fisica for insert to authenticated with check (true);
drop policy if exists traslados_recepcion_actualizar on public.traslados_recepcion_fisica;
create policy traslados_recepcion_actualizar on public.traslados_recepcion_fisica for update to authenticated using (true) with check (true);

-- Verificación
select doc_num, planta, estado, recibido_por, recibido_at from public.traslados_recepcion_fisica order by recibido_at desc limit 20;
