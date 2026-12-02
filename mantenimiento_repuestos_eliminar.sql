-- Gestor de Mantenimiento → Repuestos → ficha → "Eliminar repuesto" (02/12/2026): permiso para borrar repuestos.
-- El botón solo lo ven los usuarios con el permiso "Repuestos (crear y asignar máquinas)" y pide doble confirmación.
-- Al eliminar, el histórico de movimientos se conserva (queda un último movimiento "Repuesto eliminado del inventario").

grant delete on public.mantenimiento_repuestos to authenticated;
do $$
begin
    if (select relrowsecurity from pg_class where oid = 'public.mantenimiento_repuestos'::regclass) then
        drop policy if exists mantenimiento_repuestos_eliminar on public.mantenimiento_repuestos;
        create policy mantenimiento_repuestos_eliminar on public.mantenimiento_repuestos for delete to authenticated using (true);
    end if;
end $$;

-- Repuestos sin descripción (registros vacíos que se puedan haber creado por error), para revisarlos
select "Modified", "Descripcion", "Stock actual", "Maquina" from public.mantenimiento_repuestos
where coalesce(trim("Descripcion"), '') = '' order by "Modified" desc;
