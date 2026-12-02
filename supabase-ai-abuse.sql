-- Захист ШІ від зловживань: «не їжа» -> 1-й раз попередження, 2-й бан 1 година, 3-й 1 день, 4-й і далі 7 днів.
-- Порушення «згорають», якщо 30 днів без нових. Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
create table if not exists public.ai_strikes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  n integer not null default 0,
  last_at timestamptz,
  banned_until timestamptz
);
alter table public.ai_strikes enable row level security;
-- політик немає: лише функція (service role)

create or replace function public.ai_ban_check(p_user uuid)
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('banned', true, 'until', banned_until) from public.ai_strikes where user_id = p_user and banned_until > now()),
    jsonb_build_object('banned', false));
$$;

create or replace function public.ai_strike(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s int;
  u timestamptz;
begin
  insert into public.ai_strikes (user_id) values (p_user) on conflict do nothing;
  update public.ai_strikes set n = 0 where user_id = p_user and (last_at is null or last_at < now() - interval '30 days');
  update public.ai_strikes set n = n + 1, last_at = now() where user_id = p_user returning n into s;
  u := case when s <= 1 then null when s = 2 then now() + interval '1 hour' when s = 3 then now() + interval '1 day' else now() + interval '7 days' end;
  update public.ai_strikes set banned_until = u where user_id = p_user;
  return jsonb_build_object('n', s, 'until', u);
end $$;

revoke all on function public.ai_ban_check(uuid) from public, anon, authenticated;
revoke all on function public.ai_strike(uuid) from public, anon, authenticated;
grant execute on function public.ai_ban_check(uuid) to service_role;
grant execute on function public.ai_strike(uuid) to service_role;
