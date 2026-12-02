-- Gestor de Mantenimiento → Repuestos: histórico de movimientos de stock (02/12/2026).
-- Cada cambio de stock en la tabla (con confirmación) guarda quién, cuándo, de cuánto a cuánto y por qué. Es la base
-- para el control de inventario y para saber cuánto se consume realmente cada repuesto y cada cuánto.

create table if not exists public.mantenimiento_repuestos_movimientos (
    id              bigint generated always as identity primary key,
    repuesto_id     bigint not null,              -- clave del repuesto en mantenimiento_repuestos (columna "Modified")
    descripcion     text,
    maquina         text,
    sku             text,
    stock_anterior  numeric not null,
    stock_nuevo     numeric not null,
    cantidad        numeric generated always as (stock_nuevo - stock_anterior) stored,  -- + entra, - sale
    tipo            text not null check (tipo in ('consumo', 'entrada', 'ajuste', 'devolucion')),
    referencia      text,                          -- OT, máquina o nota corta
    usuario_nombre  text,
    usuario_email   text,
    created_at      timestamptz not null default now()
);
create index if not exists mant_rep_mov_repuesto on public.mantenimiento_repuestos_movimientos (repuesto_id, created_at desc);
create index if not exists mant_rep_mov_fecha on public.mantenimiento_repuestos_movimientos (created_at desc);

alter table public.mantenimiento_repuestos_movimientos enable row level security;
grant select, insert on public.mantenimiento_repuestos_movimientos to authenticated;
grant usage on sequence public.mantenimiento_repuestos_movimientos_id_seq to authenticated;
drop policy if exists mant_rep_mov_leer on public.mantenimiento_repuestos_movimientos;
create policy mant_rep_mov_leer on public.mantenimiento_repuestos_movimientos for select to authenticated using (true);
drop policy if exists mant_rep_mov_guardar on public.mantenimiento_repuestos_movimientos;
create policy mant_rep_mov_guardar on public.mantenimiento_repuestos_movimientos for insert to authenticated with check (true);

-- Verificación
select created_at, descripcion, stock_anterior, stock_nuevo, cantidad, tipo, usuario_nombre
from public.mantenimiento_repuestos_movimientos order by created_at desc limit 20;
