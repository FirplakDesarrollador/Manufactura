-- =====================================================================
-- Proyecto: TALENTO HUMANO (TH y TI) — NO es la base de Manufactura
-- Búsqueda de códigos de incapacidad para el Informe de Turno de Manufactura.
-- Primero los códigos del listado de la app de ausentismos ("Codigoincapacidad"),
-- con su descripción del catálogo CIE-10 (codigoscie10); luego el resto del catálogo.
-- Solo LEE (máximo 30 resultados) y exige la misma clave de integración de los ausentismos.
-- No modifica nada.
-- =====================================================================

create or replace function public.manufactura_buscar_cie10(p_clave text, p_buscar text)
returns table (codigo text, descripcion text, frecuente boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_q text := upper(trim(coalesce(p_buscar, '')));
    v_qc text := replace(upper(trim(coalesce(p_buscar, ''))), '.', '');
begin
    if p_clave is null or p_clave <> (select clave from integracion_manufactura where id = 1) then
        raise exception 'Clave de integración no válida';
    end if;
    if length(v_q) < 2 then
        return;
    end if;
    return query
        with lista as (     -- códigos que usa la app de ausentismos de TH
            select distinct upper(trim(ci.id::text)) as cod,
                            replace(upper(trim(ci.id::text)), '.', '') as cod_limpio
              from "Codigoincapacidad" ci
             where ci.id is not null and trim(ci.id::text) <> ''
        ),
        cat as (            -- catálogo CIE-10
            select upper(trim(c."Codigos"::text)) as cod, c."Descripcion"::text as des
              from codigoscie10 c
        ),
        todo as (
            select l.cod as codigo, coalesce(c.des, '') as descripcion, true as frecuente
              from lista l left join cat c on c.cod = l.cod_limpio
            union all
            select c.cod, c.des, false
              from cat c
             where not exists (select 1 from lista l where l.cod_limpio = c.cod)
        )
        select t.codigo, t.descripcion, t.frecuente
          from todo t
         where replace(t.codigo, '.', '') like v_qc || '%'
            or upper(t.descripcion) like '%' || v_q || '%'
         order by t.frecuente desc, (replace(t.codigo, '.', '') like v_qc || '%') desc, t.codigo
         limit 30;
end;
$$;

revoke all on function public.manufactura_buscar_cie10(text, text) from public;
grant execute on function public.manufactura_buscar_cie10(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
