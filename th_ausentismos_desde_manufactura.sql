-- =====================================================================
-- Proyecto: TALENTO HUMANO (TH y TI) — NO es la base de Manufactura
-- Permite que el Informe de Turno de Manufactura cree ausentismos en la
-- tabla "ausentismos" de TH, sin doble registro.
--
-- Qué hace:
--   1. Crea una tabla privada con una clave secreta para la integración.
--   2. Crea UNA función que solo puede CREAR ausentismos (no lee, no edita,
--      no borra nada) y que exige esa clave.
-- No modifica la tabla ausentismos ni sus datos existentes.
-- =====================================================================

-- 1. Clave secreta de la integración (nadie la puede leer desde la app)
create table if not exists public.integracion_manufactura (
    id int primary key default 1 check (id = 1),
    clave text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    creado timestamptz not null default now()
);
alter table public.integracion_manufactura enable row level security;
revoke all on public.integracion_manufactura from anon, authenticated;
insert into public.integracion_manufactura (id) values (1) on conflict (id) do nothing;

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
                                 "Motivo Ausentismo", "FechaInicio", "FechaFinal", "DiasTotales",
                                 "Observaciones", "Codigo Incapacidad", "Datos adjuntos",
                                 "Descontar nomina", "Creado", "Creado por")
        values (p_cedula, v_emp."nombreCompleto", v_emp.cargo, v_emp.planta, v_emp.jefe, v_emp.empresa,
                p_motivo, p_inicio, p_final, (p_final - p_inicio) + 1,
                trim(concat_ws(' · ', nullif(trim(p_observaciones), ''), 'Registrado desde Informe de Turno (Manufactura)')),
                nullif(trim(p_codigo), ''), nullif(trim(p_adjunto), ''),
                coalesce(p_descontar, false), now(), p_creado_por)
        returning "Id" into v_id;
    else
        lock table ausentismos in share row exclusive mode;
        select coalesce(max("Id"), 0) + 1 into v_id from ausentismos;
        insert into ausentismos ("Id", "Título", "Nombre Completo", "Cargo", "Planta", "Jefe", "Contrato",
                                 "Motivo Ausentismo", "FechaInicio", "FechaFinal", "DiasTotales",
                                 "Observaciones", "Codigo Incapacidad", "Datos adjuntos",
                                 "Descontar nomina", "Creado", "Creado por")
        values (v_id, p_cedula, v_emp."nombreCompleto", v_emp.cargo, v_emp.planta, v_emp.jefe, v_emp.empresa,
                p_motivo, p_inicio, p_final, (p_final - p_inicio) + 1,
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

-- 3. Clave para configurar en Manufactura (cópiela al .env y a Vercel; no la comparta por chat)
select clave from public.integracion_manufactura where id = 1;
