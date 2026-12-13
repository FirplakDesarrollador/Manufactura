-- =====================================================================
-- Proyecto: TALENTO HUMANO (TH y TI)
-- Corrección: la columna "DiasTotales" la calcula la base sola (es generada),
-- así que la función ya no la envía. Solo reemplaza la función; no toca datos.
-- =====================================================================

-- 2. Función para crear un ausentismo desde Manufactura
create or replace function public.manufactura_registrar_ausentismo(
    p_clave          text,
    p_cedula         bigint,
    p_motivo         text,
    p_inicio         date,
    p_final          date,
    p_observaciones  text    default null,
    p_codigo         text    default null,   -- código de incapacidad (opcional)
    p_adjunto        text    default null,   -- URL de la constancia (opcional)
    p_creado_por     text    default null,   -- correo del supervisor
    p_descontar      boolean default false
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_emp       record;
    v_existente bigint;
    v_id        bigint;
    v_tiene_def boolean;
begin
    if p_clave is null or p_clave <> (select clave from integracion_manufactura where id = 1) then
        raise exception 'Clave de integración no válida';
    end if;
    if p_inicio is null or p_final is null or p_final < p_inicio then
        raise exception 'Fechas no válidas';
    end if;
    if p_motivo is null or not exists (select 1 from ausentismos where "Motivo Ausentismo" = p_motivo limit 1) then
        raise exception 'Motivo de ausentismo no reconocido: %', p_motivo;
    end if;

    select id, "nombreCompleto", cargo, planta, jefe, empresa
      into v_emp
      from empleados where id = p_cedula;
    if not found then
        raise exception 'No existe el empleado con cédula %', p_cedula;
    end if;

    -- Sin doble registro: si ya hay un ausentismo de esa persona que cruza esas fechas, se devuelve ese
    select "Id" into v_existente
      from ausentismos
     where "Título" = p_cedula
       and "FechaInicio"::date <= p_final
       and "FechaFinal"::date  >= p_inicio
     order by "Id" desc
     limit 1;
    if v_existente is not null then
        return json_build_object('ok', true, 'existente', true, 'id', v_existente);
    end if;

    -- Si la columna Id no tiene consecutivo automático, se toma el siguiente número
    select column_default is not null or is_identity = 'YES' into v_tiene_def
      from information_schema.columns
     where table_schema = 'public' and table_name = 'ausentismos' and column_name = 'Id';

    if v_tiene_def then
        insert into ausentismos ("Título", "Nombre Completo", "Cargo", "Planta", "Jefe", "Contrato",
                                 "Motivo Ausentismo", "FechaInicio", "FechaFinal",
                                 "Observaciones", "Codigo Incapacidad", "Datos adjuntos",
                                 "Descontar nomina", "Creado", "Creado por")
        values (p_cedula, v_emp."nombreCompleto", v_emp.cargo, v_emp.planta, v_emp.jefe, v_emp.empresa,
                p_motivo, p_inicio, p_final,
                trim(concat_ws(' · ', nullif(trim(p_observaciones), ''), 'Registrado desde Informe de Turno (Manufactura)')),
                nullif(trim(p_codigo), ''), nullif(trim(p_adjunto), ''),
                coalesce(p_descontar, false), now(), p_creado_por)
        returning "Id" into v_id;
    else
        lock table ausentismos in share row exclusive mode;
        select coalesce(max("Id"), 0) + 1 into v_id from ausentismos;
        insert into ausentismos ("Id", "Título", "Nombre Completo", "Cargo", "Planta", "Jefe", "Contrato",
                                 "Motivo Ausentismo", "FechaInicio", "FechaFinal",
                                 "Observaciones", "Codigo Incapacidad", "Datos adjuntos",
                                 "Descontar nomina", "Creado", "Creado por")
        values (v_id, p_cedula, v_emp."nombreCompleto", v_emp.cargo, v_emp.planta, v_emp.jefe, v_emp.empresa,
                p_motivo, p_inicio, p_final,
                trim(concat_ws(' · ', nullif(trim(p_observaciones), ''), 'Registrado desde Informe de Turno (Manufactura)')),
                nullif(trim(p_codigo), ''), nullif(trim(p_adjunto), ''),
                coalesce(p_descontar, false), now(), p_creado_por);
    end if;

    return json_build_object('ok', true, 'existente', false, 'id', v_id);
end;
$$;

revoke all on function public.manufactura_registrar_ausentismo(text, bigint, text, date, date, text, text, text, text, boolean) from public;
grant execute on function public.manufactura_registrar_ausentismo(text, bigint, text, date, date, text, text, text, text, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
