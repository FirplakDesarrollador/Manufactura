-- Esquema de personal RTM: quita el turno sobrante "It" (creado por error al pegar el Excel).
-- No borra nada: solo lo desactiva (activo = false), igual que el botón "Quitar turno".

update esquema_asignaciones a
set activo = false
from esquema_turnos t
join esquema_plantas p on p.id = t.planta_id
where a.turno_id = t.id
  and p.codigo = 'RTM'
  and t.activo
  and a.activo
  and lower(trim(coalesce(t.horario, ''))) = 'it';

update esquema_turnos t
set activo = false
from esquema_plantas p
where p.id = t.planta_id
  and p.codigo = 'RTM'
  and t.activo
  and lower(trim(coalesce(t.horario, ''))) = 'it';

insert into esquema_historial (planta_id, accion, detalle)
select id, 'estructura', 'Quitó turno sobrante: It'
from esquema_plantas where codigo = 'RTM';

-- Revisión: debe quedar un solo turno activo en RTM
select t.id, t.nombre, t.horario, t.orden
from esquema_turnos t join esquema_plantas p on p.id = t.planta_id
where p.codigo = 'RTM' and t.activo;
