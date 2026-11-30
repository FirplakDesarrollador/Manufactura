-- Existencia compartida en la revisión de componentes para la entrega (30/11/2026).
-- La existencia de un componente en su bodega se reparte entre las OF abiertas de todas las plantas por fecha de
-- liberación en SAP; para eso se guarda la fecha de liberación y el estado de la OF en SAP (las cerradas no toman).
-- Sin estas columnas la app sigue funcionando y reparte por número de OF.

alter table public.revision_entrega_of add column if not exists fecha_liberacion date;
alter table public.revision_entrega_of add column if not exists estado_sap text;

notify pgrst, 'reload schema';

-- Verificación
select count(*) as ordenes, count(fecha_liberacion) as con_fecha_liberacion from public.revision_entrega_of;
