-- Control de Piso MS: una OF no puede tener más piezas en etapas que su cantidad (02/12/2026).
-- Caso: OF 2264559 (26 piezas) llegó a 27. La app validaba en pantalla y en el navegador, pero:
--   - si el conteo fallaba por red, dejaba registrar;
--   - una pieza desgelcada/destruida libera su cupo (se puede pintar otra), y después se podía mover esa misma pieza a
--     otra etapa (Digitado / CEDI), con lo que la OF quedaba con una pieza de más.
-- Este bloqueo vive en la base de datos: aplica a todas las pantallas (Pintura, Mover OF, cambios de etapa, etc.).

-- 1. Bloqueo: al crear una pieza, al pasarla a otra OF o al sacarla de Desgelcada / Destrucción
create or replace function public.trazabilidad_ms_validar_cantidad()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_cantidad  numeric;
    v_of        text;
    v_piezas    integer;
    v_cuenta_nueva boolean := coalesce(new.estado::text, '') !~* '(desgelc|destru)';
    v_contaba   boolean;
begin
    if not v_cuenta_nueva then
        return new;   -- una pieza desgelcada o destruida no ocupa cupo
    end if;
    if tg_op = 'UPDATE' then
        v_contaba := coalesce(old.estado::text, '') !~* '(desgelc|destru)';
        -- Misma OF y ya contaba: no cambia nada del cupo
        if new.orden_fabricacion_id is not distinct from old.orden_fabricacion_id and v_contaba then
            return new;
        end if;
    end if;

    -- Un registro a la vez por OF (evita que dos tabletas registren la última pieza al mismo tiempo)
    perform pg_advisory_xact_lock(hashtext('trazabilidad_ms_of'), new.orden_fabricacion_id::integer);

    select cantidad, orden_fabricacion into v_cantidad, v_of
    from public.ordenes_fabricacion where id = new.orden_fabricacion_id;
    if coalesce(v_cantidad, 0) <= 0 then
        return new;
    end if;

    select count(*) into v_piezas
    from public.trazabilidad_ms t
    where t.orden_fabricacion_id = new.orden_fabricacion_id
      and coalesce(t.estado::text, '') !~* '(desgelc|destru)'
      and t.id is distinct from new.id;

    if v_piezas >= v_cantidad then
        raise exception 'Acción bloqueada: la OF % ya tiene sus % piezas registradas en etapas (no se permite una pieza de más).', v_of, v_cantidad
            using errcode = 'P0001';
    end if;
    return new;
end;
$$;

drop trigger if exists trazabilidad_ms_validar_cantidad on public.trazabilidad_ms;
create trigger trazabilidad_ms_validar_cantidad
    before insert or update of estado, orden_fabricacion_id on public.trazabilidad_ms
    for each row execute function public.trazabilidad_ms_validar_cantidad();

-- 2. Borrar la pieza de más de la OF 2264559 (registro 315631, molde 0081-02, en Empaque)
delete from public.trazabilidad_ms
where id = 315631 and orden_fabricacion_id = 75470 and estado = 'Empaque';

-- 3. Verificación: la OF debe quedar con 26 piezas (26 en CEDI)
select estado::text, count(*) from public.trazabilidad_ms where orden_fabricacion_id = 75470 group by estado;

-- 4. Otras OF de MS que hoy tengan más piezas que su cantidad (para revisarlas)
select o.orden_fabricacion, o.cantidad, count(*) as piezas
from public.trazabilidad_ms t join public.ordenes_fabricacion o on o.id = t.orden_fabricacion_id
where coalesce(t.estado::text, '') !~* '(desgelc|destru)' and o.cantidad > 0
group by o.orden_fabricacion, o.cantidad
having count(*) > o.cantidad
order by o.orden_fabricacion desc;
