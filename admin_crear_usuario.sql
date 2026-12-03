-- Configuración → Usuarios → "Nuevo usuario" (02/12/2026)
-- Crea la cuenta de acceso (correo + contraseña, ya confirmada) y su fila en public.usuarios, enlazada por uuid.
-- Solo la puede usar quien tenga el permiso "Configuración General" (permisos.configuracion).
-- Solo INSERTA: no borra ni modifica usuarios existentes. Mismo patrón que admin_change_password.
-- Si el correo ya tiene cuenta de acceso pero no fila en usuarios, solo crea la fila y la enlaza (no cambia la contraseña).

create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_crear_usuario(
    p_nombre text,
    p_correo text,
    p_password text,
    p_rol text default 'operario'
) returns json
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
    v_correo text := lower(trim(p_correo));
    v_nombre text := trim(p_nombre);
    v_uid uuid;
    v_id bigint;
    v_cuenta_nueva boolean := false;
begin
    -- Quien llama debe tener el permiso de Configuración General
    if not exists (
        select 1 from public.usuarios u
        where u.uuid = auth.uid()
          and coalesce(u.permisos->'configuracion', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb)
    ) then
        raise exception 'No tienes permiso para crear usuarios';
    end if;

    if v_nombre is null or v_nombre = '' then raise exception 'Escribe el nombre'; end if;
    if v_correo is null or v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Correo no válido'; end if;
    if exists (select 1 from public.usuarios where lower(correo) = v_correo) then
        raise exception 'Ya existe un usuario con el correo %', v_correo;
    end if;

    select id into v_uid from auth.users where lower(email) = v_correo limit 1;

    if v_uid is null then
        if p_password is null or length(p_password) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres'; end if;
        v_uid := gen_random_uuid();
        v_cuenta_nueva := true;
        insert into auth.users (
            instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
            confirmation_token, email_change, email_change_token_new, recovery_token
        ) values (
            '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_correo,
            extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nombre', v_nombre), now(), now(),
            '', '', '', ''
        );
        insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        values (
            gen_random_uuid(), v_uid, v_uid::text,
            jsonb_build_object('sub', v_uid::text, 'email', v_correo, 'email_verified', true),
            'email', now(), now(), now()
        );
    end if;

    insert into public.usuarios (nombre, correo, rol, uuid, permisos)
    values (v_nombre, v_correo, coalesce(nullif(trim(p_rol), ''), 'operario')::rol_type, v_uid, '{}'::jsonb)
    returning id into v_id;

    return json_build_object('id', v_id, 'uuid', v_uid, 'cuenta_nueva', v_cuenta_nueva);
end;
$$;

revoke all on function public.admin_crear_usuario(text, text, text, text) from public, anon;
grant execute on function public.admin_crear_usuario(text, text, text, text) to authenticated;
