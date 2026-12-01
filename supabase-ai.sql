-- ШІ-розпізнавання їжі: ліміти (на людину за день і загальний за хвилину). Ключ Gemini тут НЕ зберігається — лише в Secrets функції.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  n integer not null default 0,
  primary key (user_id, day)
);
create table if not exists public.ai_global (
  minute timestamptz primary key,
  n integer not null default 0
);
alter table public.ai_usage enable row level security;
alter table public.ai_global enable row level security;
-- політик немає: таблиці доступні лише функції (service role)

-- Бере «талон» на запит. Повертає {ok:true} або {ok:false, reason:'day'|'busy', retry_after}
create or replace function public.ai_take(p_user uuid, p_day_limit int, p_rpm int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m timestamptz := date_trunc('minute', now());
  g int;
  u int;
begin
  delete from public.ai_global where minute < now() - interval '1 hour';
  insert into public.ai_usage (user_id, day, n) values (p_user, current_date, 0) on conflict do nothing;
  select n into u from public.ai_usage where user_id = p_user and day = current_date for update;
  if u >= p_day_limit then
    return jsonb_build_object('ok', false, 'reason', 'day');
  end if;
  insert into public.ai_global (minute, n) values (m, 0) on conflict do nothing;
  select n into g from public.ai_global where minute = m for update;
  if g >= p_rpm then
    return jsonb_build_object('ok', false, 'reason', 'busy', 'retry_after', 61 - extract(second from now())::int);
  end if;
  update public.ai_global set n = n + 1 where minute = m;
  update public.ai_usage set n = n + 1 where user_id = p_user and day = current_date;
  return jsonb_build_object('ok', true, 'left', p_day_limit - u - 1);
end $$;

-- Повертає талон, якщо Gemini не відповів
create or replace function public.ai_refund(p_user uuid)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage set n = greatest(0, n - 1) where user_id = p_user and day = current_date;
$$;
revoke all on function public.ai_take(uuid, int, int) from public, anon, authenticated;
revoke all on function public.ai_refund(uuid) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, int, int) to service_role;
grant execute on function public.ai_refund(uuid) to service_role;
