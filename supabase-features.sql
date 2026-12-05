-- Права на функції: ШІ-розпізнавання їжі, ШІ-оцінка за фото, динамічна норма. Видаються разом із пакетом (як ведення тренером).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-coaching.sql. УВАГА: якщо потім знову запустите supabase-packages.sql чи supabase-coaching.sql, запустіть цей файл ще раз.
-- Поточним учням дається 30 днів пробного доступу до всіх трьох функцій, щоб після оновлення нічого не зламалось.

alter table public.access_plans add column if not exists ai_food boolean not null default false;
alter table public.access_plans add column if not exists ai_body boolean not null default false;
alter table public.access_plans add column if not exists dyn boolean not null default false;

create table if not exists public.feature_access (
  student_id uuid not null references public.profiles (id) on delete cascade,
  feature text not null check (feature in ('ai_food', 'ai_body', 'dyn')),
  expires_at timestamptz not null,
  granted_by uuid,
  updated_at timestamptz not null default now(),
  primary key (student_id, feature)
);
alter table public.feature_access enable row level security;
drop policy if exists feature_admin on public.feature_access;
create policy feature_admin on public.feature_access for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists feature_own on public.feature_access;
create policy feature_own on public.feature_access for select to authenticated using (student_id = auth.uid());
revoke all on public.feature_access from anon;

-- чи має користувач функцію (адмін — завжди). Викликають Edge Functions (service role)
create or replace function public.feature_ok(p_user uuid, p_feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p_user and role = 'admin')
      or exists (select 1 from public.feature_access where student_id = p_user and feature = p_feature and expires_at > now());
$$;
revoke all on function public.feature_ok(uuid, text) from public, anon, authenticated;
grant execute on function public.feature_ok(uuid, text) to service_role;

create or replace function public.grant_plan_access(p_student uuid, p_plan jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  d int := (p_plan ->> 'days')::int;
  s text;
begin
  for s in select jsonb_array_elements_text(coalesce(p_plan -> 'sections', '[]'::jsonb)) loop
    if exists (select 1 from public.content_sections c where c.id = s) then
      insert into public.section_access (student_id, section, expires_at, granted_by, updated_at)
      values (
        p_student, s,
        greatest(now(), coalesce((select a.expires_at from public.section_access a where a.student_id = p_student and a.section = s), now())) + make_interval(days => d),
        auth.uid(), now()
      )
      on conflict (student_id, section) do update
        set expires_at = excluded.expires_at, granted_by = excluded.granted_by, updated_at = now();
    end if;
  end loop;
  for s in select jsonb_array_elements_text(coalesce(p_plan -> 'exercises', '[]'::jsonb)) loop
    if exists (select 1 from public.content_exercises e where e.id = s) then
      insert into public.exercise_access (student_id, exercise_id, expires_at, granted_by, updated_at)
      values (
        p_student, s,
        greatest(now(), coalesce((select a.expires_at from public.exercise_access a where a.student_id = p_student and a.exercise_id = s), now())) + make_interval(days => d),
        auth.uid(), now()
      )
      on conflict (student_id, exercise_id) do update
        set expires_at = excluded.expires_at, granted_by = excluded.granted_by, updated_at = now();
    end if;
  end loop;
  if coalesce((p_plan ->> 'coaching')::boolean, false) then
    insert into public.coaching_access (student_id, expires_at, granted_by, updated_at)
    values (p_student, now() + make_interval(days => d), auth.uid(), now())
    on conflict (student_id) do update
      set expires_at = greatest(now(), public.coaching_access.expires_at) + make_interval(days => d), granted_by = auth.uid(), updated_at = now();
  end if;
  for s in select unnest(array['ai_food', 'ai_body', 'dyn']) loop
    if coalesce((p_plan ->> s)::boolean, false) then
      insert into public.feature_access (student_id, feature, expires_at, granted_by, updated_at)
      values (p_student, s, now() + make_interval(days => d), auth.uid(), now())
      on conflict (student_id, feature) do update
        set expires_at = greatest(now(), public.feature_access.expires_at) + make_interval(days => d), granted_by = auth.uid(), updated_at = now();
    end if;
  end loop;
  return now() + make_interval(days => d);
end $$;
revoke all on function public.grant_plan_access(uuid, jsonb) from public, anon, authenticated;

create or replace function public.grant_plan(p_student uuid, p_plan uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.access_plans;
  snap jsonb;
  exp timestamptz;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into a from public.access_plans where id = p_plan;
  if not found then raise exception 'not_found'; end if;
  snap := jsonb_build_object('title', a.title, 'sections', to_jsonb(a.sections), 'exercises', to_jsonb(a.exercises),
                             'days', a.days, 'price', a.price, 'currency', a.currency, 'coaching', a.coaching,
                             'ai_food', a.ai_food, 'ai_body', a.ai_body, 'dyn', a.dyn);
  exp := public.grant_plan_access(p_student, snap);
  insert into public.student_packages (student_id, plan_id, plan, source, expires_at, granted_by)
  values (p_student, p_plan, snap, 'manual', exp, auth.uid());
end $$;

create or replace function public.close_package(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p public.student_packages;
  f text;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into p from public.student_packages where id = p_id;
  if not found then raise exception 'not_found'; end if;
  delete from public.section_access
    where student_id = p.student_id and section in (select jsonb_array_elements_text(coalesce(p.plan -> 'sections', '[]'::jsonb)));
  delete from public.exercise_access
    where student_id = p.student_id and exercise_id in (select jsonb_array_elements_text(coalesce(p.plan -> 'exercises', '[]'::jsonb)));
  if coalesce((p.plan ->> 'coaching')::boolean, false) then
    delete from public.coaching_access where student_id = p.student_id;
  end if;
  for f in select unnest(array['ai_food', 'ai_body', 'dyn']) loop
    if coalesce((p.plan ->> f)::boolean, false) then
      delete from public.feature_access where student_id = p.student_id and feature = f;
    end if;
  end loop;
  update public.student_packages set closed_at = now() where id = p_id;
end $$;

revoke all on function public.grant_plan(uuid, uuid), public.close_package(uuid) from public, anon;
grant execute on function public.grant_plan(uuid, uuid), public.close_package(uuid) to authenticated;

-- Пробні 30 днів усім поточним учням (один раз; повторний запуск нічого не змінює)
insert into public.feature_access (student_id, feature, expires_at)
select p.id, f.feature, now() + interval '30 days'
from public.profiles p cross join (values ('ai_food'), ('ai_body'), ('dyn')) as f(feature)
where coalesce(p.role, '') <> 'admin'
on conflict (student_id, feature) do nothing;

notify pgrst, 'reload schema';
