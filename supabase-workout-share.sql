-- Поділитися тренуванням: посилання зі знімком тренування (діє 30 днів).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-workouts.sql.

create table if not exists public.workout_shares (
  token text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  workout jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists workout_shares_owner_idx on public.workout_shares (owner_id, created_at desc);
alter table public.workout_shares enable row level security;
drop policy if exists "ws own read" on public.workout_shares;
create policy "ws own read" on public.workout_shares for select to authenticated using (owner_id = auth.uid());
drop policy if exists "ws own delete" on public.workout_shares;
create policy "ws own delete" on public.workout_shares for delete to authenticated using (owner_id = auth.uid());
revoke all on public.workout_shares from anon;

-- Створити посилання. Прямого insert немає: перевірки розміру й ліміту робить функція.
create or replace function public.create_workout_share(p_title text, p_workout jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  tk text;
begin
  if uid is null then raise exception 'auth'; end if;
  if p_workout is null or jsonb_typeof(p_workout -> 'items') <> 'array' or jsonb_array_length(p_workout -> 'items') not between 1 and 60 then
    raise exception 'bad workout';
  end if;
  if length(p_workout::text) > 60000 then raise exception 'too big'; end if;
  delete from public.workout_shares where owner_id = uid and expires_at < now();
  if (select count(*) from public.workout_shares where owner_id = uid) >= 40 then raise exception 'limit'; end if;
  tk := substr(md5(random()::text || clock_timestamp()::text || uid::text), 1, 12);
  insert into public.workout_shares (token, owner_id, title, workout)
  values (tk, uid, left(coalesce(nullif(trim(p_title), ''), '—'), 120), p_workout);
  return tk;
end $$;
grant execute on function public.create_workout_share(text, jsonb) to authenticated;

-- Відкрити посилання: назва, тренування й ім'я автора. Лише для авторизованих.
create or replace function public.get_workout_share(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.workout_shares; nm text;
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  select * into r from public.workout_shares where token = p_token and expires_at > now();
  if not found then return null; end if;
  select full_name into nm from public.profiles where id = r.owner_id;
  return jsonb_build_object('title', r.title, 'workout', r.workout, 'owner', coalesce(nm, ''));
end $$;
grant execute on function public.get_workout_share(text) to authenticated;

notify pgrst, 'reload schema';
