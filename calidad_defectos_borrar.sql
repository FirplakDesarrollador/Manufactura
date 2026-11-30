-- Borrar defectos de Inspección (criterios del registro en línea) de Calidad MS, FV y RMOLD, 30/11/2026: solo garantes
-- (función public.es_garante_saldos(), la misma de Saldos y Destrucciones: ms_lista_saldos_destrucciones_garantes.sql).
-- La app pide doble confirmación antes de borrar. Los reportes ya hechos guardan el nombre del defecto como texto.
-- Si un defecto está ligado a otra tabla (llave foránea), la base no lo deja borrar y la app muestra el aviso.

-- La función de garantes (por si no se ha ejecutado ms_lista_saldos_destrucciones_garantes.sql)
create or replace function public.es_garante_saldos() returns boolean
language sql stable as $$
    select lower(coalesce(auth.jwt() ->> 'email', '')) in (
        'hector.chinchilla@firplak.com',
        'supervisorcalidad3@firplak.com',
        'coordinacioncalidad@firplak.com',
        'estiven.londono@firplak.com')
$$;

create or replace function public.calidad_defectos_solo_garantes_borran() returns trigger
language plpgsql as $$
begin
    if not public.es_garante_saldos() then
        raise exception 'Solo los garantes pueden borrar defectos (row-level security)';
    end if;
    return old;
end $$;

do $$
declare t text;
begin
    foreach t in array array['ms_defectos', 'fv_defectos', 'rmold_defectos'] loop
        if to_regclass('public.' || t) is null then continue; end if;
        execute format('grant delete on public.%I to authenticated', t);
        if (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
            execute format('drop policy if exists %I on public.%I', t || '_borrar_garantes', t);
            execute format('create policy %I on public.%I for delete to authenticated using (public.es_garante_saldos())', t || '_borrar_garantes', t);
        end if;
        execute format('drop trigger if exists %I on public.%I', 'trg_' || t || '_solo_garantes_borran', t);
        execute format('create trigger %I before delete on public.%I for each row execute function public.calidad_defectos_solo_garantes_borran()', 'trg_' || t || '_solo_garantes_borran', t);
    end loop;
end $$;
