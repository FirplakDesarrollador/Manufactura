-- =====================================================================
-- OPT sistémica: firma de la persona evaluada (28/12/2026)
-- Agrega una columna nueva a opt_registros; no cambia ni borra datos.
-- La firma se guarda como imagen PNG (data URL).
-- =====================================================================

alter table public.opt_registros add column if not exists firma_evaluado text;

-- Para revisar
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'opt_registros' and column_name = 'firma_evaluado';
