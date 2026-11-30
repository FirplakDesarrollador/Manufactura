-- Favoritos por usuario (28/11/2026): hasta 3 accesos rápidos del menú lateral y de la tarjeta Favoritos del inicio.
-- Formato: [{"path": "/mantenimiento/gestion-mantenimiento?tab=planificador", "etiqueta": "Gestor de Mantenimiento · Planificador"}, ...]
alter table public.usuarios add column if not exists favoritos jsonb not null default '[]'::jsonb;

-- Verificación
select id, nombre, favoritos from public.usuarios order by id limit 5;
