-- =====================================================================
-- HDT de Fabricación de Moldes (carpeta "HDT FAB MOLDES", 24/12/2026)
-- Planta: Moldes · Proceso: Fabricación de moldes
-- Cada archivo es una HDT; sus hojas quedan como versiones y la última es la vigente.
-- Solo INSERT: no borra ni cambia nada existente. Si se corre dos veces no duplica
-- (los id son fijos y usan "on conflict do nothing").
-- =====================================================================
begin;

-- HDT Reparacion Pestañas Faldones.xlsx → HDT-MOL-927410
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('0598d178-da87-87f6-5dea-df4c6cdcd8c5', 'HDT-MOL-927410', 'Fabricación de moldes', 'Retirar exceso de silicona y reparar pestañas del faldón', 1, '2026-11-06', 'Brian Sánchez', null, 'motortool, herramientas de lijado y brillado, trapos limpios', 'xilol, masilla, abrasivos, silicona, Sellador xtr, desmoldante 1140 axel, trapos limpios', 'Mascarilla, Tapones auditivos, Gafas, Traje protector', '1. Pasar el motortool sobre el molde: puede rayar o dañar la superficie.
2. Aplicar masilla sobre residuos o xilol sin evaporar: afecta la adherencia.
3. Lijar antes de endurecer la masilla: puede desprenderse o deformarse.
4. Aplicar curado sin revisar el acabado: conserva las imperfecciones.
5. Aplicar silicona con reparaciones pendientes: dificulta corregir defectos.
6. Usar el motortool cerca de xilol o sus vapores: riesgo de incendio.', '1. Daño en el molde: suspender e informar al líder.
2. Grietas o daños en pestañas: detener y solicitar revisión.
3. Masilla desprendida al lijar: revisar adherencia y corregir.
4. Defectos tras el brillado: repetir el acabado antes del curado.
5. Silicona irregular: corregir antes del endurecimiento.
Nota: Reparar solo si se detectan defectos.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('0598d178-da87-87f6-5dea-df4c6cdcd8c5'::uuid, 1, '1. Tomar el motortool y raspar cuidadosamente la pestaña metálica para retirar el exceso de silicona. Realizar movimientos suaves y controlados únicamente entre la parte metálica y el borde de silicona, evitando tocar la superficie del molde.', '1. Retirar exceso de silicona.', '1. Raspar únicamente entre la pestaña metálica y la silicona.', '1. Evitar rayaduras o daños en la superficie del molde.'),
  ('0598d178-da87-87f6-5dea-df4c6cdcd8c5'::uuid, 2, '2. Inspeccionar las pestañas del faldón para identificar imperfecciones o reparaciones pendientes. Si se encuentran defectos, raspar las zonas afectadas para retirar el material sobrante y limpiar con un trapo impregnado de xilol; dejar evaporar el solvente antes de continuar.', '2. Revisar y preparar las pestañas.', '2. Limpiar las zonas que requieren reparación.', '2. Garantizar una superficie adecuada para la adherencia de la masilla.'),
  ('0598d178-da87-87f6-5dea-df4c6cdcd8c5'::uuid, 3, '3. Aplicar masilla en las zonas con imperfecciones, distribuyéndola uniformemente para corregir los defectos. Dejar endurecer según las indicaciones del material y realizar el tren de lijado correspondiente hasta obtener una superficie lisa, nivelada y sin irregularidades.', '3. Aplicar masilla y lijar.', '3. Nivelar las zonas reparadas.', '3. Evitar desniveles e imperfecciones en el acabado.'),
  ('0598d178-da87-87f6-5dea-df4c6cdcd8c5'::uuid, 4, '4. Realizar el brillado de las zonas reparadas después de completar el tren de lijado. Verificar que el acabado quede uniforme y libre de marcas; posteriormente, aplicar el curado correspondiente según el procedimiento establecido.', '4. Brillar y aplicar curado.', '4. Verificar el acabado antes del curado.', '4. Garantizar una superficie uniforme y acondicionada.'),
  ('0598d178-da87-87f6-5dea-df4c6cdcd8c5'::uuid, 5, '5. Colocar cinta de enmascarar sobre el molde y la platina, delimitando cuidadosamente el área que se va a rellenar con silicona para proteger las superficies. Posteriormente, aplicar la silicona de manera continua y uniforme sobre el borde de la pestaña, asegurando que el espacio quede completamente rellenado, sin dejar vacíos ni acumulaciones excesivas.', '5. Delimitar con cinta y aplicar silicona.', '5. Proteger el molde y la platina con cinta de enmascarar.', '5. Evitar que la silicona ensucie el molde y la platina.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '0598d178-da87-87f6-5dea-df4c6cdcd8c5'::uuid);

-- HDT_Aditivo antitac para repinte.xlsx → HDT-MOL-317182
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('f0ee34b3-bcce-a786-b750-23e438884183', 'HDT-MOL-317182', 'Fabricación de moldes', 'Repinte o fogueo de moldes con aditivo Antitac', 1, '2026-12-04', 'Ayelen Gabriela Cabrera', null, 'Balanza, recipientes de pesaje y mezcla, mezclador, equipo de aplicación y cronómetro.', 'Gelcoat, peróxido, Antitac en gotero y tabla de dosificación.', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', 'NO adicionar Antitac en las capas 1 y 2: impide la adherencia entre capas y puede generar desprendimientos. No mezclar Antitac directamente con peróxido.', 'Si se adiciona Antitac en capas 1 o 2, hay error de dosificación, contaminación o mezcla fuera de su vida útil, detener el proceso e informar al responsable.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('f0ee34b3-bcce-a786-b750-23e438884183'::uuid, 1, 'Alistar el molde según el HDT de preparación antes de foguear. Pesar el gelcoat en dos recipientes: uno para las capas 1 y 2, y otro para la capa 3.', '1. Alistar y pesar gelcoat', 'Separar el gelcoat de la tercera capa.', 'Evitar que el Antitac se incorpore en las primeras capas.'),
  ('f0ee34b3-bcce-a786-b750-23e438884183'::uuid, 2, 'Adicionar el peróxido al gelcoat del primer recipiente, según la dosificación establecida. Mezclar durante 1 minuto.', '2. Preparar primera mezcla', 'Mezclar 1 minuto. NO adicionar Antitac en las capas 1 y 2.', 'El Antitac en las primeras capas impide la adherencia entre capas de gelcoat y puede generar desprendimientos.'),
  ('f0ee34b3-bcce-a786-b750-23e438884183'::uuid, 3, 'Aplicar la primera capa. Esperar 5 minutos desde que termina la aplicación y aplicar la segunda capa con la misma mezcla.', '3. Aplicar capas 1 y 2', '5 minutos entre capas.', 'Respetar el intervalo establecido de aplicación.'),
  ('f0ee34b3-bcce-a786-b750-23e438884183'::uuid, 4, 'Consultar la tabla según el peso del gelcoat de la tercera capa. Agitar el gotero de Antitac. Verificar que el recipiente de pesaje esté limpio y tarar la balanza cuando aplique. Dosificar según la tabla.', '4. Dosificar Antitac', '1,5 % del gelcoat de la capa 3. Gramos, gramos y gotas, o solo gotas.', 'Asegurar la cantidad indicada y evitar contaminación del aditivo.'),
  ('f0ee34b3-bcce-a786-b750-23e438884183'::uuid, 5, 'Adicionar el Antitac dosificado al gelcoat de la tercera capa y mezclar 1 minuto. Después adicionar el peróxido según la dosificación establecida y mezclar 1 minuto.', '5. Preparar tercera capa', 'Primero Antitac, luego peróxido. 1 minuto de mezcla después de cada adición.', 'Garantizar la distribución uniforme del aditivo y respetar el orden de incorporación.'),
  ('f0ee34b3-bcce-a786-b750-23e438884183'::uuid, 6, 'Preparar la tercera mezcla durante la espera posterior a la segunda capa. Una vez transcurridos 5 minutos desde el final de la segunda capa, aplicar la tercera capa de gelcoat con Antitac.', '6. Aplicar tercera capa', '5 minutos entre capas 2 y 3. Antitac solo en capa 3.', 'Eliminar la pegajosidad superficial sin comprometer la adherencia entre capas.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'f0ee34b3-bcce-a786-b750-23e438884183'::uuid);

-- HDT_Repintado_Tooling_Gelcoat_v2(Recuperado automáticamente).xlsx → HDT-MOL-170193
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('d09ab47c-bef7-dafc-922f-9cd4f863dda3', 'HDT-MOL-170193', 'Fabricación de moldes', 'Preparar molde antes de foguear', 1, '2023-11-15', 'Juliana Muñoz', null, 'Manguera de aire', 'Lija #150, #320, #400, #600, Alcohol Isopropílico, Estireno, Tooling Gelcoat, MEKP, trapos, papel kraft, papel stretch', 'botas de seguridad, gafas, protector auricular, guantes, tapabocas', null, null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('d09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid, 1, '1. Cubrir con papel kraft las zonas que no se repintarán.
2. Lijar con #150 eliminando el daño.
3. Preparar bisel relación 1:8 mínimo.
4. Uniformizar con #320.
5. Afinar con #400.
6. Finalizar con #600 hasta superficie mate uniforme.', '1. Preparar zona a repintar', '1. Bisel a 45°
2. Superficie completamente mate', '1. Evitar delaminación.
2. Garantizar anclaje mecánico.'),
  ('d09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid, 2, '1. Soplar con aire seco.
2. Limpiar con alcohol isopropílico o xilol hasta que el trapo salga limpio.
3. Esperar 20 minutos para evaporación.', '2. Limpieza', '1. Poros limpios
2. Tiempo de evaporación', '1. Evitar contaminación.
2. Evitar burbujas por solvente.'),
  ('d09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid, 3, '1. Diluir Tooling Gelcoat con 3% a 5% de estireno.
2. Agitar durante 10–15 minutos.
3. Dejar reposar 15–20 minutos.
4. Catalizar con MEKP entre 1.4% y 1.6%.', '3. Preparación de pintura', '1. Dilución 3%–5%
2. MEKP 0,8%–1%', '1. Reducir viscosidad.
2. Garantizar reticulación.'),
  ('d09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid, 4, '1. Aplicar primera capa fina de anclaje.
2. Presión 45–60 psi.
3. Distancia 18–25 cm.', '4. Repinte etapa 1', '1. Presión adecuada
2. Distancia adecuada', '1. Mejor atomización.
2. Evitar piel de naranja.'),
  ('d09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid, 5, '1. Esperar 5–7 min.
2. Aplicar segunda capa húmeda cruzada.', '5. Repinte etapa 2', '1. Flash time
2. Aplicación cruzada', '1. Evitar exoterma.
2. Espesor uniforme.'),
  ('d09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid, 6, '1. Aplicar tercera capa si requiere nivelación.
2. Lograr espesor total entre 18–22 mil.
3. Dejar curar mínimo 12 h.
4. Pulir después de 24 h.
5. Postcurar a 50-60°C por 2–3 h.', '6. Repinte etapa 3', '1. Espesor uniforme
2. Curado adecuado', '1. Igualar superficie.
2. Mejor resistencia térmica.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'd09ab47c-bef7-dafc-922f-9cd4f863dda3'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('6f81629b-4857-bd57-3986-d14fa755eaac', 'HDT-MOL-170193', 'Fabricación de moldes', 'Preparar molde antes de foguear', 2, '2023-11-15', 'Juliana Muñoz', 'Sara Aguilar', 'Manguera de aire', 'Lija #150, Xilol, trapos, papel kraft, papel stretch', 'botas de seguridad, gafas, protector auricular, guantes, tapabocas', '1. Lijar molde con una lija mayor a 150 (grano más fino) para garantizar que se raye bien.', null, true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('6f81629b-4857-bd57-3986-d14fa755eaac'::uuid, 1, '1. Tomar papel kraft y cubrir la parte del molde que no se va a repintar, asegurandolo con cinta de enmascarar, y cubriendo la pestaña del molde con papel stretch (si no se va a repintar).
2. Tomar una lija #150 y lijar toda la parte del molde que se va a repintar, repertirlo hasta que se quite por completo el brillo del molde.', '1. Preparar zona a foguear', '1. Papel stretch en pestañas
2. . Molde completamente mate', '1. Para asegurar correctamente el papel kraft.
2. Para asegurar que el repinte se adhiera bien.'),
  ('6f81629b-4857-bd57-3986-d14fa755eaac'::uuid, 2, '1. Soplar con la manguera de aire para retirar por completo los residuos que quedan en los poros generados en el lijado.
2. Limpiar 4 veces la parte lijada del molde con un trapito untado de Xilol hasta que el trapito salga totalmente limpio.', '3. Retirar residuos', '1. Poros limpios
2. Trapo completamente limpio', '1. Para garantizar correcta adherencia del repinte al molde.
2. Para garanrizar correcta limpieza del molde.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '6f81629b-4857-bd57-3986-d14fa755eaac'::uuid);

-- ❌HDT Fabricación de herrajes.xlsx → HDT-MOL-605978
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('46464fe3-5e32-251f-4ee8-1e1387ae9925', 'HDT-MOL-605978', 'Fabricación de moldes', 'Fabricar o modificar herrajes', 1, '2023-09-26', 'Juliana Muñoz', null, 'Equipo MIG Soldadura', 'Tubos, perfiles, platinas, ángulos', 'botas de seguridad, gafas, protector auricular, guantes, mascarilla de soldadura, delantal', null, null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('46464fe3-5e32-251f-4ee8-1e1387ae9925'::uuid, 1, null, '1. Seleccionar y cortaar material', null, null),
  ('46464fe3-5e32-251f-4ee8-1e1387ae9925'::uuid, 2, null, '2. Soldar marco', null, null)
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '46464fe3-5e32-251f-4ee8-1e1387ae9925'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('d534824b-abdc-ea49-4a05-10e1c91b9b0c', 'HDT-MOL-605978', 'Fabricación de moldes', 'Fabricacion de herrajes de moldes', 2, '2026-10-22', 'Brian Sanchez', null, 'Equipo MIG Soldadura', 'Tubos, perfiles, platinas, ángulos', 'Botas de seguridad, gafas, protector auricular, guantes, mascarilla de soldadura, delantal', 'No manipular herramientas sin protección adecuada.
No golpear o doblar el disco para retirar residuos.', null, true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('d534824b-abdc-ea49-4a05-10e1c91b9b0c'::uuid, 1, 'Revisar las medidas y características del herraje que se va a fabricar, identificando los tubos, perfiles, platinas necesarios para realizar el trabajo. Seleccionar los materiales verificando que no presenten deformaciones, fisuras o daños que puedan afectar la resistencia del herraje.

Medir y marcar sobre cada material las dimensiones requeridas, utilizando como referencia las medidas del plano, muestra o indicaciones del supervisor.

Realizar los cortes de los materiales con la herramienta adecuada, manteniendo las piezas firmemente sujetas y siguiendo las líneas marcadas. Revisar que los cortes queden uniformes y eliminar las rebabas o bordes cortantes antes de continuar con el proceso de soldadura.', '1,Seleccionar y cortar material.', '1. Seleccionar materiales en buen estado.

2. Verificar las medidas antes de cortar.

3. Realizar cortes uniformes y retirar rebabas.', '1. Garantizar la resistencia y calidad del herraje.

2. Evitar errores dimensionales y desperdicio de material.

3. Facilitar el ensamble y prevenir lesiones por bordes cortantes.'),
  ('d534824b-abdc-ea49-4a05-10e1c91b9b0c'::uuid, 2, 'Organizar las piezas previamente cortadas sobre una superficie de trabajo estable, ubicándolas de acuerdo con la forma y dimensiones del herraje que se va a fabricar o modificar. Alinear los materiales, verificar la escuadra y comprobar que las uniones coincidan correctamente antes de iniciar la soldadura.

Revisar el estado del equipo de soldadura MIG, verificando que los cables, conexiones, pinza de masa, antorcha y sistema de alimentación se encuentren en buenas condiciones. Confirmar que el área esté libre de materiales inflamables, cuente con ventilación adecuada y que se utilicen los elementos de protección personal requeridos.

Realizar puntos de soldadura en las uniones para mantener las piezas en su posición, verificando nuevamente la alineación, escuadra y medidas del marco antes de aplicar los cordones definitivos. Corregir cualquier desviación identificada antes de continuar.

Soldar las uniones del marco mediante el equipo MIG, aplicando los cordones de acuerdo con las necesidades de resistencia y diseño del herraje. Controlar la aplicación de calor para reducir deformaciones y asegurar que las uniones queden firmes, continuas y sin defectos visibles.

Dejar enfriar el herraje en una zona segura y posteriormente inspeccionar las uniones soldadas, verificando que no presenten fisuras, porosidad visible, desprendimientos o cordones incompletos. Comprobar que las dimensiones, alineación y estructura final correspondan con lo solicitado antes de entregar el herraje.', null, null, null)
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'd534824b-abdc-ea49-4a05-10e1c91b9b0c'::uuid);

-- 👍HDT Acabado molde nuevo.xlsx → HDT-MOL-321821
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('2b5e8097-bbdd-bb26-77d5-89199a0a0d29', 'HDT-MOL-321821', 'Fabricación de moldes', 'Acabado molde nuevo o repintado', 1, null, 'Juliana Muñoz', null, 'Orbital, brilladora, goma, manguera de aire, trapos, tabla, espejo, linterna, pomo doble cara', 'lija 320, lija 400, lija 600, lija 800, lija 1000, lija 1500, lija 3000, lija 5000, D-A COARSE, orbital 80, orbital 150, orbital 320', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla', '1. Dar el acabado manual con lija sin goma o tabla, ya que se podría deformar el molde.', '1. Si el molde presenta ondulaciones o imperfecciones, comienza el proceso de acabado utilizando una lija 320 seca sobre goma para homogeneizar la superficie. Luego, retoma el proceso de lijado con las herramientas y pasos correspondientes.
2. En las zonas donde la lijadora orbital no alcance, realiza el procedimiento de forma manual con lija sobre goma para evitar deformar el molde.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('2b5e8097-bbdd-bb26-77d5-89199a0a0d29'::uuid, 1, '1. Con la lija 320 de agua sobre goma empezar a quitar el brillo del molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde.
2. Una vez finalizado el primer lijado del molde, revisar todos los lados del molde y señalar con marcador las zonas que quedaron con brillo o con acabado desigual, luego volver a pasar lija 320 de agua en goma e ir limpiando con trapo hasta validar que el brillo se retiro completamente y que el molde tiene acabado mate homogéneo.
3. Finalmente, tomar orbital y dar acabado en las 4 pestañas del molde. Comienza con una lija orbital 150, asegurándote de que las pestañas queden lisas y uniformes. Una vez que finalices un buen acabado con la lija 150, cambia a una lija 320 para refinar el acabado, logrando así una superficie más suave y uniforme.', '1. Dar acabado mate
a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede mate y sin defectos.'),
  ('2b5e8097-bbdd-bb26-77d5-89199a0a0d29'::uuid, 2, '1. Con la lija 400 de agua sobre goma empezar a darle acabado al molde iniciando desde partes superiores, laterales, piso y pestaña interna; siempre en la misma dirección y sin hacer mucha presión e ir secando el molde con un trapo seco para ir mirando donde hay brillo y para emparejar. Luego
con la lija 600 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
4. Con la lija 800 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
5. Con la lija 1500 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
6. Con la lija 3000 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
7. Con la lija 5000 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
8. Aplicar D-A COARSE con brocha en el molde, tomar brilladora con pomo doble cara y pasarla sobre todo el molde hasta que quede completamente humectado y brillante.
9. Finalmente, tomar orbital y dar acabado en las 4 pestañas del molde. Comienza con una lija orbital 150, asegurándote de que las pestañas queden lisas y uniformes. Una vez que finalices un buen acabado con la lija 150, cambia a una lija 320 para refinar el acabado, logrando así una superficie más suave y uniforme.', '2. Dar acabado brillante a molde', '1. Sin deformar el molde
2. Molde con brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede brillante y sin defectos.'),
  ('2b5e8097-bbdd-bb26-77d5-89199a0a0d29'::uuid, 3, '1. Con la lija 400 seca sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
2. Con la lija 400 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
3. Con la lija 600 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
4. Con la lija 800 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
5. Con la lija 1000 de agua sobre goma empezar a darle acabado a todo el molde iniciando desde partes superiores, laterales, piso y pestaña interna hasta recorrer todo el molde y dejarlo uniforme.
6. Finalmente, tomar orbital y dar acabado en las 4 pestañas del molde. Comienza con una lija orbital 150, asegurándote de que las pestañas queden lisas y uniformes. Una vez que finalices un buen acabado con la lija 150, cambia a una lija 320 para refinar el acabado, logrando así una superficie más suave y uniforme.', '3. Dar acabado soft mate a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede soft mate y sin defectos.'),
  ('2b5e8097-bbdd-bb26-77d5-89199a0a0d29'::uuid, 4, '1. Tomar orbital con lija 80 y pasar por todo el contramolde iniciando desde partes superiores, laterales, piso y pestañas internas hasta hasta recorrer todo el contramolde y dejarlo uniforme.
2. Tomar orbital con lija 150 y pasar por todo el contramolde iniciando desde partes superiores, laterales, piso y pestañas internas hasta hasta recorrer todo el contramolde y dejarlo uniforme.
3. Tomar orbital con lija 320 y pasar por todo el contramolde iniciando desde partes superiores, laterales, piso y pestañas internas hasta hasta recorrer todo el contramolde y dejarlo uniforme.
4. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '4. Dar acabado mate a contramoldes nuevos', '1. Contramolde homogéneo', '1. Para que la pieza no salga deforme por detrás.'),
  ('2b5e8097-bbdd-bb26-77d5-89199a0a0d29'::uuid, 5, '1. Iniciar revisión del acabado: toma el espejo y la linterna. Sin tocar las pestañas del molde, inclina el espejo hacia ellas y, con la ayuda de la linterna, deslízalo para verificar que no haya defectos.
2. Luego, inspecciona el piso del molde utilizando el espejo y la linterna a contraluz para detectar posibles imperfecciones. Si no encuentras defectos, el proceso estará completo. En caso de hallar algún defecto, vuelve al tren de lijado correspondiente y, una vez corregido, retoma la revisión.
3. Finalmente, asegúrate de que el molde tenga un buen acabado y esté libre de defectos, e informa a calidad para su validación y posterior entrega.', '5. Revisión y entrega de molde', '1. Asegurar criterios de aceptación y rechazo', '1. Para garantizar un molde con excelente acabado y sin defectos.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '2b5e8097-bbdd-bb26-77d5-89199a0a0d29'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('37d47c57-dba0-f542-2f83-0fa4f3f3f844', 'HDT-MOL-321821', 'Fabricación de moldes', 'Acabado molde nuevo o repintado', 2, null, 'Juliana Muñoz', null, 'Orbital, brilladora, goma, manguera de aire, trapos, tabla, espejo, linterna, pomo doble cara', 'lija 320, lija 400, lija 600, lija 800, lija 1000, lija 1500, lija 3000, lija 5000, D-A COARSE, orbital 80, orbital 150, orbital 320', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla', '1. Dar el acabado manual con lija sin goma o tabla, ya que se podría deformar el molde.', '1. Si el molde presenta ondulaciones o imperfecciones, comienza el proceso de acabado utilizando una lija 320 seca sobre goma para homogeneizar la superficie. Luego, retoma el proceso de lijado con las herramientas y pasos correspondientes.
2. En las zonas donde la lijadora orbital no alcance, realiza el procedimiento de forma manual con lija sobre goma para evitar deformar el molde.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('37d47c57-dba0-f542-2f83-0fa4f3f3f844'::uuid, 1, '1. Usar lija 320 sobre goma y agua para lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Luego, revisar todas las superficies del molde y marcar con un marcador las zonas que presenten brillo o un acabado desigual. Volver a lijar esas áreas con lija 320 sobre goma y agua, limpiando con un trapo hasta asegurar que el brillo se ha retirado completamente y que el molde tiene un acabado mate uniforme
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '1. Dar acabado mate
a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede mate y sin defectos.'),
  ('37d47c57-dba0-f542-2f83-0fa4f3f3f844'::uuid, 2, '1. Tomar lija 400 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
2. Tomar lija 600 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
3. Tomar lija 800 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
4. Tomar lija 1500 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
5. Tomar lija 3000 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
6. Tomar lija 5000 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
7. Aplicar D-A COARSE con brocha en el molde, tomar brilladora con pomo doble cara y pasarla sobre todo el molde hasta que quede completamente humectado y brillante.
8. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '2. Dar acabado brillante a molde', '1. Sin deformar el molde
2. Molde con brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede brillante y sin defectos.'),
  ('37d47c57-dba0-f542-2f83-0fa4f3f3f844'::uuid, 3, '1. Tomar lija 400 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
2. Tomar lija 600 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
3. Tomar lija 800 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
4. Tomar lija 1000 sobre goma y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
5. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '3. Dar acabado soft mate a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede soft mate y sin defectos.'),
  ('37d47c57-dba0-f542-2f83-0fa4f3f3f844'::uuid, 4, '1. Tomar orbital con lija 80 y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
2. Tomar orbital con lija 150 y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
3. Tomar orbital con lija 320 y agua, lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección, sin mucha presión, y secar con un trapo para verificar rayones y lograr un acabado uniforme.
4. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '4. Dar acabado mate a contramoldes nuevos', '1. Contramolde uniforme', '1. Para que la pieza no salga deforme por detrás.'),
  ('37d47c57-dba0-f542-2f83-0fa4f3f3f844'::uuid, 5, '1. Iniciar revisión del acabado: toma el espejo y la linterna. Sin tocar las pestañas del molde, inclina el espejo hacia ellas y, con la ayuda de la linterna, deslízalo para verificar que no haya defectos.
2. Luego, inspecciona el piso del molde utilizando el espejo y la linterna a contraluz para detectar posibles imperfecciones. Si no encuentras defectos, el proceso estará completo. En caso de hallar algún defecto, vuelve al tren de lijado correspondiente y, una vez corregido, retoma la revisión.
3. Finalmente, asegúrate de que el molde tenga un buen acabado y esté libre de defectos, e informa a calidad para su validación y posterior entrega.', '5. Revisión y entrega de molde', '1. Asegurar criterios de aceptación y rechazo', '1. Para garantizar un molde con excelente acabado y sin defectos.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '37d47c57-dba0-f542-2f83-0fa4f3f3f844'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('aefc9e70-f0ef-c2d0-d7aa-db0aed26b366', 'HDT-MOL-321821', 'Fabricación de moldes', 'Acabado molde nuevo o repintado', 3, null, 'Juliana Muñoz', null, 'Orbital, brilladora, goma, manguera de aire, trapos, tabla, espejo, linterna, pomo doble cara', 'lija 320, lija 400, lija 600, lija 800, lija 1000, lija 1500, lija 3000, lija 5000, D-A COARSE, orbital 80, orbital 150, orbital 320', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla', '1. Dar el acabado manual con lija sin goma o tabla, ya que se podría deformar el molde.', '1. Si el molde presenta ondulaciones o imperfecciones, comienza el proceso de acabado utilizando una lija 320 seca sobre goma para homogeneizar la superficie. Luego, retoma el proceso de lijado con las herramientas y pasos correspondientes.
2. En las zonas donde la lijadora orbital no alcance, realiza el procedimiento de forma manual con lija sobre goma para evitar deformar el molde.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('aefc9e70-f0ef-c2d0-d7aa-db0aed26b366'::uuid, 1, '1. Usar lija 320 sobre goma y agua para lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Luego, revisar todas las superficies del molde y marcar con un marcador las zonas que presenten brillo o un acabado diferente. Volver a lijar esas áreas con lija 320, usandola goma y agua, limpiando con un trapo hasta asegurar que el brillo se ha retirado completamente y que el molde tiene un acabado mate uniforme.
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '1. Dar acabado mate
a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede mate y sin defectos.'),
  ('aefc9e70-f0ef-c2d0-d7aa-db0aed26b366'::uuid, 2, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, comenzando con lija 400 sobre goma y agua. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Repetir el proceso con lija 600, luego con lija 800, lija 1500, lija 3000 y, finalmente lija 5000, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
2. Aplicar D-A COARSE con brocha en el molde, tomar brilladora con pomo doble cara y pasarla sobre todo el molde hasta que quede completamente humectado y brillante.
3. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '2. Dar acabado brillante a molde', '1. Sin deformar el molde
2. Molde con brillo y sin rayas', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede brillante y sin defectos.'),
  ('aefc9e70-f0ef-c2d0-d7aa-db0aed26b366'::uuid, 3, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, comenzando con lija 400 sobre goma y agua. Secar con un trapo para verificar que que no este con partes brillantes y lograr un acabado uniforme. Repetir el proceso con lija 600, luego con lija 800 y, finalmente, lija 1000, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
5. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '3. Dar acabado soft mate a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede soft mate y sin defectos.'),
  ('aefc9e70-f0ef-c2d0-d7aa-db0aed26b366'::uuid, 4, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, tomando orbital y comenzando con lija 80 y agua. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Repetir el proceso con lija orbital 150, luego con lija orbital 320, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '4. Dar acabado mate a contramoldes nuevos', '1. Contramolde uniforme', '1. Para que la pieza no salga deforme por detrás.'),
  ('aefc9e70-f0ef-c2d0-d7aa-db0aed26b366'::uuid, 5, '1. Iniciar revisión del acabado: toma el espejo y la linterna. Sin tocar las pestañas del molde, inclina el espejo hacia ellas y, con la ayuda de la linterna, deslízalo para verificar que no haya defectos.
2. Luego, inspecciona el piso del molde utilizando el espejo y la linterna a contraluz para detectar posibles imperfecciones. Si no encuentras defectos, el proceso estará completo. En caso de hallar algún defecto, vuelve al tren de lijado correspondiente y, una vez corregido, retoma la revisión.
3. Finalmente, asegúrate de que el molde tenga un buen acabado y esté libre de defectos, e informa a calidad para su validación y posterior entrega.', '5. Revisión y entrega de molde', '1. Asegurar criterios de aceptación y rechazo', '1. Para garantizar un molde con excelente acabado y sin defectos.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'aefc9e70-f0ef-c2d0-d7aa-db0aed26b366'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('2b4f3c73-6153-2cff-9618-97d74195612d', 'HDT-MOL-321821', 'Fabricación de moldes', 'Acabado molde nuevo o repintado', 4, null, 'Juliana Muñoz', null, 'Orbital, brilladora, goma, manguera de aire, trapos, tabla, espejo, linterna, pomo doble cara', 'lija 320, lija 400, lija 600, lija 800, lija 1000, lija 1500, lija 3000, lija 5000, D-A COARSE, orbital 80, orbital 150, orbital 320', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla', '1. Dar el acabado manual con lija sin goma o tabla, ya que se podría deformar el molde.', '1. Si el molde presenta ondulaciones o imperfecciones, comienza el proceso de acabado utilizando una lija 320 seca sobre goma para homogeneizar la superficie. Luego, retoma el proceso de lijado con las herramientas y pasos correspondientes.
2. En las zonas donde la lijadora orbital no alcance, realiza el procedimiento de forma manual con lija sobre goma para evitar deformar el molde.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('2b4f3c73-6153-2cff-9618-97d74195612d'::uuid, 1, '1. Usar lija 320 sobre goma y agua para lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Luego, revisar todas las superficies del molde y marcar con un marcador las zonas que presenten brillo o un acabado diferente. Volver a lijar esas áreas con lija 320, usandola goma y agua, limpiando con un trapo hasta asegurar que el brillo se ha retirado completamente y que el molde tiene un acabado mate uniforme.
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '1. Dar acabado mate
a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede mate y sin defectos.'),
  ('2b4f3c73-6153-2cff-9618-97d74195612d'::uuid, 2, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, comenzando con lija 400 sobre goma y agua. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Repetir el proceso con lija 600, luego con lija 800, lija 1500, lija 3000 y, finalmente lija 5000, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
2. Aplicar D-A COARSE con brocha en el molde, tomar brilladora con pomo doble cara y pasarla sobre todo el molde hasta que quede completamente humectado y brillante.
3. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '2. Dar acabado brillante a molde', '1. Sin deformar el molde
2. Molde con brillo y sin rayas', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede brillante y sin defectos.'),
  ('2b4f3c73-6153-2cff-9618-97d74195612d'::uuid, 3, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, comenzando con lija 400 sobre goma y agua. Secar con un trapo para verificar que que no este con partes brillantes y lograr un acabado uniforme. Repetir el proceso con lija 600, luego con lija 800 y, finalmente, lija 1000 de 3 in con orbital, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
5. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '3. Dar acabado soft mate a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede soft mate y sin defectos.'),
  ('2b4f3c73-6153-2cff-9618-97d74195612d'::uuid, 4, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, tomando orbital y comenzando con lija 80 y agua. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Repetir el proceso con lija orbital 150, luego con lija orbital 320, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '4. Dar acabado mate a contramoldes nuevos', '1. Contramolde uniforme', '1. Para que la pieza no salga deforme por detrás.'),
  ('2b4f3c73-6153-2cff-9618-97d74195612d'::uuid, 5, '1. Colocar plastilina haciendo tiras del diámetro de un dedo con las manos y aplicándola en todas las partes del molde: ángulos, radios, partes del bowl, superficie plana y pestañas. Asegúrate de que quede bien adherida al molde.
2.Colocar el contramolde, verificando que esté alineado con los pines. Después, coger las prensas y ubicarlas en las platinas del contramolde.
3. Sostener la prensa y comenzar a prensar, asegurando que se inicie en el lado donde esta el pin y en diagonal al prensador B, luego continuar en el centro y por ultimo en los laterales.
4. Aflojar las prensas y retirar cuidadosamente el contramolde, evitando desplazar o pisar la plastilina.
5.Usar un cuchillo sin filo para cortar los extremos de la plastilina y dejarlos rectos, procurando no dañar o mover la plastilina adherida al molde.
5. Luego, cortar varios trozos de cinta de enmascarar y pegarlos al lado de cada recorte de plastilina.
6. Con un pie de rey, medir cada recorte de plastilina a nivel del testigo. Registrar la medición obtenida directamente en la cinta con un marcador.
7.Finalmente, tomar fotos o videos en los que se vean los espesores del molde.', 'Revisar espesores', '1. Plastilina bien pegada al molde.
2. Revisar parte más delgada de cada recorte de plastilina
3. Mínimo 6 prensas', '1. Evitar mediciones incorrectas de espesor.
2. Evitar piezas con espesor delgado.
3. Evitar mediciones incorrectas de espesor.'),
  ('2b4f3c73-6153-2cff-9618-97d74195612d'::uuid, 6, '1. Iniciar revisión del acabado: toma el espejo y la linterna. Sin tocar las pestañas del molde, inclina el espejo hacia ellas y, con la ayuda de la linterna, deslízalo para verificar que no haya defectos.
2. Luego, inspecciona el piso del molde utilizando el espejo y la linterna a contraluz para detectar posibles imperfecciones. Si no encuentras defectos, el proceso estará completo. En caso de hallar algún defecto, vuelve al tren de lijado correspondiente y, una vez corregido, retoma la revisión.
3. Finalmente, asegúrate de que el molde tenga un buen acabado y esté libre de defectos, e informa a calidad para su validación y posterior entrega.', '5. Revisión y entrega de molde', '1. Asegurar criterios de aceptación y rechazo', '1. Para garantizar un molde con excelente acabado y sin defectos.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '2b4f3c73-6153-2cff-9618-97d74195612d'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('85e0bb79-0394-6a49-83b8-b93c6947e35c', 'HDT-MOL-321821', 'Fabricación de moldes', 'Acabado molde nuevo o repintado', 5, '2026-01-16', 'Juliana Muñoz', 'Sara Aguilar', 'Orbital, brilladora, goma, manguera de aire, trapos, tabla, espejo, linterna, pomo doble cara', 'lija 320, lija 400, lija 600, lija 800, lija 1000, lija 1500, lija 3000, lija 5000, D-A COARSE, orbital 80, orbital 150, orbital 320', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla', '1. Dar el acabado manual con lija sin goma o tabla, ya que se podría deformar el molde.', '1. Si el molde presenta ondulaciones o imperfecciones, comienza el proceso de acabado utilizando una lija 320 seca sobre goma para homogeneizar la superficie. Luego, retoma el proceso de lijado con las herramientas y pasos correspondientes.
2. En las zonas donde la lijadora orbital no alcance, realiza el procedimiento de forma manual con lija sobre goma para evitar deformar el molde.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('85e0bb79-0394-6a49-83b8-b93c6947e35c'::uuid, 1, '1. Usar lija 320 sobre goma y agua para lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Luego, revisar todas las superficies del molde y marcar con un marcador las zonas que presenten brillo o un acabado diferente. Volver a lijar esas áreas con lija 320, usandola goma y agua, limpiando con un trapo hasta asegurar que el brillo se ha retirado completamente y que el molde tiene un acabado mate uniforme.
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '1. Dar acabado mate
a molde', '1. Sin deformar el molde
2. Molde sin brillo', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede mate y sin defectos.'),
  ('85e0bb79-0394-6a49-83b8-b93c6947e35c'::uuid, 2, '1. Limpiar con thinner y trapo, sin exceso, todo el molde por completo
2. Observar la superficie del molde e identificar defectos como rayas, tayones, poros, corrugados.
3. Marcar con sharpie los defectos más profundos.
4. Usando tabla según tamaño y forma del moldes, intentar eliminar el defecto con lija 600, máximo 10 pasones. Si el defecto remueve, pasar la lija 600 en una sola dirección haciendo presión de manera uniforme por toda la superficie del molde.
5. Si el defecto no se elimina con lija 600, repetir el paso 4 con lija 320.
6. Cada que va dando la lija se debe ir verificando visualmente si todas las rayas presentes apuntan a la dirección de lijado para así saber cuando cambiar a la siguiente serie de lija y para los angulos usar manguera de 1/2 IN con lija.
7. Coger lija de agua 1500 con goma, doblarla y empezar a darle acabado de forma pareja sin realizar demasiada presión en tramos largos.
8. Usar lija 3000 y terminar con 5000 solo en las esquinas y con un trapo envuelto en un palito o tabla aplicar presión para darle brillo y no dejar rastro de lijas.
9. Aplicar D-A COARSE con brocha en el molde, tomar brilladora con pomo doble cara y pasarla sobre todo el molde hasta que quede completamente humectado y brillante.
10. Finalmente, usar la orbital con lija 600 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '2. Dar acabado brillante al molde', '1. Sin deformar el molde
2. Molde con brillo y sin rayas', '1. Para que la pieza no salga deforme.
2. Para que el acabado de la pieza quede brillante y sin defectos.'),
  ('85e0bb79-0394-6a49-83b8-b93c6947e35c'::uuid, 3, '1. Lijar todo el molde (partes superiores, laterales, piso y pestaña interna) en una sola dirección y con poca presión, tomando orbital y comenzando con lija 80 y agua. Secar con un trapo para verificar rayones y lograr un acabado uniforme. Repetir el proceso con lija orbital 150, luego con lija orbital 320, asegurándose en cada paso de secar y verificar que el acabado sea uniforme y libre de imperfecciones.
2. Finalmente, usar la orbital con lija 150 para dar acabado a las 4 pestañas del molde hasta que queden lisas y uniformes. Después, repetir el proceso con lija 320 para finalizar el acabado en pestañas.', '3. Dar acabado mate a contramoldes nuevos', '1. Contramolde uniforme', '1. Para que la pieza no salga deforme por detrás.'),
  ('85e0bb79-0394-6a49-83b8-b93c6947e35c'::uuid, 4, '1. Colocar plastilina haciendo tiras del diámetro de un dedo con las manos y aplicándola en todas las partes del molde: ángulos, radios, partes del bowl, superficie plana y pestañas. Asegúrate de que quede bien adherida al molde.
2.Colocar el contramolde, verificando que esté alineado con los pines. Después, coger las prensas y ubicarlas en las platinas del contramolde.
3. Sostener la prensa y comenzar a prensar, asegurando que se inicie en el lado donde esta el pin y en diagonal al prensador B, luego continuar en el centro y por ultimo en los laterales.
4. Aflojar las prensas y retirar cuidadosamente el contramolde, evitando desplazar o pisar la plastilina.
5.Usar un cuchillo sin filo para cortar los extremos de la plastilina y dejarlos rectos, procurando no dañar o mover la plastilina adherida al molde.
5. Luego, cortar varios trozos de cinta de enmascarar y pegarlos al lado de cada recorte de plastilina.
6. Con un pie de rey, medir cada recorte de plastilina a nivel del testigo. Registrar la medición obtenida directamente en la cinta con un marcador.
7.Finalmente, tomar fotos o videos en los que se vean los espesores del molde.', 'Revisar espesores', '1. Plastilina bien pegada al molde.
2. Revisar parte más delgada de cada recorte de plastilina
3. Mínimo 6 prensas', '1. Evitar mediciones incorrectas de espesor.
2. Evitar piezas con espesor delgado.
3. Evitar mediciones incorrectas de espesor.'),
  ('85e0bb79-0394-6a49-83b8-b93c6947e35c'::uuid, 5, '1. Iniciar revisión del acabado: toma el espejo y la linterna. Sin tocar las pestañas del molde, inclina el espejo hacia ellas y, con la ayuda de la linterna, deslízalo para verificar que no haya defectos.
2. Luego, inspecciona el piso del molde utilizando el espejo y la linterna a contraluz para detectar posibles imperfecciones. Si no encuentras defectos, el proceso estará completo. En caso de hallar algún defecto, vuelve al tren de lijado correspondiente y, una vez corregido, retoma la revisión.
3. Finalmente, asegúrate de que el molde tenga un buen acabado y esté libre de defectos, e informa a calidad para su validación y posterior entrega.', '5. Revisión y entrega de molde', '1. Asegurar criterios de aceptación y rechazo', '1. Para garantizar un molde con excelente acabado y sin defectos.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '85e0bb79-0394-6a49-83b8-b93c6947e35c'::uuid);

-- 👍HDT Alargamiento riel molde.xlsx → HDT-MOL-429033
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('78868ddd-11f8-0845-b0e9-121c977e89f6', 'HDT-MOL-429033', 'Fabricación de moldes', 'Alargar riel moldes', 1, '2024-09-26', 'Juliana Muñoz', null, 'Pulidora eléctrica 4 1/2IN, martillo, cinzel, pulidora neumática 4 1/2IN, flexómetro, marcador, escuadra metálica, equipo soldadura mig', 'disco corte diamantado 4 1/2IN, disco de desbaste 4 1/2IN, PERFIL EN U C:10, VARILLA 1/2IN', 'botas de seguridad, gafas, protector auricular, guantes anticorte, careta soldadura, peto de carnaza.', '1. Dejar riel a nivel de la pestaña del molde, para evitar accidentes en planta de producción.', null, true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('78868ddd-11f8-0845-b0e9-121c977e89f6'::uuid, 1, '1. Ingresar por medio de un carro con ruedas molde con contramolde y con ayuda de un compañero ubicarlos sobre la mesa de trabajo fija de soldadura.
2. Revisar rieles actuales del molde y si tiene mucha masa: retirar la masa del riel del molde con ayuda de cinzel y martillo y finalizar puliendo con pulidora neumática y disco de desbaste de 4 1/2IN; en caso de que no tenga masa, pulir directamente el riel con pulidora neumática y disco de desbaste de 4 1/2 hasta que quede completamente limpio el borde del riel.', '1. Ingresar molde y preparar zona', '1. Molde con contramolde
2. Riel limpio', '1. Para evitar daños en el molde por residuos
2. Para garantizar acople correcto del riel a unir'),
  ('78868ddd-11f8-0845-b0e9-121c977e89f6'::uuid, 2, '1. Tomar dos recortes de perfil en u y ubicarlos en los dos rieles qué quedan de frente, luego apoyar un tubo o pinza (masa del electrodo) entre el molde y la mesa métalica y proceder a soldar los recortes de perfil nuevo junto con el del molde.
2. Ubicar escuadra de forma vertical en la pestaña del molde y marcar el límite del molde, a partir de esta raya medir 2cm más y marcar nuevamente una línea. Luego, tomar pulidora eléctrica con disco de corte 4 1/2, unicarse de lado al riel y cortar riel sobre la última línea de marcada.
3. Girar molde y repetir mismo procedimiento en los dos rieles faltantes.', '2. Colocar riel', '1. Soldar perfil en u
2. 2cm por fuera de la pestaña del molde', '1. Para realizar unión entre riel viejo y riel nuevo
2. Para garantizar medida correcta de riel'),
  ('78868ddd-11f8-0845-b0e9-121c977e89f6'::uuid, 3, '1. Tomar un recorte de varilla 1/2IN y unirlo en ambos rieles entre la pestaña del molde y el riel nuevo en diagonal; luego apoyar un tubo o pinza (masa del electrodo) entre el molde y la mesa métalica y proceder a soldar debajo de la pestaña del molde y en el riel.
2. Girar molde y repetir mismo procedimiento en los dos rieles faltantes.', '3. Colocar refuerzo de varilla', '1. varilla diagonal', '1. Para darle resistencia al riel'),
  ('78868ddd-11f8-0845-b0e9-121c977e89f6'::uuid, 4, '1. Con ayuda de un compañero pasar molde con contramolde a mesa auxiliar de ruedas y voltear molde con contramolde boca abajo, luego apoyar un tubo o pinza (masa del electrodo) entre el molde y la mesa métalica y proceder a soldar puntos externos de la unión de la varilla debajo del molde y del riel.', '4. Reforzar molde', '1. Soldar puntos externos', '1. Para garantizar correcta fijación del riel y la varilla'),
  ('78868ddd-11f8-0845-b0e9-121c977e89f6'::uuid, 5, '1. Tomar llave de expansión y abrir el riel al mismo nivel que el riel anterior para que no quede escala.
2. Sacar molde por medio del carro de ruedas y con ayuda de un compañero, voltear molde con contramolde nuevamente.
2. Reportar molde a líder o supervisor y entregar.', '5. Abrir riel y entregar molde', '1. Riel sin escala', '1. Para garantizar correcto funcionmiento del riel en cadenas de producción.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '78868ddd-11f8-0845-b0e9-121c977e89f6'::uuid);

-- 👍HDT App Moldes.xlsx → HDT-MOL-597101
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('4dd2364e-10e3-6161-8b04-1f84b7ca1289', 'HDT-MOL-597101', 'Fabricación de moldes', 'Tablet', 1, '2023-05-24', 'Juliana Muñoz', null, 'Tablet, lapicero, cuaderno', 'Internet', 'botas de seguridad, gafas, protector auricular', '1. sacar o ingresar MP física sin hacer su respectivo procedimiento en la App, para evitar desfaces en el inventario.', '1. Si no hay internet, realizar las salidas en una hoja y luego cuando vuelva el internet ingresarla en la App.
2. Prohibido firma la hoja de traslado si la información no coincide con la MP física.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid, 1, '1. Recibir hoja de traslado y verificar en la columna "A almacén" que la bodega sea MP-06, luego validar la descripción del artículo y la cantidad en la columna liberado, después validar que coincida lo digitado en la hoja con los insumos físicos y firmar, finalizar tomando foto al traslado con la tablet y organizando la MP en su lugar.
2. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar entrada, luego en la casilla concepto seleccionar abastecimiento, en observaciones colocar el nombre del supervisor o el motivo, despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '1. Ingresar MP en la App de moldes.', '1. Bodega MP-06.
2. Validar chulo verde.
3. Unidad de medida igual.', '1. Para garantizar que la MP ingrese a mi bodega.
2. Para validar información personal.
3. Para no afectar el inventario.'),
  ('4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid, 2, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar salida, luego en la casilla concepto seleccionar molde nuevo, en la casilla código de molde asociado buscar el # de serie del molde que se está fabricando, en observaciones colocar el nombre del supervisor o el motivo, despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '2. Dar salida de MP/moldes nuevos', '1. Bodega MP-06.
2. Validar chulo verde.
3. Unidad de medida igual.', '1. Para garantizar que la MP ingrese a mi bodega.
2. Para validar información personal.
3. Para no afectar el inventario.'),
  ('4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid, 3, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar salida, luego en la casilla concepto seleccionar abastecimiento, en observaciones colocar el nombre del supervisor o el motivo, despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '3. Dar salida de MP', '1. Validar chulo verde
2. Unidad de medida igual', '1. Para validar información personal
2. Para no afectar el inventario'),
  ('4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid, 4, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N.
2. Buscar en el listado el molde que se va a entregar y seleccionarlo en el lápiz, despues seleccionar calendario en fecha entrega y poner la fecha del día actual, seguir colocando en estado seleccionar, entregado.
3. En la siguiente pestaña seleccionar en datos adjuntos "adjuntar un archivo" -> hacer una foto y tomar foto, luego seleccionar icono de guardar y finalmente se valida que toda la información esté correcta y selecciono otra vez guardar.', '4. Entregar molde nuevo', '1. validar chulo verde
2. Estado entregado
3. tomar foto', '1. Para validar información personal
2. Para garantizar que el molde quede entregado
3. Para dejar evidencia del estado del molde nuevo'),
  ('4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid, 5, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N.
2. Dar click el simbolo + (ingresar molde), en la opción código de molde escribir el número de serie del molde que se va a ingresar, en estado seleccionar en reparación, en la casilla defectos a reparar buscar los defectos o modificaciones que se le harán al molde y seleccionarlos, en tipo de reparación seleccionar especial, en responsable colocar la persona que se encargará, en la casilla H altura de pestaña poner la altura de la pestaña del molde en mm, en fecha esperada seleccionar el calendario y poner la fecha sugerida que nos muestra la app, revisar la información seleccionar guardar.', '5. Ingresar molde reparación/modificación', '1. validar chulo verde
2. Estado en reparación
3. Fecha esperada', '1. Para validar información personal
2. Para garantizar que el molde quede bien ingresado en la app
3. Para hacer seguimiento a entrega'),
  ('4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid, 6, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a solicitar, luego en la casilla Tipo seleccionar solicitud de traslado, luego en la casilla concepto seleccionar (reparaciones o molde nuevo dependiendo para donde sea), despues ir a cantidad y añadirla, revisar que todo esté OK y seleccionar el icono guardar.', '6. Solicitar materias primas', '1. validar chulo verde
2. Tipo: solicitud de traslado
3. Reparación/molde nuevo', '1. Para validar información personal
2. Para garantizar buena marcación en la app
3. Para saber a que bodega va la MP.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '4dd2364e-10e3-6161-8b04-1f84b7ca1289'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e', 'HDT-MOL-597101', 'Fabricación de moldes', 'Ingresar información en la app control de piso moldes', 2, '2024-03-14', 'Juliana Muñoz', null, 'Tablet, lapicero, cuaderno o block', 'Internet', 'botas de seguridad, gafas, protector auricular', '1. sacar o ingresar MP física sin hacer su respectivo procedimiento en la App, para evitar desfaces en el inventario.', '1. Si no hay internet, realizar las salidas en una hoja y luego cuando vuelva el internet ingresarla en la App.
2. Prohibido firma la hoja de traslado si la información no coincide con la MP física.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 1, '1. Recibir hoja de traslado y verificar en la columna "A almacén" que la bodega sea MP-06, luego validar la descripción del artículo y la cantidad en la columna liberado, después validar que coincida lo digitado en la hoja con los insumos físicos y firmar, finalizar tomando foto al traslado con la tablet y organizando la MP en su lugar.
2. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar entrada, luego en la casilla concepto seleccionar abastecimiento, en observaciones colocar el nombre de la planta (fabricación o reparación), despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '1. Ingresar MP en la App de moldes.', '1. Bodega MP-06.
2. Validar chulo verde.
3. Unidad de medida igual.', '1. Para garantizar que la MP ingrese a mi bodega.
2. Para validar información personal.
3. Para no afectar el inventario.'),
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 2, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar salida, luego en la casilla concepto seleccionar molde nuevo, en la casilla código de molde asociado buscar el # de serie del molde que se está fabricando, en observaciones colocar el nombre del supervisor o el motivo, despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '2. Dar salida de MP/moldes nuevos', '1. Bodega MP-06.
2. Validar chulo verde.
3. Unidad de medida igual.', '1. Para garantizar que la MP ingrese a mi bodega.
2. Para validar información personal.
3. Para no afectar el inventario.'),
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 3, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
2. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar salida, luego en la casilla concepto seleccionar abastecimiento, en observaciones colocar la planta (fabricación o reparación), despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '3. Dar salida de MP', '1. Validar chulo verde
2. Unidad de medida igual', '1. Para validar información personal
2. Para no afectar el inventario'),
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 4, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N.
2. Buscar en el listado el molde que se va a entregar y seleccionarlo en el lápiz, despues seleccionar calendario en fecha entrega y poner la fecha del día actual, en estado seleccionar entregado.
3. En la siguiente pestaña seleccionar en datos adjuntos "adjuntar un archivo" -> hacer una foto y tomar foto, luego seleccionar icono de guardar y finalmente se valida que toda la información esté correcta y selecciono otra vez guardar.', '4. Entregar molde nuevo', '1. validar chulo verde
2. Estado entregado
3. tomar foto', '1. Para validar información personal
2. Para garantizar que el molde quede entregado
3. Para dejar evidencia del estado del molde nuevo'),
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 5, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N.
2. Dar click el simbolo + (ingresar molde), en la opción código de molde escribir el número de serie del molde que se va a ingresar, en estado seleccionar en reparación, en la casilla defectos a reparar buscar los defectos o modificaciones que se le harán al molde y seleccionarlos, en tipo de reparación seleccionar especial, en responsable colocar la persona que se encargará, en la casilla H altura de pestaña poner la altura de la pestaña del molde en mm, en fecha esperada seleccionar el calendario y poner la fecha sugerida que nos muestra la app, revisar la información seleccionar guardar.
3. Validar los moldes que salen para el dia actual con defecto de desmanchado y en observaciones "app nueva", ir a la planta por ellos y al momento de tenerlos en la sección, modificar el registro en la app y cambiar el estado "en espera - producción" a "en reparación".', '5. Ingresar molde reparación/modificación', '1. validar chulo verde
2. Estado en reparación
3. Fecha esperada', '1. Para validar información personal
2. Para garantizar que el molde quede bien ingresado en la app
3. Para hacer seguimiento a entrega'),
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 6, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a solicitar, luego en la casilla Tipo seleccionar solicitud de traslado, luego en la casilla concepto seleccionar (reparaciones o molde nuevo dependiendo para donde sea), despues ir a cantidad y añadirla, revisar que todo esté OK y seleccionar el icono guardar.', '6. Solicitar materias primas', '1. validar chulo verde
2. Tipo: solicitud de traslado
3. Reparación/molde nuevo', '1. Para validar información personal
2. Para garantizar buena marcación en la app
3. Para saber a que bodega va la MP.'),
  ('00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid, 7, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N (si es algo de fabricación) o RR (Si es algo de reparaciones).
2. Buscar en el listado el molde que se va a entregar y seleccionarlo en el lápiz, despues seleccionar calendario en fecha entrega y poner la fecha del día actual, en estado seleccionr y poner entregado (si es una reparación/modificación) o destruido si el molde se destruyo.
3. En la siguiente pestaña seleccionar en datos adjuntos "adjuntar un archivo" -> hacer una foto y tomar foto, luego seleccionar icono de guardar y finalmente se valida que toda la información esté correcta y selecciono otra vez guardar.', '7. Entregar molde reparación/modificación/
destrucción', '1. validar chulo verde
2. Estado entregado
3. tomar foto', '1. Para validar información personal
2. Para garantizar que el molde quede entregado
3. Para dejar evidencia del estado del molde nuevo')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '00c43a2e-a9e9-fde9-0cc1-e026cd37e85e'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d', 'HDT-MOL-597101', 'Fabricación de moldes', 'Ingresar información en la app control de piso moldes', 3, '2025-07-16', 'Jakeline Chaverra', null, 'Tablet, lapicero, cuaderno o block', 'Internet', 'botas de seguridad, gafas, protector auricular', '1. sacar o ingresar MP física sin hacer su respectivo procedimiento en la App, para evitar desfaces en el inventario.
2. Solo los líderes, supervisores o coordinadores del área pueden registrar las salidas en este inventario. Si algún otro compañero necesita la materia prima, debe notificarlo inmediatamente al líder o supervisor.', '1. Si no hay internet, realizar las salidas en una hoja y luego cuando vuelva el internet ingresarla en la App.
2. Prohibido firma la hoja de traslado si la información no coincide con la MP física.
3. En el inventario impreso plastificado se pueden registrar las salidas que no se puedan realizar de inmediato en la aplicación, con el fin de evitar que se descuadre el inventario.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 1, '1. Recibir hoja de traslado y verificar en la columna "A almacén" que la bodega sea MP-06, luego validar la descripción del artículo y la cantidad en la columna liberado, después validar que coincida lo digitado en la hoja con los insumos físicos y firmar, finalizar tomando foto al traslado con la tablet y organizando la MP en su lugar.
2. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar entrada, luego en la casilla concepto seleccionar abastecimiento, en observaciones colocar el nombre de la planta (fabricación o reparación), despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '1. Ingresar MP en la App de moldes.', '1. Bodega MP-06.
2. Validar chulo verde.
3. Unidad de medida igual.', '1. Para garantizar que la MP ingrese a mi bodega.
2. Para validar información personal.
3. Para no afectar el inventario.'),
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 2, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar salida, luego en la casilla concepto seleccionar molde nuevo, en la casilla código de molde asociado buscar el # de serie del molde que se está fabricando, en observaciones colocar el nombre del supervisor o el motivo, despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '2. Dar salida de MP/moldes nuevos', '1. Bodega MP-06.
2. Validar chulo verde.
3. Unidad de medida igual.', '1. Para garantizar que la MP ingrese a mi bodega.
2. Para validar información personal.
3. Para no afectar el inventario.'),
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 3, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
2. En la casilla materia prima buscar el insumo a ingresar, luego en la casilla Tipo seleccionar salida, luego en la casilla concepto seleccionar abastecimiento, en observaciones colocar la planta (fabricación o reparación), despues voy a cantidad y añado la cantidad, reviso que todo esté OK y le doy en el icono guardar.', '3. Dar salida de MP', '1. Validar chulo verde
2. Unidad de medida igual', '1. Para validar información personal
2. Para no afectar el inventario'),
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 4, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N.
2. Buscar en el listado el molde que se va a entregar y seleccionarlo en el lápiz, despues seleccionar calendario en fecha entrega y poner la fecha del día actual, en estado seleccionar entregado.
3. En la siguiente pestaña seleccionar en datos adjuntos "adjuntar un archivo" -> hacer una foto y tomar foto, luego seleccionar icono de guardar y finalmente se valida que toda la información esté correcta y selecciono otra vez guardar.', '4. Entregar molde nuevo', '1. validar chulo verde
2. Estado entregado
3. tomar foto', '1. Para validar información personal
2. Para garantizar que el molde quede entregado
3. Para dejar evidencia del estado del molde nuevo'),
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 5, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N.
2. Dar click el simbolo + (ingresar molde), en la opción código de molde escribir el número de serie del molde que se va a ingresar, en estado seleccionar en reparación, en la casilla defectos a reparar buscar los defectos o modificaciones que se le harán al molde y seleccionarlos, en tipo de reparación seleccionar especial, en responsable colocar la persona que se encargará, en la casilla H altura de pestaña poner la altura de la pestaña del molde en mm, en fecha esperada seleccionar el calendario y poner la fecha sugerida que nos muestra la app, revisar la información seleccionar guardar.
3. Validar los moldes que salen para el dia actual con defecto de desmanchado y en observaciones "app nueva", ir a la planta por ellos y al momento de tenerlos en la sección, modificar el registro en la app y cambiar el estado "en espera - producción" a "en reparación".', '5. Ingresar molde reparación/modificación', '1. validar chulo verde
2. Estado en reparación
3. Fecha esperada', '1. Para validar información personal
2. Para garantizar que el molde quede bien ingresado en la app
3. Para hacer seguimiento a entrega'),
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 6, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar)-> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción azúl "consumo materia prima".
3. En la casilla materia prima buscar el insumo a solicitar, luego en la casilla Tipo seleccionar solicitud de traslado, luego en la casilla concepto seleccionar (reparaciones o molde nuevo dependiendo para donde sea), despues ir a cantidad y añadirla, revisar que todo esté OK y seleccionar el icono guardar.', '6. Solicitar materias primas', '1. validar chulo verde
2. Tipo: solicitud de traslado
3. Reparación/molde nuevo', '1. Para validar información personal
2. Para garantizar buena marcación en la app
3. Para saber a que bodega va la MP.'),
  ('45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid, 7, '1. En la tablet, se da click en la app control de piso moldes -> click en la casita azul -> en el recuadro de novedades dar click en la X (cerrar) -> en la flecha verde buscar el nombre -> en la casilla de abajo poner la cédula -> click en la opción roja "moldes" y en la lista desplegable filtrar RE+N (si es algo de fabricación) o RR (Si es algo de reparaciones).
2. Buscar en el listado el molde que se va a entregar y seleccionarlo en el lápiz, despues seleccionar calendario en fecha entrega y poner la fecha del día actual, en estado seleccionr y poner entregado (si es una reparación/modificación) o destruido si el molde se destruyo.
3. En la siguiente pestaña seleccionar en datos adjuntos "adjuntar un archivo" -> hacer una foto y tomar foto, luego seleccionar icono de guardar y finalmente se valida que toda la información esté correcta y selecciono otra vez guardar.', '7. Entregar molde reparación/modificación/
destrucción', '1. validar chulo verde
2. Estado entregado
3. tomar foto', '1. Para validar información personal
2. Para garantizar que el molde quede entregado
3. Para dejar evidencia del estado del molde nuevo')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '45678f18-7ed6-c0fe-cfb0-e0ff9de2de0d'::uuid);

-- 👍HDT Destrucción moldes o modelos.xlsx → HDT-MOL-528412
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('bbd4ffaf-34c1-bbcb-2c5b-ed3835e2a285', 'HDT-MOL-528412', 'Fabricación de moldes', 'Destruir moldes o modelos', 1, '2024-01-31', 'Juliana Muñoz', null, 'Pulidora, martillo, cuchillo, estibas', 'Disco corte 4 1/2IN, papel stretch', 'botas de seguridad, gafas, protector auricular, guantes anticorte, manga anticorte, traje de partículas, careta media cara, con filtros de partículas y peto de carnaza.', '1. Dejar moldes o modelos con forma definida, para evitar copia de la referencia.', null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('bbd4ffaf-34c1-bbcb-2c5b-ed3835e2a285'::uuid, 1, '1. Ubicar los contramoldes correspondientes a los moldes a destruir en las estibas, apilandolos y cubirirlos con papel stretch por todo el alrededor de la pila.', '1. Disponer contramoldes', '1. Contramoldes apilados con papel stretch', '1. Para que los contramoldes queden bien apilonados.'),
  ('bbd4ffaf-34c1-bbcb-2c5b-ed3835e2a285'::uuid, 2, '1. Ubicar molde destruir sobre una mesa anclada dentro de la cabina de pulido y cortar bowl con pulidora y disco de corte de 4 1/2IN completamente.
2. Luego, con un martillo golpear la parte cortada para retirarla del molde.', '2. Cortar bowl pieza molde', '1. Molde sin forma
2. Retirar parte cortada', '1. Para garantizar correcta destrucción.
2. Para disponerla correctamente.'),
  ('bbd4ffaf-34c1-bbcb-2c5b-ed3835e2a285'::uuid, 3, '1. Apilar moldes destruidos sobre una estiba cubriendolos con papel strech.', '3. Apilar estibas de moldes destruidos', '1. Estiba con papel strech', '1. Para que los moldes queden bien apilonados.'),
  ('bbd4ffaf-34c1-bbcb-2c5b-ed3835e2a285'::uuid, 4, '1. Colocar estiba en el área de la entrada y salida de moldes y notificar al área de residuos para que recojan la estiba. 2. Reportar números de serie de los moldes destruidos a la líder de moldes.', '4. Entregar moldes destruidos', '1. Disponer residuos', '1. Para que los moldes destruidos se puedan retirar adecuadamente de la compañía.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'bbd4ffaf-34c1-bbcb-2c5b-ed3835e2a285'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('0b3e9209-5425-dfd4-a6f9-a019251f7938', 'HDT-MOL-528412', 'Fabricación de moldes', 'Destruir moldes', 2, '2024-01-31', 'Juliana Muñoz', null, 'Pulidora eléctrica 4 1/2IN, martillo, cuchillo, estibas, llave de 3/4', 'Disco corte diamantado 4 1/2IN, papel stretch, estiba', 'botas de seguridad, gafas, protector auricular, guantes anticorte, manga anticorte, traje de partículas, careta media cara, con filtros de partículas y peto de carnaza.', '1. Apilar contramolde con molde a destruir uno sobre otro porque al engancharse puede ocurrir un accidente.', '1. En caso de que hayan muchos moldes para destruir, disponerlos con dos estibas (1 para moldes y 1 para contramoldes).
2. Cuando se acabe el disco diamantado de 4 1/2 IN tomar los reutilizados del tallet mtto.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('0b3e9209-5425-dfd4-a6f9-a019251f7938'::uuid, 1, '1. Con ayuda de otro compañero tomar y levantar el contramolde, colcarlo en la estiba de destrucción cuidando la postura al agacharse, luego separar moldes y ubicar de a un molde en las mesas de transporte de moldes, con ayuda de una llave de 3/4 aflojar el tornillo del mamonete y cuando este suelto retirarlo completamente y entregarselos al supervisor, luego ingresar los moldes a la cabina de pulido arrastrando el carrito de la manigueta.', '1. Separar moldes', '1. Flexionar rodillas
2. Retirar tornillo de mamonete', '1. Para cuidar postura de la columna
2. Para reutilizarlo y minimizar desperdicios'),
  ('0b3e9209-5425-dfd4-a6f9-a019251f7938'::uuid, 2, '1. Tomar pulidora eléctrica de 4 1/2IN y validar que tenga el disco correcto y en buen estado de guaya, luego, proceder a realizar cortes verticales en la parte superior del bowl cada 10cm hasta completar toda la superficie, después realizar líneas horizontales cada 10cm hasta completar toda la superficie superior del bowl, seguidamente, ubicarse de frente al molde e iniciar a cortar la pared del bowl en el centro ubicándo la pulidora horizontal, luego girar cada lado y cortar paredes de igual forma.
2. Tomar martillo y golpear bowl y paredes cortadas hasta retirar las partes sobrantes correctamente y disponerlas en el molde.', '2. Destruir molde', '1. Molde sin forma
2. Cortes cada 10cm', '1. Para garantizar correcta destrucción
2. Para realizar corte adecuado'),
  ('0b3e9209-5425-dfd4-a6f9-a019251f7938'::uuid, 3, '1. Tomar carro con molde destruido y con ayuda de la manigueta sacarlo de la cabina de pulido.
2. Con ayuda de otro compañero tomar el molde y colocarlo en la estiba donde se ubicaron los contramoldes, luego tomar papel streetch y cubrir de papel toda la estiba hasta que queden bien sujetados. Y finalmente, retirar estiba con ayuda de estibador a la zona de entradas y salidas de moldes.', '3. Apilar moldes destruidos', '1. Estiba cubierta', '1. Para que los moldes queden bien asegurados')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '0b3e9209-5425-dfd4-a6f9-a019251f7938'::uuid);

-- 👍HDT Laminación.xlsx → HDT-MOL-338144
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3', 'HDT-MOL-338144', 'Fabricación de moldes', 'Laminación moldes, modelos o contramoldes', 1, '2024-11-14', 'Juliana Muñoz', null, 'Rodillo de cerdas, rodillo de aluminio, ventury, cuchillo, brocha 3IN', 'Manta matt 225, Matt 450, Volan de fibra de vidrio, Roving P-100, Resina 2870, Peróxido 925H, Masilla roja, talco malla 44, tela alumina #36 (lija), Alumina, aerosil', 'botas de seguridad, gafas, protector auricular, guantes de caucho amarillos, mascarilla media cara, bata plástica, guante de nitrilo', '1. Dejar molde sin vacio luego de aplicar fibra 225, para evitar que se desmolde o se generen defectos en el molde.', null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 1, '1. Corta las fibras (matt 450, manta 225, volan de fibra de vidrio y roving P-100) según las medidas del molde que vas a laminar, para esto, se ubica un pedazo de tela grande sobre el molde simulando la colocación y se recorta el exceso.', '1. Recortar fibras', '1. Cantidades de acuerdo a la referencia del molde', '1. Para que encajen correctamente en el molde, asegurando una laminación uniforme y sin desperdicio.'),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 2, '1. Tomar listón de roving P-100, mézclarlo con resina 2870 y peróxido al 1.5% hasta humectar completamente el cordón, luego, colócalo usando guantes de nitrilo en las pestañas internas del molde y el desagüe, y deja gelar. Luego, prepara una mezcla de gelcoat rojo, aerosil y peróxido al 1.5%, y aplícala con guantes de nitrilo en las pestañas exteriores, interiores y desagüe del molde.', '2. Aplicar cordón y masillar', '1. Aplicación uniforme', '1. Para asegurar buena adherencia de las masillas y el cordón en el molde.'),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 3, '1. Mezclar resina con peróxido al 1% en un recipiente plástico, asegurandose de que la mezcla quede homogenea.
2. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina en la superficie del molde, Iniciar aplicando recortes de 225 en esquinas y fondo del bowl asentando con brocha de 3 pulgadas y la mezcla de resina con peróxido. Luego, vestir el molde con más recortes de fibra 225 y aplicar más resina con peróxido con brocha 3 pulgadas. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo metálico de 4.3 pulgadas de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar.
2. Cuando la capa de manta 225 esté completamente seca, conecta la manguera transparente del sistema venturi con la manguera transparente del modelo. Luego, toma la manguera negra del venturi y acóplala al conector del venturi que se encuentra en el suelo
3. Luego, validar si la fibra 225 tiene burbujas. Si las tiene, reventar las burbujas con un cuchillo y luego masillar las áreas afectadas con mezcla de gelcoat rojo, aerosil y peróxido al 1.5%. Una vez que la fibra esté seca, lijarla con tela de alumina #36 hasta que quede uniforme. Si no tiene burbujas, lijar directamente toda la fibra con tela alumina #36 hasta que quede uniforme.', '2. Aplicar
manta matt 225', '1. Sin burbujas
2. Molde con vacío', '1. Para garantizar una capa de manta 225 uniforme y bien adherida.
2. Para asegurar una adhesión completa de la fibra y mejorar la calidad de la laminación, evitando imperfecciones.'),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 4, '1. Mezclar resina con peróxido al 1% en un recipiente plástico, asegurandose de que la mezcla quede homogenea.
2. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina en la superficie del molde, Iniciar aplicando recortes de 450 en esquinas y fondo del bowl asentando con brocha de 3 pulgadas y la mezcla de resina con peróxido. Luego, vestir el molde con más recortes de fibra 450 y aplicar más resina con peróxido con brocha 3 pulgadas. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo metálico de 4.3 pulgadas de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar.', '3. Aplicar primera capa
MATT 450', '1. Sin burbujas', '1. Para garantizar una capa de manta 450 uniforme y bien adherida.'),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 5, '1. Mezclar resina con alumina y peróxido al 1% en un recipiente plástico, asegurandose de que la mezcla quede homogenea.
2. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina cargada en la superficie del molde, Iniciar aplicando recortes de 450 en esquinas y fondo del bowl asentando con brocha de 3 pulgadas y la mezcla de resina cargada. Luego, vestir el molde con más recortes de fibra 450 y aplicar más mezcla de resina cargada con brocha 3 pulgadas. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo metálico de 4.3 pulgadas de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar.
3. Cuando la capa de 450 esté completamente seca, aplicar volan de fibra de vidrio: en esquinas muy agudas colocar listones que cubran completamente las esquinas y asentar la fibra con mezcla de resina, luego, tomar una brocha de 3 pulgadas y aplicar mezcla de resina cargada en la superficie del molde. Luego, vestir el molde con recortes de volan fibra de vidrio en todo el molde, aplicar más resina con peróxido, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo de aluminio de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar.
4. Por último, aplicar ultima cappa de MATT 450: tomar una brocha de 3 pulgadas y aplicar resina cargada con alumina junto con peróxido en la superficie del molde. Luego, vestir el molde con recortes de fibra 450 y aplicar más resina con peróxido, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo de aluminio de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas.', '4. Aplicar laminado
en capas', '1. MATT 450
2. Volan
3. MATT 450', null),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 6, '1. Realizar mezcla de resina, talco malla 44, peróxido y arena en el mixer, se revuelve antes de aplicar en el molde, se pega en el borde de la pestaña haciendo un colchon, se pone el primer marco interno del molde, rellena borde con la mezcla para que quede bien comprimido, luego se pone el herraje del riel y se hace un colchon con la mezcla, se ponen tacos de madera y se llenan con la mezcla, se espera que se seuqe y se amarra con fibra 450 resina con alumina y peroxido al 1.5 con brocha, el espacio sobrante se llena con roving p-100 resina y peroxido', '4. Pegar herraje del molde', null, null),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 7, '1. Preparar masilla de talco en un recipiente plástico mezclando resina 2870, talco malla 44, y peróxido al 1.5% en partes agudas, pestañas, desagüe y bowl con brocha de 3 pulgadas.
2. Aplicar con brocha de 3 pulgadas mezcla de resina y peróxido al 1%, luego se coloca una capa de matt 450 en todo el contramolde, y de la misma forma se aplica una capa adicional en pestañas y esquinas.
3. Tomar un listón de Roving y humectarlo completamente con resina catalizada y poner este cordón en las esquinas inferiores de las pestañas, rodeándolo completamente.
4. Poner piezas de herraje en pestañas de acuerdo al sentido de la referencia en planta, que quede proporcional a la medida de la pestaña, y se pone el buje del pin a diferente distancia y dejar secar. Cuando esté completamente seco, tomar tela alumina #36 y rayar completamente la fibra.
5. Aplicar Sanduche solo en la parte interna del cm: 1 capa de matt 450, 1 de volan y 1 de 450.
6.A la pestaña y herraje se le aplica 1 capa de masilla de talco y tres de 450 en toda la pestaña y donde va la perforación de pines se pone refuerzo de roving por todo el alrededor.', '6. Laminación de contramolde', '1. Rallar completamente la primera capa de matt 450', '1. Para que las siguientes capas se apliquen bien'),
  ('5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid, 8, '1. Poner matt 450 en las pestañas del modelo y asentar con resina catalizada, inmediatamente poner sobre esta fibra el herraje del contramolde y dejar secar.
2. Luego, untar masilla en la parte interna del herraje con brocha y sobre esta masilla poner matt 450 rellenando todo el espacio interno, después, poner tiras de roving p-100 con resina catalizada en la parte externa del herraje rellenando completamente el espacio entre el herraje y el modelo.
3. Si el molde lleva flauta, pegar el tope frente a la flauta con el fin de que la proteja de golpes y le de resistencia.', '7. Pegar herraje contramolde', '1. Sin espacios', '1. Para que el herraje quede bien pegado.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '5e53aef6-0c31-d8e7-e4b4-bbcc5b72caf3'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('e6ae9299-1547-e9b0-532f-f913871346ab', 'HDT-MOL-338144', 'Fabricación de moldes', 'Laminación moldes, modelos o contramoldes', 2, '2024-10-17', 'Juliana Muñoz', null, 'Rodillo de cerdas, rodillo de aluminio, ventury, cuchillo, brocha 3IN', 'Manta matt 225, Matt 450, Volan de fibra de vidrio, Roving P-100, Resina 2870, Peróxido 925H, Masilla roja, talco malla 44, tela alumina #36 (lija), Alumina, aerosil', 'botas de seguridad, gafas, protector auricular, guantes de caucho amarillos, mascarilla media cara, bata plástica, guante de nitrilo', null, '1. En las referencias Oslos, aplicar refuerzo de volan luego de la primera capa 450 en las 4 esquinas del molde.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 1, '1. Corta los materiales (matt 450, manta 225, velo de fibra de vidrio y roving P-100) según las medidas del molde que vas a laminar.', '1. Recortar fibras', '1. Cantidades de acuerdo a la referencia del molde', '1. Para que encajen correctamente en el molde, asegurando una laminación uniforme y sin desperdicio.'),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 2, '1. Tomar listón de roving P-100, mézclarlo con resina 2870 y peróxido al 1.5% hasta humectar completamente el cordón, luego, colócalo usando guantes de nitrilo en las pestañas internas del molde y el desagüe, y deja gelar. Luego, prepara una mezcla de gelcoat rojo, aerosil y peróxido al 1.5%, y aplícala con guantes de nitrilo en las pestañas exteriores, interiores y desagüe del molde.', '2. Aplicar cordón y masillar', '1. Aplicación uniforme', '1. Para asegurar buena adherencia de las masillas y el cordón en el molde.'),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 3, '1. Aplicar la primera capa de manta 225: tomar una brocha de 3 pulgadas y aplicar resina junto con peróxido en la superficie del molde. Luego, vestir el molde con recortes de fibra 225 y aplicar más resina con peróxido con brocha 3 pulgadas, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo métalico de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar.
2. Cuando la capa de manta 225 esté completamente seca, validar si tiene burbujas. Si las tiene, reventar las burbujas con un cuchillo y luego masillar las áreas afectadas con mezcla de gelcoat rojo, aerosil y peróxido. Una vez que la masilla esté seca, lijar la fibra con tela de alumina #36 hasta que quede uniforme. Si no tiene burbujas, lijar directamente la fibra con tela alumina #36 hasta que quede uniforme. Por último, adaptarle el vacío al molde por medio d', '2. Aplicar
manta matt 225', '1. Fibra 225
2. Molde con vacío
2. Matt 450
3. Sanduche', '1. Para garantizar copia correcta del modelo
2. Para no desmoldar el molde
3. Para generar mayor resistencia mecánica
4. Para formar correctamente el molde'),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 4, '1. Aplicar capa de MATT 450: tomar una brocha de 3 pulgadas y aplicar resina junto con peróxido en la superficie del molde. Luego, vestir el molde con recortes de fibra 450 y aplicar más resina con peróxido, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo de aluminio de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar.', '3. Aplicar primera capa
MATT 450', null, null),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 5, '1. Aplicar capa de MATT 450: tomar una brocha de 3 pulgadas y aplicar resina junto con peróxido en la superficie del molde. Luego, vestir el molde con recortes de fibra 450 y aplicar más resina con peróxido, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo de aluminio de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar. Cuando la capa de 450 esté seca, Aplicar capa de Volan FV: tomar una brocha de 3 pulgadas y aplicar resina junto con peróxido en la superficie del molde. Luego, vestir el molde con recortes de volan fibra de vidrio en todo el molde, aplicar más resina con peróxido, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo de aluminio de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas, por último, dejar secar. Por último, aplicar ultima cappa de MATT 450: tomar una brocha de 3 pulgadas y aplicar resina cargada con alumina junto con peróxido en la superficie del molde. Luego, vestir el molde con recortes de fibra 450 y aplicar más resina con peróxido, asentando con la brocha. Seguidamente, drenar la resina que queda en la brocha y pasarla por todo el molde para retirar el exceso de resina de la fibra. Posteriormente, pasar un rodillo de aluminio de adentro hacia afuera hasta que la fibra quede completamente adherida al molde y sin burbujas.
Aplicar refuerzo de volan en las pestañas internas del molde, el refuerzo se aplica en el siguiente orden: MATT 225, MATT 450, REFUERZO DE VOLAN EN PESTAÑA Y ESQUINAS​, CAPA MATT 450,CAPA VOLAN​,CAPA MATT 450.', '4. Aplicar laminado
en capas', '1. MATT 450
2. Volan
3. MATT 450', null),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 6, '1. Realizar mezcla de resina, talco malla 44, peróxido y arena en el mixer, se revuelve antes de aplicar en el molde, se pega en el borde de la pestaña haciendo un colchon, se pone el primer marco interno del molde, rellena borde con la mezcla para que quede bien comprimido, luego se pone el herraje del riel y se hace un colchon con la mezcla, se ponen tacos de madera y se llenan con la mezcla, se espera que se seuqe y se amarra con fibra 450 resina con alumina y peroxido al 1.5 con brocha, el espacio sobrante se llena con roving p-100 resina y peroxido', '4. Pegar herraje del molde', null, null),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 7, '1. Se aplica masilla de talco (resina, alumina, peróxido), en partes agudas, pestañas, desagüe y bowl con brocha 3IN.
2. Se aplica con brocha 3IN mezcla de resina y peróxido, luego se coloca una capa de matt 450 en todo el contramolde, y de la misma forma se aplica una capa adicional en pestañas y esquinas.
3. Tomar un listón de Roving y humectarlo completamente con resina catalizada y poner este cordón en las esquinas inferiores de las pestañas, rodeándolo completamente.
4. Poner piezas de herraje en pestañas de acuerdo al sentido de la referencia en planta, que quede proporcional a la medida de la pestaña, y se pone el buje del pin a diferente distancia y dejar secar. Cuando esté completamente seco, tomar tela alumina #36 y rayar completamente la fibra.
5. Aplicar Sanduche solo en la parte interna del cm: 1 capa de matt 450, 1 de volan y 1 de 450.
6.A la pestaña y herraje se le aplica 1 capa de masilla de talco y tres de 450 en toda la pestaña y donde va la perforación de pines se pone refuerzo de roving por todo el alrededor.', '6. Laminación de contramolde', '1. Rallar completamente la primera capa de matt 450', '1. Para que las siguientes capas se apliquen bien'),
  ('e6ae9299-1547-e9b0-532f-f913871346ab'::uuid, 8, '1. Poner matt 450 en las pestañas del modelo y asentar con resina catalizada, inmediatamente poner sobre esta fibra el herraje del contramolde y dejar secar.
2. Luego, untar masilla en la parte interna del herraje con brocha y sobre esta masilla poner matt 450 rellenando todo el espacio interno, después, poner tiras de roving p-100 con resina catalizada en la parte externa del herraje rellenando completamente el espacio entre el herraje y el modelo.
3. Si el molde lleva flauta, pegar el tope frente a la flauta con el fin de que la proteja de golpes y le de resistencia.', '7. Pegar herraje contramolde', '1. Sin espacios', '1. Para que el herraje quede bien pegado.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'e6ae9299-1547-e9b0-532f-f913871346ab'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('6b602146-350c-3b87-fa8e-771ac2604293', 'HDT-MOL-338144', 'Fabricación de moldes', 'Laminación moldes, modelos o contramoldes', 3, '2025-12-22', 'Jakeline Chaverra', null, 'Rodillo de cerdas, rodillo de aluminio, ventury, cuchillo, brocha 3IN', 'Manta matt 225, Matt 450, Volan de fibra de vidrio, Roving P-100, Resina 2870, Peróxido Revox HD, Masilla roja (gelcoat+ aerosil), talco malla 44, tela alumina #36 (lija), Alumina, aerosil', 'botas de seguridad, gafas, protector auricular, guantes de caucho amarillos, mascarilla media cara, bata plástica, guante de nitrilo', '1. No instalar vacío al molde durante el proceso de laminación de las primeras capas, porque se desmolda la fibra.
2. No reventar las burbujas durante el proceso de laminación, porque se deforma o daña el molde.
3. No reportar correctament los consumos de materia prima de los moldes, porque se generan desajustes y sobre consumos de materia prima.', '1. En las referencias Oslos, aplicar refuerzo de volan luego de la primera capa 450 en las 4 esquinas del molde y en toda la pestaña del molde.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 1, '1. Cortar fibra de vidrio MATT 225, MATT 450, Volan, ROVING P100, reenvasar arena, alúmina, peróxido revox en envases plasticos y resina en baldes según las cantidades definidas por molde. Se corta mangera de aire para desmolde según medida estandar, se alista acople rápido, abrazadera.', '1. Preparar materiales para laminación', '1. Cantidades de acuerdo a la referencia del molde', '1. Para que encajen correctamente en el molde, asegurando una laminación uniforme y sin desperdicio'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 2, '1.1. Tomar listones de roving P100 humedecer completamente en resina 2870 catalizada 1,5 % – 2 % peróxido Revox, aplicar con guantes de nitrilo en desagüe y pestañas internas del molde siguiendo geometría del molde. Luego, preparar una mezcla de gelcoat rojo, aerosil y peróxido al 1.5%, y aplícala con guantes de nitrilo en las pestañas exteriores, interiores y desagüe del molde.Dejar secar mínimo 30 minutos.', '2. Aplicar cordón de fibra y masillar', '1. Aplicación uniforme', '1. Asegurar buena adherencia de las masillas y el cordón en el molde'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 3, '1. Tomar brocha 3 pulgadas aplicar resina catalizada (1,5-2%) sobre superficie del molde, colocar recortes de MATT 225 y aplicar más resina sobre la fibra. Asentar fibra uniformemente con brocha.
2.Drenar resina excedente de la brocha pasar por toda la superficie para retirar exceso de resina en la fibra.
3. Pasar rodillo metálico de adentro hacia afuera hasta lograr fibra adherida sin burbujas. Dejar secar capa aplicada.
4.validar la presencia de burbujas. En caso de existir, reventarlas con un cuchillo y masillar con masilla (gelcoat + aerosil + peróxido). Cuando esté seca, lijar la fibra con tela alúmina #36 hasta obtener una superficie uniforme.
5. Por último, adaptar el sistema de vacío al molde con Ventury.', '3. Aplicar fibra MATT 225', '1. Sin burbujas
2. Molde con vacío', '1. Garantizar una capa de manta 225 uniforme y bien adherida
2. Asegurar una adhesión completa de la fibra y mejorar la calidad de la laminación, evitando imperfecciones'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 4, '1. Tomar la brocha de 3 pulgadas y aplicar mezcla de resina catalizada con peróxido al 1,5-2% sobre la superficie del molde. Vestir la superficie con recortes de MATT 450 y aplicar más resina, asentando la fibra de manera uniforme con ayuda de la brocha.
2. Drenar la resina acumulada en la brocha y pasarla por toda la superficie del molde, con el fin de retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y libre de burbujas.
3. Dejar secar completamente. Una vez seca, lijar la fibra con tela alúmina #36 hasta obtener una superficie uniforme.', '4. Aplicar primera capa fibra MATT 450', '1. Fibra MATT 450 en todo el molde
2. Sin burbujas', '1. Evitar deformación de molde
2. Asegurar correcto asentamiento de la fibra'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 5, '1. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina, alúmina y peróxido sobre la superficie del molde. Luego, vestir la superficie con recortes de MATT 450 y aplicar más resina, asentando la fibra de manera uniforme con ayuda de la brocha. Drenar la resina acumulada en la brocha y pasarla por toda la superficie del molde, con el fin de retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y libre de burbujas.
2. Vestir la superficie del molde con fibra VOLAN. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina, alúmina y peróxido, humedeciendo completamente el volan. Drenar la resina restante de la brocha y pasarla por toda la superficie del molde para retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y sin burbujas.
3. Tomar recortes de MATT 450 y vestir la superficie del molde. Luego, con ayuda de una brocha de 3 pulgadas, aplicar la mezcla de resina, alúmina y peróxido, humedeciendo completamente la fibra. Drenar la resina acumulada en la brocha y pasarla por toda la superficie del molde para retirar el exceso de resina. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y sin burbujas.
4. Dejar secar molde entre 1 - 1.5 horas.', '4. Aplicar Sandwche (MATT 450, VOLAN, MATT 450)', '1. Fibras de vidrio aplicadas en toda la geometría de molde
2. Aplicación seguida entre capas de fibra', '1. Asegurar la correcta laminación del molde.
2. Evitar que se gelen capas de fibra antes de tiempo.'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 6, '1. En referencias de moldes como lavamanos y lavarropas, se posiciona la campana cubriendo completamente el desagüe. Cortar un pedazo de tubo de cartón de 8-10 cm. Se toman cordones de roving P100, se humedecen en la mezcla de resina catalizada con peróxido al 1.5%- 2% y se aplican como amarre alrededor del tubo de cartón. Una vez seco, se aplica fibra, forrando completamente la campana, y se deja gelar.
2. En referencias de LVM Oslo, se posiciona la campana sobre toda la marcación de la grifería. En este caso, no se aplica cordón de roving; se forra directamente la campana con MATT 450 y se deja gelar.', '5.Montar campana de desmolde', '1. Aplicación correcta y uniforme roving p100', '1. Asegurar sujección campana.'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 7, '1. Para mesones, mesas de trabajo, lavarropas PRO y bañeras que presentan zonas planas amplias, se utiliza un recorte de madera con la misma medida de la parte plana del molde. A este recorte se le realiza una perforación que permita el paso del bowl, en caso de que la referencia lo incluya.Para lavamanos, lavarropas y lavaplatos que no cuentan con zonas planas amplias, se emplean cuatro trozos pequeños de madera de 3 cm, con un espesor de 5 mm, ubicando uno en cada esquina.
Este refuerzo tiene como objetivo evitar la demarcación del herraje en el molde.
2. Con la brocha de 3 pulgadas, aplicar la mezcla de resina catalizada con peróxido sobre la tabla. Luego, vestirla completamente con recortes de MATT 450 y aplicar más resina, asentando la fibra de manera uniforme con ayuda de la brocha. Drenar la resina acumulada en la brocha y pasarla por toda la superficie para retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida y libre de burbujas.
3. Finalmente, dejar gelar. Una vez gelado completamente, lijar con tela alúmina #36.', '6.Aplicar refuerzo de madera en mesones y moldes de bañeras', '1. Fibra de vidrio y resina aplicada en todo el recorte de madera', '1. Evitar desmolde de la madera, asegurar buena adherencia en el molde'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 8, '1. tomar el marco sencillo de perfil en C del herraje y ajustar en los bordes inferiores de la pestaña interna, con el fin de tomar las medidas del área donde se requiere arenar. Posteriormente, se prepara en el mixer una mezcla de resina, talco malla 44, arena y peróxido, mezclando hasta obtener una consistencia homogénea, sin exceso de humedad ni sequedad.
2. Con guantes de nitrilo cubiertos con talco malla 44, aplicar la mezcla en la zona plana alrededor de la pestaña inferior interna, formando un colchón de la misma medida del marco. A continuación, se posiciona el marco sobre el colchón, ejerciendo presión para asegurar su fijación.
3. Formar otro colchón en el borde interno superior de la pestaña y posicionar el herraje sobre este, presionando hasta lograr su correcta sujeción. Posteriormente, se rellena con la mezcla el espacio entre el marco sencillo y el herraje, uniendo ambos elementos, retirando los excesos de masa en la parte interna del herraje y acolchando los tubos cuadrados para mejorar la sujeción. Finalmente, se deja gelar.
4. Aplicar el amarre del riel mediante tres capas de MATT 450 en diferentes posiciones del tubo. Cada capa se realiza humedeciendo recortes de MATT 450 con la mezcla de resina, peróxido y arena, asentando la fibra de forma uniforme con brocha y retirando el exceso de resina antes de aplicar la siguiente capa, sin dejar gelar entre capas. Al finalizar la tercera capa, se deja gelar completamente.', '7. Pegar herraje del molde', '1. Masilla completamente aplicada entre espacios', '1. Asegurar correcta sujección del herraje'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 9, '1. Se aplica masilla de talco (resina, alumina, peróxido), en partes agudas, pestañas, desagüe y bowl con brocha 3IN.
2. Se aplica con brocha 3IN mezcla de resina y peróxido, luego se coloca una capa de matt 450 en todo el contramolde, y de la misma forma se aplica una capa adicional en pestañas y esquinas.
3. Tomar un listón de Roving y humectarlo completamente con resina catalizada y poner este cordón en las esquinas inferiores de las pestañas, rodeándolo completamente.
4. Poner piezas de herraje en pestañas de acuerdo al sentido de la referencia en planta, que quede proporcional a la medida de la pestaña, y se pone el buje del pin a diferente distancia y dejar secar. Cuando esté completamente seco, tomar tela alumina #36 y rayar completamente la fibra.
5. Aplicar Sanduche solo en la parte interna del cm: 1 capa de matt 450, 1 de volan y 1 de 450.
6.A la pestaña y herraje se le aplica 1 capa de masilla de talco y tres de 450 en toda la pestaña y donde va la perforación de pines se pone refuerzo de roving por todo el alrededor.', '8. Laminación del contramolde', '1. Rallar completamente la primera capa de matt 450', '1. Para que las siguientes capas se apliquen bien'),
  ('6b602146-350c-3b87-fa8e-771ac2604293'::uuid, 10, '1. Poner matt 450 en las pestañas del modelo y asentar con resina catalizada, inmediatamente poner sobre esta fibra el herraje del contramolde y dejar secar.
2. Luego, untar masilla en la parte interna del herraje con brocha y sobre esta masilla poner matt 450 rellenando todo el espacio interno, después, poner tiras de roving p-100 con resina catalizada en la parte externa del herraje rellenando completamente el espacio entre el herraje y el modelo.
3. Si el molde lleva flauta, pegar el tope frente a la flauta con el fin de que la proteja de golpes y le de resistencia.', '9. Pegar herraje contramolde', '1. Sin espacios', '1. Para que el herraje quede bien pegado.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '6b602146-350c-3b87-fa8e-771ac2604293'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('71e6a3ef-5106-d683-b0a2-739387ac5247', 'HDT-MOL-338144', 'Fabricación de moldes', 'Laminación moldes, modelos o contramoldes', 4, '2025-12-22', 'Jakeline Chaverra', null, 'Rodillo de cerdas, rodillo de aluminio, ventury, cuchillo, brocha 3IN', 'Manta matt 225, Matt 450, Volan de fibra de vidrio, Roving P-100, Resina 2870, Peróxido Revox HD, Masilla roja (gelcoat+ aerosil), talco malla 44, tela alumina #36 (lija), Alumina, aerosil', 'botas de seguridad, gafas, protector auricular, guantes de caucho amarillos, mascarilla media cara, bata plástica, guante de nitrilo', '1. No instalar vacío al molde durante el proceso de laminación de las primeras capas, porque se desmolda la fibra.
2. No reventar las burbujas durante el proceso de laminación, porque se deforma o daña el molde.
3. No reportar correctament los consumos de materia prima de los moldes, porque se generan desajustes y sobre consumos de materia prima.', '1. En las referencias Oslos, aplicar refuerzo de volan luego de la primera capa 450 en las 4 esquinas del molde y en toda la pestaña del molde.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 1, '1. Cortar fibra de vidrio MATT 225, MATT 450, Volan, ROVING P100, reenvasar arena, alúmina, peróxido revox en envases plasticos y resina en baldes según las cantidades definidas por molde. Se corta mangera de aire para desmolde según medida estandar, se alista acople rápido, abrazadera.', '1. Preparar materiales para laminación', '1. Cantidades de acuerdo a la referencia del molde', '1. Para que encajen correctamente en el molde, asegurando una laminación uniforme y sin desperdicio'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 2, '1.1. Tomar listones de roving P100 humedecer completamente en resina 2870 catalizada 1,5 % – 2 % peróxido Revox, aplicar con guantes de nitrilo en desagüe y pestañas internas del molde siguiendo geometría del molde. Luego, preparar una mezcla de gelcoat rojo, aerosil y peróxido al 1.5%, y aplícala con guantes de nitrilo en las pestañas exteriores, interiores y desagüe del molde.Dejar secar mínimo 30 minutos.', '2. Aplicar cordón de fibra y masillar', '1. Aplicación uniforme', '1. Asegurar buena adherencia de las masillas y el cordón en el molde'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 3, '1. Tomar brocha 3 pulgadas aplicar resina catalizada (1,5-2%) sobre superficie del molde, colocar recortes de MATT 225 y aplicar más resina sobre la fibra. Asentar fibra uniformemente con brocha.
2.Drenar resina excedente de la brocha pasar por toda la superficie para retirar exceso de resina en la fibra.
3. Pasar rodillo metálico de adentro hacia afuera hasta lograr fibra adherida sin burbujas. Dejar secar capa aplicada.
4.validar la presencia de burbujas. En caso de existir, reventarlas con un cuchillo y masillar con masilla (gelcoat + aerosil + peróxido). Cuando esté seca, lijar la fibra con tela alúmina #36 hasta obtener una superficie uniforme.
5. Por último, adaptar el sistema de vacío al molde con Ventury.', '3. Aplicar fibra MATT 225', '1. Sin burbujas
2. Molde con vacío', '1. Garantizar una capa de manta 225 uniforme y bien adherida
2. Asegurar una adhesión completa de la fibra y mejorar la calidad de la laminación, evitando imperfecciones'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 4, '1. Tomar la brocha de 3 pulgadas y aplicar mezcla de resina catalizada con peróxido al 1,5-2% sobre la superficie del molde. Vestir la superficie con recortes de MATT 450 y aplicar más resina, asentando la fibra de manera uniforme con ayuda de la brocha.
2. Drenar la resina acumulada en la brocha y pasarla por toda la superficie del molde, con el fin de retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y libre de burbujas.
3. Dejar secar completamente. Una vez seca, lijar la fibra con tela alúmina #36 hasta obtener una superficie uniforme.', '4. Aplicar primera capa fibra MATT 450', '1. Fibra MATT 450 en todo el molde
2. Sin burbujas', '1. Evitar deformación de molde
2. Asegurar correcto asentamiento de la fibra'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 5, '1. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina, alúmina y peróxido sobre la superficie del molde. Luego, vestir la superficie con recortes de MATT 450 y aplicar más resina, asentando la fibra de manera uniforme con ayuda de la brocha. Drenar la resina acumulada en la brocha y pasarla por toda la superficie del molde, con el fin de retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y libre de burbujas.
2. Vestir la superficie del molde con fibra VOLAN. Tomar una brocha de 3 pulgadas y aplicar la mezcla de resina, alúmina y peróxido, humedeciendo completamente el volan. Drenar la resina restante de la brocha y pasarla por toda la superficie del molde para retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y sin burbujas.
3. Tomar recortes de MATT 450 y vestir la superficie del molde. Luego, con ayuda de una brocha de 3 pulgadas, aplicar la mezcla de resina, alúmina y peróxido, humedeciendo completamente la fibra. Drenar la resina acumulada en la brocha y pasarla por toda la superficie del molde para retirar el exceso de resina. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida al molde y sin burbujas.
4. Dejar secar molde entre 1 - 1.5 horas.', '4. Aplicar Sandwche (MATT 450, VOLAN, MATT 450)', '1. Fibras de vidrio aplicadas en toda la geometría de molde
2. Aplicación seguida entre capas de fibra', '1. Asegurar la correcta laminación del molde.
2. Evitar que se gelen capas de fibra antes de tiempo.'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 6, '1. En referencias de moldes como lavamanos y lavarropas, se posiciona la campana cubriendo completamente el desagüe. Cortar un pedazo de tubo de cartón de 6-8 cm y hacerle una perforacion para asi pegarle. Se toman cordones de roving P100, se humedecen en la mezcla de resina catalizada con peróxido al 1.5%- 2% y se aplican como amarre alrededor del tubo de cartón. Una vez seco, se aplica fibra, forrando completamente la campana, y se deja gelar.
2. En referencias de LVM Oslo, se posiciona la campana sobre toda la marcación de la grifería. En este caso, no se aplica cordón de roving; se forra directamente la campana con MATT 450 y se deja gelar.', '5.Montar campana de desmolde', '1. Aplicación correcta y uniforme roving p100', '1. Asegurar sujección campana.'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 7, '1. Para mesones, mesas de trabajo, lavarropas PRO y bañeras que presentan zonas planas amplias, se utiliza un recorte de madera con la misma medida de la parte plana del molde. A este recorte se le realiza una perforación que permita el paso del bowl, en caso de que la referencia lo incluya.Para lavamanos, lavarropas y lavaplatos que no cuentan con zonas planas amplias, se emplean cuatro trozos pequeños de madera de 3 cm, con un espesor de 5 mm, ubicando uno en cada esquina.
Este refuerzo tiene como objetivo evitar la demarcación del herraje en el molde.
2. Con la brocha de 3 pulgadas, aplicar la mezcla de resina catalizada con peróxido sobre la tabla. Luego, vestirla completamente con recortes de MATT 450 y aplicar más resina, asentando la fibra de manera uniforme con ayuda de la brocha. Drenar la resina acumulada en la brocha y pasarla por toda la superficie para retirar el exceso de resina en la fibra. Pasar un rodillo metálico de adentro hacia afuera, hasta que la fibra quede completamente adherida y libre de burbujas.
3. Finalmente, dejar gelar. Una vez gelado completamente, lijar con tela alúmina #36.', '6.Aplicar refuerzo de madera en mesones y moldes de bañeras', '1. Fibra de vidrio y resina aplicada en todo el recorte de madera', '1. Evitar desmolde de la madera, asegurar buena adherencia en el molde'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 8, '1. tomar el marco sencillo de perfil en C del herraje y ajustar en los bordes inferiores de la pestaña interna, con el fin de tomar las medidas del área donde se requiere arenar. Posteriormente, se prepara en el mixer una mezcla de resina, talco malla 44, arena y peróxido, mezclando hasta obtener una consistencia homogénea, sin exceso de humedad ni sequedad.
2. Con guantes de nitrilo cubiertos con talco malla 44, aplicar la mezcla en la zona plana alrededor de la pestaña inferior interna, formando un colchón de la misma medida del marco. A continuación, se posiciona el marco sobre el colchón, ejerciendo presión para asegurar su fijación.
3. Formar otro colchón en el borde interno superior de la pestaña y posicionar el herraje sobre este, presionando hasta lograr su correcta sujeción. Posteriormente, se rellena con la mezcla el espacio entre el marco sencillo y el herraje, uniendo ambos elementos, retirando los excesos de masa en la parte interna del herraje y acolchando los tubos cuadrados para mejorar la sujeción. Finalmente, se deja gelar.
4. Aplicar el amarre del riel mediante tres capas de MATT 450 en diferentes posiciones del tubo. Cada capa se realiza humedeciendo recortes de MATT 450 con la mezcla de resina, peróxido y arena, asentando la fibra de forma uniforme con brocha y retirando el exceso de resina antes de aplicar la siguiente capa, sin dejar gelar entre capas. Al finalizar la tercera capa, se deja gelar completamente.', '7. Pegar herraje del molde', '1. Masilla completamente aplicada entre espacios', '1. Asegurar correcta sujección del herraje'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 9, '1. Se aplica masilla de talco (resina, alumina, peróxido), en partes agudas, pestañas, desagüe y bowl con brocha 3IN.
2. Se aplica con brocha 3IN mezcla de resina y peróxido, luego se coloca una capa de matt 450 en todo el contramolde, y de la misma forma se aplica una capa adicional en pestañas y esquinas.
3. Tomar un listón de Roving y humectarlo completamente con resina catalizada y poner este cordón en las esquinas inferiores de las pestañas, rodeándolo completamente.
4. Poner piezas de herraje en pestañas de acuerdo al sentido de la referencia en planta, que quede proporcional a la medida de la pestaña, y se pone el buje del pin a diferente distancia y dejar secar. Cuando esté completamente seco, tomar tela alumina #36 y rayar completamente la fibra.
5. Aplicar Sanduche solo en la parte interna del cm: 1 capa de matt 450, 1 de volan y 1 de 450.
6.A la pestaña y herraje se le aplica 1 capa de masilla de talco y tres de 450 en toda la pestaña y donde va la perforación de pines se pone refuerzo de roving por todo el alrededor.', '8. Laminación del contramolde', '1. Rallar completamente la primera capa de matt 450', '1. Para que las siguientes capas se apliquen bien'),
  ('71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid, 10, '1. Poner matt 450 en las pestañas del modelo y asentar con resina catalizada, inmediatamente poner sobre esta fibra el herraje del contramolde y dejar secar.
2. Luego, untar masilla en la parte interna del herraje con brocha y sobre esta masilla poner matt 450 rellenando todo el espacio interno, después, poner tiras de roving p-100 con resina catalizada en la parte externa del herraje rellenando completamente el espacio entre el herraje y el modelo.
3. Si el molde lleva flauta, pegar el tope frente a la flauta con el fin de que la proteja de golpes y le de resistencia.', '9. Pegar herraje contramolde', '1. Sin espacios', '1. Para que el herraje quede bien pegado.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '71e6a3ef-5106-d683-b0a2-739387ac5247'::uuid);

-- 👍HDT Pintura molde.xlsx → HDT-MOL-852100
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('890b2c5f-577f-070b-4f18-214502db4aff', 'HDT-MOL-852100', 'Fabricación de moldes', 'Pintura molde nuevo', 1, null, 'Juliana Muñoz', null, 'Pistola tipo gravedad, manguera de aire con pitorra', 'tarros para gelcoat, envases peróxido, desmoldante 1140, gelcoat rojo, gelcoat blanco', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', '1. Catalizar gelcoat rojo a otro porcentaje para evitar que se generen poros.', null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('890b2c5f-577f-070b-4f18-214502db4aff'::uuid, 1, '1. Seleccionar modelo a pintar y validar que sea el molde correspondiente, limpiar modelo soplando con aire en todas las zonas y finalizar pasando un trapo limpio hasta retirar el polvo completamente.
2. Aplicar una capa de 1140 por todo el modelo sin dejar espacios secos, soplar donde se va a marcar el molde y pintar número de serie del molde a fabricar al revés en ambas pestañas horizontales con gelcoat blanco catalizado mientras transcurren 15min, luego aplicar segunda capa 1140 y esperar 15min.
3. Coger un trapito limpio y limpiar todo el modelo para retirar exceso de cera.', '1. Preparar modelo', '1. Retirar exceso de cera 2. Marcar número de serie', '1. Para que la pintura no quede contaminada
2. Para que el molde quede bien marcado'),
  ('890b2c5f-577f-070b-4f18-214502db4aff'::uuid, 2, '1. Batir pintura por 40min desde que se inicio a preparar el modelo y llenar tarros requeridos con gelcoat rojo (cantidad dependiendo de la referencia a pintar), taparlos con papel stretch.
2. Preparar envases con peróxido 925H (1% T>24°, 1,5%T<24°)para cada tarro de gelcoat rojo o 1.5% si la temperatura está muy baja).
3. Limpiar pistola tipo gravedad sencilla soplandola.
4. Calibrar pistola a una distancia de 30cm y obtener un abanico de +-20cm.', '2. Preparar insumos', '1. Batir pintura
2. Catalizar gelcoat rojo según temperatura', '1. Para que se homogenice
2. Para que el gelcoat gele bien'),
  ('890b2c5f-577f-070b-4f18-214502db4aff'::uuid, 3, '1. Notificar en el área que se va a pintar un molde rojo para que la puerta de entradas y salidas de moldes no se abra.', '3. Garantizar espacio y limpieza', '1. Puerta de entrada y salida de moldes cerrada', '1. Para que la pintura no se contamine.'),
  ('890b2c5f-577f-070b-4f18-214502db4aff'::uuid, 4, '1. Poner pedacito de cinta de enmascarar en el desague del modelo
2. Soplar modelo
3. Mezclar primer tarro de gelcoat con el peróxido (al 1,5% hasta temperatura de 24°, o 1,5% para temperaturas mayores a 24°) y batirlo por 40 segundos, se confirma abánico de la pistola en un cartón de la cabina y se inicia a aplicar pintura: primero pestañas internas del molde horizontalmente, se continua con el piso, luego pestañas externas y finalmente las pestañas superiores del modelo.
Cuando se finalice la primera capa, retirar tarro de la pistola y limpiar pistolla y tarro con limpiador bioclean.
Luego, repetir el mismo procedimiento de acuerdo a las capas de gelcoat que lleve la referencia a pintar.', '4. Pintar capas necesarias', '1. Batir pintura con peróxido', '1. Para garantizar mezcla'),
  ('890b2c5f-577f-070b-4f18-214502db4aff'::uuid, 5, '1. Luego de 35 minutos de pintar el molde, repintar con brocha pestañas y desague del molde y dejar secar por 30min.', '5. Repintar pestañas y desague', '1. Repinte pestañas', '1. Para garantizar espesor')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '890b2c5f-577f-070b-4f18-214502db4aff'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('8b56680a-f0f8-2ab4-cad2-9358ab56c990', 'HDT-MOL-852100', 'Fabricación de moldes', 'Pintura molde nuevo', 2, null, 'Sara Aguilar', null, 'Pistola tipo gravedad, manguera de aire con pitorra', 'tarros para gelcoat, envases peróxido, desmoldante 1140, gelcoat rojo, gelcoat blanco, peróxido', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', '1. Catalizar gelcoat rojo a otro porcentaje para evitar que se generen poros.', null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('8b56680a-f0f8-2ab4-cad2-9358ab56c990'::uuid, 1, '1. Seleccionar modelo a pintar y validar que sea el molde correspondiente, limpiar modelo soplando con aire en todas las zonas y finalizar pasando un trapo limpio hasta retirar el polvo completamente.
2. Aplicar una capa de 1140 cuántas capas? por todo el modelo sin dejar espacios secos, para moldes nuevos soplar donde se va a marcar el molde y pintar número de serie del molde a fabricar al revés en ambas pestañas horizontales con gelcoat blanco catalizado mientras transcurren 15min, luego aplicar segunda capa 1140 y esperar 15min.
3. Coger un trapo de microfibra limpio y limpiar todo el modelo para retirar exceso de cera.
4. Encerar con cera glas topda la pestaña metálica del modelo y zona externa', '1. Preparar modelo', '1. Retirar exceso de cera 2. Marcar número de serie', '1. Para que la pintura no quede contaminada ni parchada
2. Para que el molde quede bien marcado'),
  ('8b56680a-f0f8-2ab4-cad2-9358ab56c990'::uuid, 2, '1. Batir pintura por 40min desde que se inicio a preparar el modelo y llenar tarros requeridos con gelcoat rojo (cantidad dependiendo de la referencia a pintar), taparlos con papel stretch.
2. Preparar envases con peróxido Revox HD 1.5%
3. Limpiar pistola tipo gravedad sencilla soplandola.
4. Calibrar pistola a una distancia de 30cm y obtener un abanico de +-20cm.', '2. Preparar insumos', '1. Batir pintura
2. Catalizar gelcoat rojo según temperatura', '1. Para que se homogenice
2. Para que el gelcoat gele bien'),
  ('8b56680a-f0f8-2ab4-cad2-9358ab56c990'::uuid, 3, '1. Notificar en el área que se va a pintar un molde rojo para que la puerta de entradas y salidas de moldes no se abra.', '3. Garantizar espacio y limpieza', '1. Puerta de entrada y salida de moldes cerrada', '1. Para que la pintura no se contamine.'),
  ('8b56680a-f0f8-2ab4-cad2-9358ab56c990'::uuid, 4, '1. Poner pedacito de cinta de enmascarar en el desague del modelo
2. Soplar modelo
3. Mezclar primer tarro de gelcoat con el peróxido batirlo por 30-40 segundos, se confirma abánico de la pistola en un cartón de la cabina y se inicia a aplicar pintura: primero pestañas internas del molde horizontalmente, se continua con el piso, luego pestañas externas y finalmente las pestañas superiores del modelo.
Cuando se finalice la primera capa, retirar tarro de la pistola y limpiar pistolla y tarro con limpiador bioclean y luego secarla.
Luego, repetir el mismo procedimiento de acuerdo a las capas de gelcoat que lleve la referencia a pintar.
Se inicia a pintar por el bowl desde el centro hacia fuera y luego se pintan partes planas y pestañas
Cómo se pintan balñeras?', '4. Pintar capas necesarias', '1. Gelcoat y peróxido bien mezclados
2. 1.5% de revox HD para gelcoat poliester modificado', '1. Para garantizar mezcla'),
  ('8b56680a-f0f8-2ab4-cad2-9358ab56c990'::uuid, 5, '1. Luego de 35 minutos de pintar el molde, repintar con brocha pestañas y desague del molde y dejar secar por 30min.', '5. Repintar pestañas y desague', '1. Repinte pestañas', '1. Para garantizar espesor')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '8b56680a-f0f8-2ab4-cad2-9358ab56c990'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('2c998d3e-5cde-8bf0-0fba-6084d2aae450', 'HDT-MOL-852100', 'Fabricación de moldes', 'Pintura molde nuevo', 3, null, 'Sara Aguilar', null, 'Pistola tipo gravedad, manguera de aire con pitorra', 'tarros para gelcoat, envases peróxido, desmoldante 1140, gelcoat rojo, gelcoat blanco, peróxido', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', '1. Catalizar gelcoat rojo a otro porcentaje para evitar que se generen poros.', null, true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('2c998d3e-5cde-8bf0-0fba-6084d2aae450'::uuid, 1, '1. Seleccionar modelo a pintar y validar que sea el molde correspondiente, limpiar modelo soplando con aire en todas las zonas y finalizar pasando un trapo limpio hasta retirar el polvo completamente.
2. Aplicar una capa de 1140 por todo el modelo sin dejar espacios secos, para moldes nuevos soplar donde se va a marcar el molde y pintar número de serie del molde a fabricar al revés en ambas pestañas horizontales con gelcoat blanco catalizado mientras transcurren 15min, luego aplicar segunda capa 1140 y esperar 15min.
3. Coger un trapo de microfibra limpio y limpiar todo el modelo para retirar exceso de cera.
4. Encerar con cera glas toda la pestaña metálica del modelo y zona externa', '1. Preparar modelo', '1. Retirar exceso de cera 2. Marcar número de serie', '1. Para que la pintura no quede contaminada ni parchada
2. Para que el molde quede bien marcado'),
  ('2c998d3e-5cde-8bf0-0fba-6084d2aae450'::uuid, 2, '1. Batir pintura por 40min desde que se inicio a preparar el modelo y llenar tarros requeridos con gelcoat rojo (cantidad dependiendo de la referencia a pintar), taparlos con papel stretch.
2. Preparar envases con peróxido Revox HD 1.5%
3. Limpiar pistola tipo gravedad sencilla soplandola.
4. Calibrar pistola a una distancia de 30cm y obtener un abanico de +-20cm.', '2. Preparar insumos', '1. Batir pintura', '1. Para que se homogenice'),
  ('2c998d3e-5cde-8bf0-0fba-6084d2aae450'::uuid, 3, '1. Notificar en el área que se va a pintar un molde rojo para que la puerta de entradas y salidas de moldes no se abra.', '3. Garantizar espacio y limpieza', '1. Puerta de entrada y salida de moldes cerrada', '1. Para que la pintura no se contamine.'),
  ('2c998d3e-5cde-8bf0-0fba-6084d2aae450'::uuid, 4, '1. Poner pedacito de cinta de enmascarar en el desague del modelo
2. Soplar modelo
3. Mezclar primer tarro de gelcoat con el peróxido batirlo por 30-40 segundos, se confirma abánico de la pistola en un cartón de la cabina y se inicia a aplicar pintura: primero pestañas internas del molde horizontalmente, se continua con el piso, luego pestañas externas y finalmente las pestañas superiores del modelo.

Cuando se finalice la primera capa, retirar tarro de la pistola y limpiar pistola y tarro con limpiador bioclean y luego secarla.
Luego, repetir el mismo procedimiento de acuerdo a las capas de gelcoat que lleve la referencia a pintar. (Conusmo gelcoat> 1500 g= 2+ capas, consumo gelcoat<2 capas).

Se inicia a pintar por el bowl desde el centro hacia fuera y luego se pintan partes planas y pestañas
Cómo se pintan balñeras?', '4. Pintar capas necesarias', '1. Gelcoat y peróxido bien mezclados
2. 1.5% de revox HD para gelcoat poliester modificado.
3.Esperar a que el molde se airee 10 minutos entre capas.', '1. Para garantizar mezcla
2. Para garantizar que gele correctamente y sin poros.
3. Evita generación de poros.'),
  ('2c998d3e-5cde-8bf0-0fba-6084d2aae450'::uuid, 5, '1. Luego de 35 minutos de pintar el molde, repintar con brocha pestañas y desague del molde y dejar secar por 30min.', '5. Repintar pestañas y desague', '1. Repinte pestañas', '1. Para garantizar espesor')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '2c998d3e-5cde-8bf0-0fba-6084d2aae450'::uuid);

-- 👍HDT Prep molde fogueo.xlsx → HDT-MOL-440713
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('ac786bb6-ebe9-baba-b758-678dc34cfb47', 'HDT-MOL-440713', 'Fabricación de moldes', 'Preparar molde antes de foguear', 1, '2023-11-15', 'Juliana Muñoz', null, 'Manguera de aire', 'Lija #150, Xilol, trapos, papel kraft, papel stretch', 'botas de seguridad, gafas, protector auricular, guantes, tapabocas', '1. Lijar molde con una lija mayor a 150 (grano más fino) para garantizar que se raye bien.', null, false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('ac786bb6-ebe9-baba-b758-678dc34cfb47'::uuid, 1, '1. Tomar papel kraft y cubrir la parte del molde que no se va a repintar, asegurandolo con cinta de enmascarar, y cubriendo la pestaña del molde con papel stretch (si no se va a repintar).
2. Tomar una lija #150 y lijar toda la parte del molde que se va a repintar, repertirlo hasta que se quite por completo el brillo del molde.', '1. Preparar zona a foguear', '1. Papel stretch en pestañas
2. . Molde completamente mate', '1. Para asegurar correctamente el papel kraft.
2. Para asegurar que el repinte se adhiera bien.'),
  ('ac786bb6-ebe9-baba-b758-678dc34cfb47'::uuid, 2, '1. Soplar con la manguera de aire para retirar por completo los residuos que quedan en los poros generados en el lijado.
2. Limpiar 4 veces la parte lijada del molde con un trapito untado de Xilol hasta que el trapito salga totalmente limpio.', '3. Retirar residuos', '1. Poros limpios
2. Trapo completamente limpio', '1. Para garantizar correcta adherencia del repinte al molde.
2. Para garanrizar correcta limpieza del molde.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'ac786bb6-ebe9-baba-b758-678dc34cfb47'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('1cf3bce6-555b-9332-3902-bd0b7690c290', 'HDT-MOL-440713', 'Fabricación de moldes', 'Preparar molde antes de foguear', 2, '2023-11-15', 'Juliana Muñoz', 'Sara Aguilar', 'Manguera de aire', 'Lija #150, Xilol, trapos, papel kraft, papel stretch', 'botas de seguridad, gafas, protector auricular, guantes, tapabocas', '1. Lijar molde con una lija mayor a 150 (grano más fino) para garantizar que se raye bien.', null, true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('1cf3bce6-555b-9332-3902-bd0b7690c290'::uuid, 1, '1. Tomar papel kraft y cubrir la parte del molde que no se va a repintar, asegurandolo con cinta de enmascarar, y cubriendo la pestaña del molde con papel stretch (si no se va a repintar).
2. Tomar una lija #150 y lijar toda la parte del molde que se va a repintar, repertirlo hasta que se quite por completo el brillo del molde.', '1. Preparar zona a foguear', '1. Papel stretch en pestañas
2. . Molde completamente mate', '1. Para asegurar correctamente el papel kraft.
2. Para asegurar que el repinte se adhiera bien.'),
  ('1cf3bce6-555b-9332-3902-bd0b7690c290'::uuid, 2, '1. Soplar con la manguera de aire para retirar por completo los residuos que quedan en los poros generados en el lijado.
2. Limpiar 4 veces la parte lijada del molde con un trapito untado de Xilol hasta que el trapito salga totalmente limpio.', '3. Retirar residuos', '1. Poros limpios
2. Trapo completamente limpio', '1. Para garantizar correcta adherencia del repinte al molde.
2. Para garanrizar correcta limpieza del molde.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '1cf3bce6-555b-9332-3902-bd0b7690c290'::uuid);

-- 👍HDT asignación-fijación de pin en el molde.xlsx → HDT-MOL-875147
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('78ec7233-8376-4588-75af-023c5fd059ca', 'HDT-MOL-875147', 'Fabricación de moldes', 'Asignación de pin en molde', 1, '2025-12-22', 'Jakeline Chaverra', null, 'Taladro de mano, broca de 1/2 x 6 in, equipo soldadura', 'MIG de soldadura', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', '1. No cubrir el molde con petos, porque se puede contaminar con chispas de la pulidora o de soldadura, ocasionando daños irreversibles en el molde.', '1. Si el pin queda torcido o más corto de lo permitido según la guía se debe informar inmediamente al supervisor o jefe del área.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('78ec7233-8376-4588-75af-023c5fd059ca'::uuid, 1, '1. Asegurarse de que el contramolde esté correctamente ajustado con las prensas del contramolde, con el fin de evitar que se mueva durante el proceso de perforación.
2. Tomar el taladro de mano con ambas manos y posicionarlo firmemente sobre la guía de pin ubicada en el contramolde. Iniciar la perforación ejerciendo presión y fuerza controlada hacia abajo, asegurando que la perforación quede alineada. Perforar hasta que la broca atraviese completamente el molde.', 'Perforar la guía de pin en el contramolde y el molde', '1. Contramolde y molde bien ajustados.
2. Perforación alineada entre el contramolde y el molde.', '1. Evitar perforaciones desfasadas.
2. Correcto ajuste el molde y contramolde'),
  ('78ec7233-8376-4588-75af-023c5fd059ca'::uuid, 2, '1. Voltear el molde completamente, dejándolo boca abajo, de manera que el riel (perfil en “U”) quede orientado hacia arriba.
2. Cortar con la pulidora cuatro (4) varillas redondas de 1/2 in, cada una con una longitud de 15 cm.
3. Fijar una varilla en cada esquina del molde, asegurándola desde el perfil en “U” (riel) hasta el tubo cuadrado que se encuentra a ras del molde, punto donde inicia el relleno de arena y fibra de vidrio.
4. Voltear nuevamente el molde, dejándolo en posición boca arriba para continuar con el proceso.', 'Fijar las varillas en las esquinas del molde', '1. Varillas de 15 cm
2. Fijar las varillas desde el riel hasta el tubo cuadrado', '1. Garantizar un ajuste correcto entre el riel y el tubo cuadrado
2. Reforzar la unión estructural y evitar movimientos o flexiones del molde'),
  ('78ec7233-8376-4588-75af-023c5fd059ca'::uuid, 3, '1. Cortar una varilla de 1/2 in con una longitud de 15 cm e introducirla en el orificio del contramolde, uniéndolo con el molde. Cortar la varilla a ras del contramolde.
2. Retirar el contramolde del molde y verificar, con la guía de pin, la medida y la rectitud del pin. Cubrir el molde con delantales de peto para evitar la contaminación por chispas de soldadura.
3. Fijar la varilla al riel del molde con 3 a 4 puntos de soldadura, asegurándose de que quede completamente firme. Cortar la varilla con pulidora a ras de la guía y redondear con un disco de desbaste para eliminar bordes filosos.
4. Pulir los orificios del contramolde utilizando un mototool con fresa redonda, eliminando rebabas.
5. Repetir todos los pasos anteriores para la segunda asignación de pin en la guía.', 'Instalar y fijar correctamente la varilla guía al molde', '1. Verificar tamaño y la rectitud del pin con la guía.
2. Proteger el molde antes de soldar
3. Repetir el proceso para la segunda guía', '1. Evitar desalineaciones durante el ensamble y uso del molde
2. Prevenir contaminación o daños por chispas de soldadura
3.Mantener simetría y correcta alineación del sistema de guías')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = '78ec7233-8376-4588-75af-023c5fd059ca'::uuid);

-- 👍HDT ensamble de molde y cm1.xlsx → HDT-MOL-879860
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('c726ef98-c4ab-6311-bbd4-e384438a17f8', 'HDT-MOL-879860', 'Fabricación de moldes', 'Ensamble de molde y contramolde', 1, '2025-04-11', 'Jakeline Chaverra', null, 'Cuchillo zapatero, plantilla flanche, brocha', 'Tarros para gelcoat, envases peróxido, paletas de mezcla, masilla (resina+talco), cinta y MATT 450', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', '1. No mover el contramolde una vez fijado con prensas, ya que se pueden alterar los espesores y la pieza saldrá defectuosa.
2. No instalar el flanche sin verificar nivelación y centrado, porque la pieza puede salir con el desagüe desalineado.', '1. Si el flanche queda desalineado, desmontar y repetir instalación con nivel.
2. Si el contramolde presenta movimientos o juegos después de la calibración de espesores, se debe notificar de inmediato al supervisor o a la coordinadora del área.', false, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('c726ef98-c4ab-6311-bbd4-e384438a17f8'::uuid, 1, '1. Se deben alistar tablitas de madera según la referencia de cada molde, se deben verificar los espesores con pie de rey, estos deben coincidir con la tabla de parametros.
2. Luego se deben pegar las tablitas de madera según el tipo de molde, con cinta de enmascarar. Deben quedar bien adheridas, sin espacios.', 'Instalar tablas de madera', '1.Milimetros según parameros.
2. Tablas completas y bien pegadas al molde.', '1. Evitar espesores incorrectos y desfasados.
2. Evitar que se muevan las tablas y que el contramolde quede con juegos.'),
  ('c726ef98-c4ab-6311-bbd4-e384438a17f8'::uuid, 2, '1. Colocar el contramolde sobre el molde con ayuda de otra persona alzandolo de arriba hacia abajo, asegurándose de que las tablas permanezcan firmes y en su posición.
2. Prensar el contramolde manualmente girando la prensa hasta el tope y utilizando la cantidad de prensas establecida para la ref del molde.', 'Prensar contramolde', '1. No mover tablas ni despegarlas.
2. Prensas completas', '1. Evitar acople desfasado. Asegurar que el contramolde copie exactamente el molde.'),
  ('c726ef98-c4ab-6311-bbd4-e384438a17f8'::uuid, 3, '1. Mover el contramolde desde las pestañas, aplicando presión en diferentes zonas para verificar su ajuste. Se debe verificar que el contramolde quede bien ajustado; en caso contrario se le debe notificar al supervisor o lider.', 'Verificar acople', '1. Contramolde fijo, sin juegos o desniveles.', '1.Evitar espesores por fuera del estándar y variaciones entre moldes'),
  ('c726ef98-c4ab-6311-bbd4-e384438a17f8'::uuid, 4, '1. Colocar manualmente plantilla guia encima del desague o marca de mamonete, asegurandose de que quede centrada.
2. Tomar el flanche que se tiene como plantilla se debe aplicar cera Glass en todo el flanche. Luego aplicar masilla con cuchillo zapatero en forma circular sobre el flanche, con una altura aproximada de 1,5 cm. Colocar el flanche con la masilla encima del contramolde, verificando que la perforacion del flanche quede centrada con la plantilla. Se debe presionar para que la masilla se adhiera correctamente al contramolde. Luego, con un cuchillo, asentar la masilla en los bordes en forma circular para que quede uniforme.
3. Se debe verificar con un cuchillo si la masilla ya gélo o si está dura, posteiormente retirar el flanche y la tabla. Con un cuchillo, eliminar rebabas y sobrantes de masilla, procurando que quede lo más redonda y uniforme posible.', 'Realizar plantilla de masilla para flanche', '1. Espesores de plantilla según paramétros.', '1. Evitar que la plantilla quede desnivelada o que interfiera con el flanche.'),
  ('c726ef98-c4ab-6311-bbd4-e384438a17f8'::uuid, 5, '1. Tomar el flanche con patas soldadas, y realizarle un pequeño doblez hacia adrento a las patas e instalarlo sobre la masilla seca, asegurándose de que quede bien centrado con respeto al desague del molde o marca de mamonete.

2. Verificar con un nivel en la zona plana del flanche que esté correctamente nivelado con respeto a la maislla aplicada.

3. Fijar el flanche con pequeños puntos de masilla en las cuatro patas. Luego, aplicar resina catalizada al 2% con brocha sobre las patas y cubrirlas colocando pedazos de mat 450, abrazando el contramolde. Se deben aplicar en total 4 pedazos de mat 450, bien impregnados de resina previamente catalizada al 2%. Dejar secar.

4. Finalmente, retirar las rebabas de fibra y resina con un cuchillo.', 'Instalación de flanche', '1. Flanche centrado y nivelado respecto al molde.', '1. Garantizar perforaciones centradas en la pieza final.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'c726ef98-c4ab-6311-bbd4-e384438a17f8'::uuid);
insert into public.hdts (id, codigo, proceso, labor, version, fecha_elaboracion, elaboro, modifico, herramientas, insumos, epp, prohibido_y_porque, tratamiento_anomalias, is_current, planta)
values ('ead6dc61-bbd4-d3b2-a511-209f57bc4b82', 'HDT-MOL-879860', 'Fabricación de moldes', 'Ensamble de molde y contramolde', 2, '2025-12-19', 'Jakeline Chaverra', null, 'Cuchillo zapatero, plantilla flanche, brocha', 'Tarros para gelcoat, envases peróxido, paletas de mezcla, masilla (resina+talco), cinta y MATT 450', 'botas de seguridad, gafas, protector auricular, guantes de nitrilo, mascarilla de gases, delantal', '1. No mover el contramolde una vez fijado con prensas, ya que se pueden alterar los espesores y la pieza saldrá defectuosa.
2. No instalar el flanche sin verificar nivelación y centrado, porque la pieza puede salir con el desagüe desalineado.', '1. Si el flanche queda desalineado, desmontar y repetir instalación con nivel.
2. Si el contramolde presenta movimientos o juegos después de la calibración de espesores, se debe notificar de inmediato al supervisor o a la coordinadora del área.', true, 'Moldes')
on conflict (id) do nothing;
insert into public.hdt_steps (hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
select v.* from (values
  ('ead6dc61-bbd4-d3b2-a511-209f57bc4b82'::uuid, 1, '1. Se deben alistar tablitas de madera según la referencia de cada molde, se deben verificar los espesores con pie de rey, estos deben coincidir con la tabla de parametros entregada por ingeniería.
2. Luego se deben pegar las tablitas de madera según el tipo de molde, con cinta de enmascarar. Deben quedar bien adheridas, sin espacios. Se debe ubicar una tabla por cada pared del bowl, en el fondo y pared de las pestañas. Estas tablas sirven para simular el espesor de una pieza.', 'Instalar tablas de madera', '1.Milimetros según parameros.
2. Tablas completas y bien pegadas al molde.', '1. Evitar espesores incorrectos y desfasados.
2. Evitar que se muevan las tablas y que el contramolde quede con juegos.'),
  ('ead6dc61-bbd4-d3b2-a511-209f57bc4b82'::uuid, 2, '1. Colocar el contramolde sobre el molde con ayuda de otra persona alzandolo de arriba hacia abajo, asegurándose de que las tablas permanezcan firmes y en su posición.
2. Prensar el contramolde manualmente girando la prensa hasta el tope y utilizando la cantidad de prensas establecida para la referencia del molde. Para moldes inferiores de 63x48 mínimo 6 prensas, para moldes inferiores de 80x60 mínimo 8 prensas, para mesones y mesas de trabajo mínimo 10 prensas.', 'Prensar contramolde', '1. No mover tablas ni despegarlas.
2. Prensas completas', '1. Evitar acople desfasado. Asegurar que el contramolde copie exactamente el molde.'),
  ('ead6dc61-bbd4-d3b2-a511-209f57bc4b82'::uuid, 3, '1. Mover el contramolde desde las pestañas, aplicando presión en diferentes zonas para verificar su ajuste. Se debe verificar que el contramolde quede bien ajustado; en caso contrario se le debe notificar al supervisor o lider.', 'Verificar acople', '1. Contramolde fijo, sin juegos o desniveles.', '1.Evitar espesores por fuera del estándar y variaciones entre moldes'),
  ('ead6dc61-bbd4-d3b2-a511-209f57bc4b82'::uuid, 4, '1. Colocar manualmente plantilla guia según el tipo de molde (Lavamanos, lavarropas, lavaplatos, lavatraperos y mesones) encima del desague o marca de mamonete, asegurandose de que quede centrada.
2. Tomar el flanche que se tiene como plantilla se debe aplicar cera Glass en todo el flanche. Luego aplicar masilla (talco+ resina moldes+ péroxido) con cuchillo zapatero en forma circular sobre el flanche, con una altura aproximada de 1,5 cm. Colocar el flanche con la masilla encima del contramolde, verificando que la perforacion del flanche quede centrada con la plantilla. Se debe presionar para que la masilla se adhiera correctamente al contramolde. Luego, con un cuchillo, asentar la masilla en los bordes en forma circular para que quede uniforme.
3. Se debe verificar con un cuchillo si la masilla ya gélo o si está dura, posteiormente retirar el flanche y la tabla. Con un cuchillo, eliminar rebabas y sobrantes de masilla, procurando que quede lo más redonda y uniforme posible.', 'Realizar plantilla de masilla para flanche', '1. Espesores de plantilla según paramétros.', '1. Evitar que la plantilla quede desnivelada o que interfiera con el flanche.'),
  ('ead6dc61-bbd4-d3b2-a511-209f57bc4b82'::uuid, 5, '1. Tomar el flanche con patas soldadas, y realizarle un pequeño doblez hacia adrento a las patas e instalarlo sobre la masilla seca, asegurándose de que quede bien centrado con respeto al desague del molde o marca de mamonete.
2. Verificar con un nivel en la zona plana del flanche que esté correctamente nivelado con respeto a la maislla aplicada.
3. Fijar el flanche con pequeños puntos de masilla en las cuatro patas. Luego, aplicar resina catalizada al 2% con brocha sobre las patas y cubrirlas colocando pedazos de fibra de vidrio matt 450, abrazando el contramolde. Se deben aplicar en total 4 pedazos de fibra de vidrio matt 450, bien impregnados de resina previamente catalizada al 2%. Dejar secar.
4. Finalmente, retirar las rebabas de fibra y resina con un cuchillo.', 'Instalación de flanche', '1. Flanche centrado y nivelado respecto al molde.', '1. Garantizar perforaciones centradas en la pieza final.')
) as v(hdt_id, step_no, acciones_importantes, paso_importante, punto_clave, razon_punto_clave)
where not exists (select 1 from public.hdt_steps s where s.hdt_id = 'ead6dc61-bbd4-d3b2-a511-209f57bc4b82'::uuid);

commit;

-- Para revisar lo cargado
select codigo, version, is_current, labor, fecha_elaboracion, elaboro,
       (select count(*) from public.hdt_steps s where s.hdt_id = h.id) as pasos
from public.hdts h
where planta = 'Moldes' and proceso = 'Fabricación de moldes'
order by codigo, version;
