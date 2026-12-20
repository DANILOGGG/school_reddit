-- ЕТАП 13: івент «Піксель-арт» (спільне поле 500×500). Запусти в Supabase:
-- SQL Editor -> New query -> встав -> Run. Безпечно запускати повторно, наявні дані не змінює.
--
-- Як це працює:
--   * Зберігаються лише замальовані клітинки (порожнє поле = 0 рядків), тож таблиця лишається малою.
--   * Прямий доступ до таблиць закритий (RLS + без політик): читати й писати можна
--     тільки через дві функції нижче, які самі перевіряють вхід і бан.
--   * Захист від накрутки: не більше 300 пікселів на хвилину від одного користувача
--     (число змінюється в max_per_minute нижче).

-- 1. Поле: одна клітинка = один рядок. Колір — номер у палітрі (0..15).
create table if not exists public.pixel_board (
  x smallint not null check (x between 0 and 499),
  y smallint not null check (y between 0 and 499),
  color smallint not null check (color between 0 and 15),
  user_id uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (x, y)
);
create index if not exists pixel_board_updated_idx on public.pixel_board (updated_at);

alter table public.pixel_board enable row level security;
revoke all on public.pixel_board from anon, authenticated;

-- 2. Облік ліміту пікселів на хвилину
create table if not exists public.pixel_limits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_start timestamptz not null default now(),
  used integer not null default 0
);

alter table public.pixel_limits enable row level security;
revoke all on public.pixel_limits from anon, authenticated;

-- 3. Поставити пікселі (пачкою до 50). Повертає, скільки пікселів прийнято.
--    Якщо одну клітинку передано двічі, лишається останній колір.
create or replace function public.place_pixels(
  p_xs integer[],
  p_ys integer[],
  p_colors integer[]
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  max_per_minute constant integer := 300;
  n integer;
  allowed integer;
begin
  if uid is null or p_xs is null or p_ys is null or p_colors is null then
    return 0;
  end if;
  if public.is_banned(uid) then
    return 0;
  end if;

  n := least(coalesce(array_length(p_xs, 1), 0), 50);
  if n = 0
     or coalesce(array_length(p_ys, 1), 0) <> array_length(p_xs, 1)
     or coalesce(array_length(p_colors, 1), 0) <> array_length(p_xs, 1) then
    return 0;
  end if;

  -- Ліміт на хвилину (рядок блокується, щоб паралельні запити не обходили ліміт)
  insert into public.pixel_limits (user_id) values (uid) on conflict (user_id) do nothing;

  select greatest(
           max_per_minute - case when window_start < now() - interval '1 minute' then 0 else used end,
           0
         )
    into allowed
    from public.pixel_limits
   where user_id = uid
   for update;

  if allowed <= 0 then
    return 0;
  end if;
  n := least(n, allowed);

  with src as (
    select t.x, t.y, t.c, t.ord
    from unnest(p_xs[1:n], p_ys[1:n], p_colors[1:n]) with ordinality as t(x, y, c, ord)
    where t.x between 0 and 499
      and t.y between 0 and 499
      and t.c between 0 and 15
  ),
  dedup as (
    select distinct on (x, y) x, y, c
    from src
    order by x, y, ord desc
  )
  insert into public.pixel_board (x, y, color, user_id, updated_at)
  select x::smallint, y::smallint, c::smallint, uid, clock_timestamp()
  from dedup
  on conflict (x, y) do update
    set color = excluded.color,
        user_id = excluded.user_id,
        updated_at = excluded.updated_at;

  update public.pixel_limits
     set window_start = case when window_start < now() - interval '1 minute' then now() else window_start end,
         used = case when window_start < now() - interval '1 minute' then n else used + n end
   where user_id = uid;

  return n;
end;
$$;

revoke all on function public.place_pixels(integer[], integer[], integer[]) from public, anon;
grant execute on function public.place_pixels(integer[], integer[], integer[]) to authenticated;

-- 4. Прочитати поле. Без p_since — усе поле, з p_since — лише клітинки, змінені після цього моменту.
--    Відповідь: {"t": "<найновіший час>", "d": "x,y,колір;x,y,колір;..."}
--    (один json замість тисяч рядків — тож ліміт Supabase у 1000 рядків не заважає).
create or replace function public.pixel_board_since(p_since timestamptz default null)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  res jsonb;
begin
  if auth.uid() is null then
    return jsonb_build_object('t', null, 'd', '');
  end if;

  select jsonb_build_object(
           't', max(updated_at),
           'd', coalesce(string_agg(x::text || ',' || y::text || ',' || color::text, ';'), '')
         )
    into res
    from public.pixel_board
   where p_since is null or updated_at > p_since;

  return res;
end;
$$;

revoke all on function public.pixel_board_since(timestamptz) from public, anon;
grant execute on function public.pixel_board_since(timestamptz) to authenticated;
