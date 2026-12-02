-- Muebles / CEFI: registrar las piezas de reposición en Corte, Enchape e Inspección (02/12/2026).
-- La app pasa cada pieza a la etapa siguiente (Corte → Enchape → Inspeccion → Empaque = terminada) actualizando
-- reposiciones_muebles.estado. Antes ninguna pantalla lo hacía y las piezas quedaban pegadas en "Piezas a reponer".

-- 1. Permiso para que los usuarios de la app actualicen el estado de las reposiciones
grant update on public.reposiciones_muebles to authenticated;
do $$
begin
    if (select relrowsecurity from pg_class where oid = 'public.reposiciones_muebles'::regclass) then
        drop policy if exists reposiciones_muebles_actualizar on public.reposiciones_muebles;
        create policy reposiciones_muebles_actualizar on public.reposiciones_muebles
            for update to authenticated using (true) with check (true);
    end if;
end $$;

-- 2. Revisión: reposiciones de la OF 10077410 y cuántas hay pendientes por etapa en Muebles
select id, created_at, componente, estado::text, reparable from public.reposiciones_muebles
where orden_fabricacion = '10077410' order by id;

select estado::text, count(*) from public.reposiciones_muebles group by estado order by 1;
