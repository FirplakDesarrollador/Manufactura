-- MS Saldos y Destrucciones: permitir registrar un SKU de SAP que no tiene referencia tradicional.
-- El registro queda con producto_id vacío, el SKU, su descripción y el costo de SAP (PT-02).
-- No borra ni modifica datos: solo quita la obligación de producto_id.
-- Ejecutar en el proyecto Supabase de MANUFACTURA.

alter table public.ms_reporte_defectos alter column producto_id drop not null;

-- Verificación: is_nullable debe quedar en YES
select column_name, is_nullable
  from information_schema.columns
 where table_schema = 'public' and table_name = 'ms_reporte_defectos' and column_name = 'producto_id';
