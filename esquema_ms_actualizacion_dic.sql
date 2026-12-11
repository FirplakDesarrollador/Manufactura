-- Esquema de personal MS: actualización desde el Excel (diciembre 2026).
-- NO borra nada: las asignaciones y novedades actuales de MS quedan con activo = false (historial) y se cargan las nuevas.
-- Los puestos se buscan por sección + nombre + número de repetición (1.º, 2.º Desmolde…). Si alguno no existe, se avisa y se omite.
-- Ejecutar en el proyecto Supabase de MANUFACTURA.

do $$
declare
  v_planta bigint;
  v_turnos bigint[];
  v_puesto bigint;
  r record;
  v_ok int := 0;
  v_falta int := 0;
begin
  select id into v_planta from public.esquema_plantas where codigo = 'MS' and activo;
  if v_planta is null then raise exception 'No existe el esquema de MS'; end if;

  -- Turnos en el orden del esquema: 0 = Línea 1, 1 = Turno día, 2 = Turno tarde
  select array_agg(id order by orden, id) into v_turnos from public.esquema_turnos where planta_id = v_planta and activo;
  if coalesce(array_length(v_turnos, 1), 0) < 3 then raise exception 'MS debe tener 3 turnos activos'; end if;

  -- La meta de MS varía según la demanda: sin objetivo fijo de FTE ni piezas
  update public.esquema_plantas set objetivo_fte = null, objetivo_piezas = null, nota = null, updated_at = now() where id = v_planta;

  update public.esquema_turnos set horario = 'L-S 7:15 a.m. - 4:27 p.m.', updated_at = now() where id = v_turnos[2];

  -- 1) Las asignaciones vigentes pasan a historial
  update public.esquema_asignaciones a set activo = false, updated_at = now(), usuario_email = 'actualizacion-excel'
   where a.activo and a.puesto_id in (select id from public.esquema_puestos where planta_id = v_planta);

  -- 2) Nuevas asignaciones
  for r in
    select * from (values
      ('Supervisión y apoyo', 'Supervisor', 1, 1, 15264486::bigint, 'Dimer Gonzalo Vergara Delgado'),
      ('Supervisión y apoyo', 'Supervisor', 1, 2, 2645378::bigint, 'Osnar Mejias Torrealba'),
      ('Supervisión y apoyo', 'Operario entrega', 1, 0, 5059118::bigint, 'Alejandro Rafael Arias'),
      ('Óvalo 1', 'Líder Conformación', 1, 1, 1006617310::bigint, 'Henry Jose Estevez del Prado'),
      ('Óvalo 1', 'Alturas', 1, 0, 70165175::bigint, 'John Jairo Guarin Valencia'),
      ('Óvalo 1', 'Programador Pintura', 1, 1, 1001970477::bigint, 'Daniel Jose Sepulveda Hurtado'),
      ('Óvalo 1', 'Programador Pintura', 1, 2, 1038926288::bigint, 'Ilder Alejandro Quiroz Gallego'),
      ('Óvalo 1', 'Encerado Moldes', 1, 0, 1000118023::bigint, 'Andres Felipe Gutierrez Amaris'),
      ('Óvalo 1', 'Encerado Moldes', 1, 1, 71273238::bigint, 'Fredy Fernando Castaño Moreno'),
      ('Óvalo 1', 'Encerado Moldes', 1, 2, 1192756902::bigint, 'Carlos Andres Hernandez Molina'),
      ('Óvalo 1', 'Pintor', 1, 0, 1045492969::bigint, 'Ever Palomeque Mena'),
      ('Óvalo 1', 'Pintor', 1, 1, 98709419::bigint, 'Yedison García Zapata'),
      ('Óvalo 1', 'Pintor', 1, 2, 1035428425::bigint, 'Will Alexis Villegas Montoya'),
      ('Óvalo 1', 'Aux. Vaciado', 1, 0, 1001643300::bigint, 'Yonatan Esneider Bolivar Bedoya'),
      ('Óvalo 1', 'Operario máquina vaciado', 1, 0, 6683375::bigint, 'Luis Antonio Malave Cova'),
      ('Óvalo 1', 'Operario máquina vaciado', 1, 2, 1131105497::bigint, 'Fabian Andres Benítez Serpa'),
      ('Óvalo 1', 'Moldeador', 1, 0, 1039885850::bigint, 'Arbey León Chaverra'),
      ('Óvalo 1', 'Prensado A', 1, 0, 1023626363::bigint, 'Juan Manuel Herrera Maestre'),
      ('Óvalo 1', 'Prensado A', 1, 2, 71293416::bigint, 'David Andrey Florez Gutierrez'),
      ('Óvalo 1', 'Prensado B', 1, 0, 1026140319::bigint, 'Alvaro Javier Vergara Lopez'),
      ('Óvalo 1', 'Prensado B', 1, 2, 1075095429::bigint, 'Deison Estivenson Mena Bejarano'),
      ('Óvalo 1', 'Recoge Mezcla', 1, 1, 1000088713::bigint, 'Ricardo Rincon Echeverry'),
      ('Óvalo 1', 'Recoge Mezcla', 1, 2, 1000757704::bigint, 'Juan Fernando Echavarria Taborda'),
      ('Óvalo 1', 'Encerado Contramoldes', 1, 0, 1021922581::bigint, 'Johan Taborda Giraldo'),
      ('Óvalo 1', 'Encerado Contramoldes', 1, 1, 1129684223::bigint, 'Eduar Diaz Parra'),
      ('Óvalo 1', 'Encerado Contramoldes', 1, 2, 1043014836::bigint, 'Edilberto Enrique Hernandez Fonseca'),
      ('Óvalo 1', 'Encerado Contramoldes (Auxiliar)', 1, 0, 72241684::bigint, 'Joise Palacios Correa'),
      ('Óvalo 2', 'Desprensado A', 1, 1, 5236814::bigint, 'Jose Manuel Viera Torres'),
      ('Óvalo 2', 'Desprensado A', 1, 2, 1128089252::bigint, 'Wilson Andres Copete Rodriguez'),
      ('Óvalo 2', 'Desprensado B', 1, 1, 1116494742::bigint, 'Alfonso Arley Acuña Suárez'),
      ('Óvalo 2', 'Desprensado B', 1, 2, 1101462553::bigint, 'Pablo Del Toro Ramos'),
      ('Óvalo 2', 'Tapa Huecos', 1, 0, 70568380::bigint, 'Carlos Alberto Hurtado Arango'),
      ('Óvalo 2', 'Desmolde', 1, 1, 1078457048::bigint, 'Johan Esteban Bejarano Blandon'),
      ('Óvalo 2', 'Desmolde', 1, 2, 1013458439::bigint, 'Johan Esteban Palacio Sanchez'),
      ('Óvalo 2', 'Desmolde', 2, 1, 1005680003::bigint, 'Eduar David Viloria Macea'),
      ('Óvalo 2', 'Aux. Pulido', 1, 1, 1000568852::bigint, 'Anderson Meneses Montoya'),
      ('Óvalo 2', 'Agilizador de línea', 1, 2, 3843420::bigint, 'Jhonny Rafael Ortiz Tovar'),
      ('Óvalo 2', 'Pulido - Ruteo', 1, 1, 4547503::bigint, 'Georgie Arneth Peroza Rodriguez'),
      ('Óvalo 2', 'Pulido - Ruteo', 1, 2, 1128453772::bigint, 'Andres Felipe Toro Gomez'),
      ('Óvalo 2', 'Pulidor - Perforado', 1, 1, 1032010776::bigint, 'Juan David Moreno Palacio'),
      ('Óvalo 2', 'Operario línea buffer', 1, 1, 1036668594::bigint, 'Jhon Jairo Alvarez Mesa'),
      ('Óvalo 2', 'Operario línea buffer', 1, 2, 1035972221::bigint, 'Wilmar Sanchez Hoyos'),
      ('Óvalo 2', 'Acabado 1', 1, 1, 1104697498::bigint, 'Carlos Mauricio Alarcon Hernández'),
      ('Óvalo 2', 'Acabado 1', 1, 2, 1233343213::bigint, 'Angel Yesid Leon Corrales'),
      ('Óvalo 2', 'Acabado 2', 1, 1, 1064192600::bigint, 'Andres Felipe Coneo Zapata'),
      ('Óvalo 2', 'Acabado 2', 1, 2, 1216718723::bigint, 'Miguel Arnulfo Córdoba Ramírez'),
      ('Óvalo 2', 'Acabado 3', 1, 1, 1102803461::bigint, 'Jesus David Martinez Gazabon'),
      ('Óvalo 2', 'Acabado 3', 1, 2, 1018224401::bigint, 'Andres Felipe Riasco Urrego'),
      ('Óvalo 2', 'Acabado 4', 1, 2, 1015066716::bigint, 'Juan David Rivas'),
      ('Óvalo 2', 'Reparación 1', 1, 1, 43878110::bigint, 'Mary Luz Rojas Loaiza'),
      ('Óvalo 2', 'Reparación 2', 1, 2, 98632646::bigint, 'Alexander de Jesus Mora Londoño'),
      ('Óvalo 2', 'Empaque 1', 1, 1, 98638006::bigint, 'Fredy Alberto Florez'),
      ('Óvalo 2', 'Empaque 1', 1, 2, 2558445::bigint, 'William Rafael Silva Pinto'),
      ('Óvalo 2', 'Empaque 2', 1, 0, 1023630477::bigint, 'Brayan Esneider Betancur Higuita'),
      ('Óvalo 2', 'Op. apoyo Óvalo 2', 1, 2, 15265110::bigint, 'Jhon Fredy Celis Londoño'),
      ('Calidad', 'Calidad 1', 1, 2, 1128432360::bigint, 'Natalia Martinez Orejuela'),
      ('Calidad', 'Calidad 2', 1, 1, 1020402614::bigint, 'Darlyn Alejandra Melchor Osorio'),
      ('Calidad', 'Calidad 2', 1, 2, 1026060221::bigint, 'Yurladys Ibarra Ortiz')
    ) as t(seccion, puesto, n, turno, empleado_id, nombre)
  loop
    select p.id into v_puesto from (
      select p.id, row_number() over (order by p.orden, p.id) as rn
        from public.esquema_puestos p
        join public.esquema_secciones s on s.id = p.seccion_id
       where p.planta_id = v_planta and p.activo and s.activo
         and lower(s.nombre) = lower(r.seccion) and lower(p.nombre) = lower(r.puesto)
    ) p where p.rn = r.n;
    if v_puesto is null then
      raise notice 'No se encontró el puesto % (%.º) en %: se omite %', r.puesto, r.n, r.seccion, r.nombre;
      v_falta := v_falta + 1;
    else
      insert into public.esquema_asignaciones (puesto_id, turno_id, empleado_id, estado, usuario_email)
      values (v_puesto, v_turnos[r.turno + 1], r.empleado_id, 'ocupado', 'actualizacion-excel');
      v_ok := v_ok + 1;
    end if;
  end loop;

  -- 3) Personal con novedades: las vigentes pasan a historial y se cargan las del Excel
  update public.esquema_novedades set activo = false, updated_at = now(), usuario_email = 'actualizacion-excel'
   where planta_id = v_planta and activo;
  insert into public.esquema_novedades (planta_id, empleado_id, observacion, cuenta_fte, usuario_email) values
    (v_planta, 7937984, 'Incapacidad Larga 5 años', true, 'actualizacion-excel'),  -- Enrique Carlos Velásquez Arriola
    (v_planta, 1040750888, 'Incapacidad hasta el 25 abril', true, 'actualizacion-excel'),  -- Sebastian Jaramillo Cardona
    (v_planta, 817732, 'Vacaciones', true, 'actualizacion-excel'),  -- Osmir Adrian Mejias Torrealba
    (v_planta, 1022094267, 'Vacaciones', true, 'actualizacion-excel'),  -- Yordany Cano Higuita
    (v_planta, 1001227930, 'Acabado FV', true, 'actualizacion-excel'),  -- Javier Esneider Albornoz Mosquera
    (v_planta, 1036649161, 'Aux línea buffer', true, 'actualizacion-excel'),  -- Jhonny Alexander Chaverra Ramirez
    (v_planta, 71391050, 'Preparación pintura', false, 'actualizacion-excel');  -- Alexander de Jesús Suarez Rojas

  insert into public.esquema_historial (planta_id, accion, detalle, usuario_email)
  values (v_planta, 'actualizacion_excel', format('Actualización desde el Excel: %s asignaciones, %s puestos no encontrados, 7 novedades', v_ok, v_falta), 'actualizacion-excel');

  raise notice 'Listo: % asignaciones cargadas, % puestos no encontrados', v_ok, v_falta;
end $$;
