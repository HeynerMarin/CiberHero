-- =====================================================================
-- CiberHero · Recordatorios automáticos (nudges) + reintentos del outbox
-- Ejecutar en el SQL Editor de Supabase ANTES de desplegar el nuevo bot.py
-- (el bot nuevo lee columnas que esta migración crea).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0) VERIFICACIÓN — ejecutar sola primero y revisar el resultado
-- ---------------------------------------------------------------------
-- El bot y el frontend usan supabase.table('...') / .from('...') SIN
-- .schema(), así que PostgREST resuelve esos nombres en `public`.
-- Confirma dónde viven las tablas reales y si en `public` hay VISTAS.
select table_schema, table_name, table_type
from information_schema.tables
where table_name in ('mensajes_programados', 'sesiones_juego', 'mapeo_contacto',
                     'escenarios', 'intentos_test', 'instrumentos')
order by table_name, table_schema;

-- CHECK / UNIQUE actuales sobre las tablas que vamos a tocar
select conrelid::regclass as tabla, conname, pg_get_constraintdef(oid) as definicion
from pg_constraint
where conrelid in ('juego.mensajes_programados'::regclass, 'juego.sesiones_juego'::regclass)
  and contype in ('c', 'u');

-- Si `estado` o `tipo` son un ENUM (no text + CHECK), en vez de los CHECK de
-- abajo usa:  alter type <nombre_enum> add value if not exists 'enviando';  etc.
-- (fuera de la transacción).


-- ---------------------------------------------------------------------
-- 1) MIGRACIÓN
-- ---------------------------------------------------------------------
begin;

-- 1.1 Outbox: reintentos, trazabilidad y "lease" para evitar envíos dobles
alter table juego.mensajes_programados
  add column if not exists intentos      integer     not null default 0,
  add column if not exists ultimo_error  text,
  add column if not exists reclamado_at  timestamptz,
  add column if not exists enviado_at    timestamptz,
  add column if not exists created_at    timestamptz not null default now();

-- Estados nuevos: 'enviando' (reclamado por un worker), 'fallido', 'cancelado'.
-- Ajusta el nombre del constraint si el paso 0 mostró uno distinto.
alter table juego.mensajes_programados drop constraint if exists mensajes_programados_estado_check;
alter table juego.mensajes_programados add constraint mensajes_programados_estado_check
  check (estado in ('pendiente', 'bloqueado', 'enviando', 'enviado', 'fallido', 'cancelado'));

-- Tipo nuevo: 'recordatorio' (un empujón, nunca un caso nuevo).
alter table juego.mensajes_programados drop constraint if exists mensajes_programados_tipo_check;
alter table juego.mensajes_programados add constraint mensajes_programados_tipo_check
  check (tipo in ('caso', 'recordatorio'));

-- La idempotencia la garantiza la BD, no el código:
--   caso:<participante>:<n>                 → 1 fila por caso
--   recordatorio:<participante>:<YYYY-MM-DD> → máximo 1 recordatorio al día
-- (Si falla por duplicados, límpialos antes: son envíos dobles que ya ocurrieron.)
create unique index if not exists ux_mensajes_programados_clave
  on juego.mensajes_programados (clave_idempotencia);

create index if not exists ix_mensajes_programados_cola
  on juego.mensajes_programados (estado, enviar_despues);

-- 1.2 Sesiones: marca de última actividad para detectar usuarios "atorados".
-- Las filas existentes quedan con now(): los primeros recordatorios saldrán
-- X horas después de aplicar la migración (no hay ráfaga inicial).
alter table juego.sesiones_juego
  add column if not exists ultima_actividad_at timestamptz not null default now();

create index if not exists ix_sesiones_en_curso_actividad
  on juego.sesiones_juego (ultima_actividad_at)
  where estado = 'en_curso';

-- 1.3 SOLO si el paso 0 mostró que public.mensajes_programados / public.sesiones_juego
-- son VISTAS sobre `juego`: recréalas para que expongan las columnas nuevas
-- (una vista con SELECT * congela la lista de columnas al crearse).
-- create or replace view public.mensajes_programados as select * from juego.mensajes_programados;
-- create or replace view public.sesiones_juego       as select * from juego.sesiones_juego;

-- 1.4 Candidatos a recordatorio, en UNA consulta (el bot la llama por RPC).
-- Usa los mismos nombres que ya usan el bot y el frontend (`public`).
create or replace function public.candidatos_recordatorio(
  p_horas_inactividad int default 6,
  p_max_por_caso      int default 3
)
returns table (participante_id uuid, sesion_id uuid, escenario_id uuid, numero_caso int)
language sql
stable
as $$
  select s.participante_id, s.id, s.escenario_id, e.orden::int
  from public.sesiones_juego s
  join public.escenarios e on e.id = s.escenario_id
  where s.estado = 'en_curso'
    -- "atorado": sin actividad en las últimas X horas
    and s.ultima_actividad_at < now() - make_interval(hours => p_horas_inactividad)
    -- tiene Telegram vinculado
    and exists (
      select 1 from public.mapeo_contacto mc
      where mc.participante_id = s.participante_id
        and mc.telegram_chat_id is not null
    )
    -- ya hizo el post-test → nunca más recordatorios
    and not exists (
      select 1
      from public.intentos_test it
      join public.instrumentos i on i.id = it.instrumento_id
      where it.participante_id = s.participante_id
        and i.tipo = 'post'
        and it.completado_at is not null
    )
    -- ya completó el último caso → no aplica
    and not exists (
      select 1
      from public.sesiones_juego s2
      join public.escenarios e2 on e2.id = s2.escenario_id
      where s2.participante_id = s.participante_id
        and s2.estado = 'completada'
        and e2.orden = (select max(orden) from public.escenarios)
    )
    -- tope de recordatorios por caso (después se le deja en paz)
    and (
      select count(*) from public.mensajes_programados m
      where m.participante_id = s.participante_id
        and m.escenario_id   = s.escenario_id
        and m.tipo = 'recordatorio'
    ) < p_max_por_caso
    -- máximo 1 por día calendario de Bogotá (el UNIQUE lo blinda igualmente)
    and not exists (
      select 1 from public.mensajes_programados m
      where m.clave_idempotencia = 'recordatorio:' || s.participante_id::text || ':'
                                   || to_char(now() at time zone 'America/Bogota', 'YYYY-MM-DD')
    );
$$;

-- La función está en `public` → PostgREST la expone como /rpc. Sin esto,
-- cualquiera con la anon key podría listar participantes inactivos.
revoke all on function public.candidatos_recordatorio(int, int) from public, anon, authenticated;
grant execute on function public.candidatos_recordatorio(int, int) to service_role;

commit;


-- ---------------------------------------------------------------------
-- 2) (Opcional) Embudo de abandono: ¿en qué paso se quedan?
-- ---------------------------------------------------------------------
-- select e.orden as caso, p.orden as paso, count(*) as atorados_aqui
-- from public.sesiones_juego s
-- join public.escenarios e on e.id = s.escenario_id
-- join public.pasos_escenario p on p.id = s.paso_actual_id
-- where s.estado = 'en_curso'
-- group by 1, 2 order by 1, 2;
