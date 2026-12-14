-- Захист ШІ від зловживань: 3 фото «не їжа» протягом 5 хвилин -> розпізнавання вимкнено на 1 годину.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно. Edge Function перевстановлювати не треба.
create table if not exists public.ai_strikes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  n integer not null default 0,
  last_at timestamptz,
  banned_until timestamptz
);
alter table public.ai_strikes add column if not exists recent timestamptz[] not null default '{}';
alter table public.ai_strikes enable row level security;
-- політик немає: лише функція (service role)

create or replace function public.ai_ban_check(p_user uuid)
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('banned', true, 'until', banned_until) from public.ai_strikes where user_id = p_user and banned_until > now()),
    jsonb_build_object('banned', false));
$$;

-- n у відповіді = скільки фото «не їжа» за останні 5 хвилин (1 або 2 = попередження, 3 = бан на 1 годину)
create or replace function public.ai_strike(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r timestamptz[];
  c int;
  u timestamptz;
begin
  insert into public.ai_strikes (user_id) values (p_user) on conflict do nothing;
  select coalesce(array_agg(x), '{}') into r from unnest((select recent from public.ai_strikes where user_id = p_user)) x where x > now() - interval '5 minutes';
  r := r || now();
  c := array_length(r, 1);
  if c >= 3 then
    u := now() + interval '1 hour';
    update public.ai_strikes set recent = '{}', n = c, last_at = now(), banned_until = u where user_id = p_user;
  else
    u := null;
    update public.ai_strikes set recent = r, n = c, last_at = now() where user_id = p_user;
  end if;
  return jsonb_build_object('n', c, 'until', u);
end $$;

revoke all on function public.ai_ban_check(uuid) from public, anon, authenticated;
revoke all on function public.ai_strike(uuid) from public, anon, authenticated;
grant execute on function public.ai_ban_check(uuid) to service_role;
grant execute on function public.ai_strike(uuid) to service_role;
