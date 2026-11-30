-- =====================================================================
-- CiberHero · Nadie puede hacerse admin desde la API
-- Ejecutar completo en el SQL Editor de Supabase. Es una sola transacción:
-- si algo falla, no cambia nada. No modifica filas existentes.
-- =====================================================================
-- No reemplaza la función que crea el perfil al registrarse: añade un candado
-- en la propia tabla, así que sirve aunque esa función copie user_metadata.rol.
--
-- Decide por session_user (quién abrió la conexión), que no cambia dentro de
-- funciones SECURITY DEFINER:
--   postgres / supabase_admin → SQL Editor y Table Editor: pueden asignar rol
--   supabase_auth_admin       → registro de usuarios:      siempre 'estudiante'
--   authenticator             → API (incluida service_role): siempre 'estudiante'

begin;

create or replace function public.proteger_rol_perfil()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.rol := 'estudiante';
  elsif new.rol is distinct from old.rol then
    raise exception 'El rol solo se puede cambiar desde el SQL Editor'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.proteger_rol_perfil() from public, anon, authenticated;

-- Busca la tabla real `perfiles` (en public hay vistas) y le pone el trigger.
-- El prefijo zz_ hace que se ejecute después de otros triggers BEFORE.
do $$
declare
  tablas regclass[];
begin
  select array_agg(c.oid::regclass)
  into tablas
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid and a.attname = 'rol' and not a.attisdropped
  where c.relname = 'perfiles'
    and c.relkind in ('r', 'p')
    and n.nspname in ('public', 'identidad', 'investigacion', 'juego');

  if coalesce(array_length(tablas, 1), 0) <> 1 then
    raise exception 'Se esperaba una sola tabla perfiles con columna rol; encontradas: %', tablas;
  end if;

  execute format('drop trigger if exists zz_proteger_rol on %s', tablas[1]);
  execute format(
    'create trigger zz_proteger_rol before insert or update on %s
       for each row execute function public.proteger_rol_perfil()', tablas[1]);
end;
$$;

commit;
