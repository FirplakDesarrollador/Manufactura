-- =====================================================================
-- Paros de productividad: nunca se borran (13/12/2026)
-- Ejecutar UNA vez en el SQL Editor de Supabase. Solo agrega columnas: no borra datos.
-- Al volver a guardar un día (informe de turno o registro), sus paros anteriores quedan con activo = false
-- y se insertan los nuevos. Los indicadores y tableros solo leen los paros activos.
-- =====================================================================

alter table public.prod_paros add column if not exists activo boolean not null default true;
alter table public.prod_paros add column if not exists desactivado_por text;
alter table public.prod_paros add column if not exists desactivado_at timestamptz;

create index if not exists prod_paros_activo_fecha_idx on public.prod_paros (fecha desc, planta) where activo;

notify pgrst, 'reload schema';

-- Verificación
select activo, count(*) from public.prod_paros group by activo;
