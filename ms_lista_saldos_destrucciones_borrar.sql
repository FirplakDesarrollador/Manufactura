-- Borrar defectos de Saldos y Destrucciones (Calidad MS), 30/11/2026: solo los garantes
-- (mismos que pueden agregar o renombrar: función public.es_garante_saldos() de ms_lista_saldos_destrucciones_garantes.sql).
-- La app pide doble confirmación antes de borrar. Los registros ya hechos guardan el nombre del defecto como texto.

-- Quién es garante (se crea aquí por si no se ejecutó ms_lista_saldos_destrucciones_garantes.sql)
create or replace function public.es_garante_saldos() returns boolean
language sql stable as $$
    select lower(coalesce(auth.jwt() ->> 'email', '')) in (
        'hector.chinchilla@firplak.com',
        'supervisorcalidad3@firplak.com',
        'coordinacioncalidad@firplak.com',
        'estiven.londono@firplak.com')
$$;

grant delete on public.ms_lista_saldos_destrucciones to authenticated;

do $$
begin
    if (select relrowsecurity from pg_class where oid = 'public.ms_lista_saldos_destrucciones'::regclass) then
        drop policy if exists saldos_borrar_garantes on public.ms_lista_saldos_destrucciones;
        create policy saldos_borrar_garantes on public.ms_lista_saldos_destrucciones for delete to authenticated using (public.es_garante_saldos());
    end if;
end $$;

-- Si la tabla no tiene RLS, este disparador impide que alguien que no sea garante borre
create or replace function public.ms_saldos_solo_garantes_borran() returns trigger
language plpgsql as $$
begin
    if not public.es_garante_saldos() then
        raise exception 'Solo los garantes pueden borrar defectos (row-level security)';
    end if;
    return old;
end $$;

drop trigger if exists trg_ms_saldos_solo_garantes_borran on public.ms_lista_saldos_destrucciones;
create trigger trg_ms_saldos_solo_garantes_borran
    before delete on public.ms_lista_saldos_destrucciones
    for each row execute function public.ms_saldos_solo_garantes_borran();
