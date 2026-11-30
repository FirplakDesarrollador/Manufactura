-- Fecha ideal de las órdenes preventivas (28/11/2026). Se puede volver a ejecutar.
-- fecha_ideal = la fecha que le tocaba según el calendario del PMP. fecha_programada = el día en que realmente se hará
-- (se puede mover a mano o al rellenar huecos). El generador cuenta el ciclo desde fecha_ideal, así mover una orden
-- de día NO corre el calendario del plan (opción B, calendario fijo).

alter table public.mantenimiento_ordenes add column if not exists fecha_ideal date;

-- Las 4 órdenes que se pasaron a Andrés el 28/11 estaban programadas el 26/11 (su fecha ideal)
update public.mantenimiento_ordenes set fecha_ideal = '2026-11-26'
where id in (1531, 1532, 1533, 1535) and fecha_ideal is null;

-- El resto de preventivas: su fecha ideal es la fecha programada que tienen hoy
update public.mantenimiento_ordenes set fecha_ideal = fecha_programada::date
where origen = 'PLAN_PREVENTIVO' and fecha_ideal is null and fecha_programada is not null;

-- Verificación
select codigo, fecha_programada, fecha_ideal, tecnico_nombre
from public.mantenimiento_ordenes where id in (1531, 1532, 1533, 1535) order by codigo;
