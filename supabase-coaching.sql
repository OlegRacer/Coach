-- Ведення учня: тренер бачить воду, БЖВ, вагу (і згодом тренування) учня, поки діє пакет із веденням.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-packages.sql та supabase-diary.sql. Замінює grant_plan_access(), grant_plan(), close_package().
-- УВАГА: якщо потім знову запустите supabase-packages.sql, запустіть цей файл ще раз.

alter table public.access_plans add column if not exists coaching boolean not null default false;

create table if not exists public.coaching_access (
  student_id uuid primary key references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  granted_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.coaching_access enable row level security;
drop policy if exists coaching_admin on public.coaching_access;
create policy coaching_admin on public.coaching_access for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists coaching_own on public.coaching_access;
create policy coaching_own on public.coaching_access for select to authenticated using (student_id = auth.uid());
revoke all on public.coaching_access from anon;

create or replace function public.coaching_active(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.coaching_access where student_id = p_student and expires_at > now());
$$;
revoke all on function public.coaching_active(uuid) from public, anon;
grant execute on function public.coaching_active(uuid) to authenticated;

-- Тренер бачить щоденник учня лише поки діє ведення
do $$
begin
  if exists (select 1 from pg_proc where proname = 'is_admin') then
    drop policy if exists daily_log_admin on public.daily_log;
    drop policy if exists weight_log_admin on public.weight_log;
    create policy daily_log_admin on public.daily_log for select using (public.is_admin() and public.coaching_active(user_id));
    create policy weight_log_admin on public.weight_log for select using (public.is_admin() and public.coaching_active(user_id));
  end if;
end $$;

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
                             'days', a.days, 'price', a.price, 'currency', a.currency, 'coaching', a.coaching);
  exp := public.grant_plan_access(p_student, snap);
  insert into public.student_packages (student_id, plan_id, plan, source, expires_at, granted_by)
  values (p_student, p_plan, snap, 'manual', exp, auth.uid());
end $$;

create or replace function public.close_package(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p public.student_packages;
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
  update public.student_packages set closed_at = now() where id = p_id;
end $$;

revoke all on function public.grant_plan(uuid, uuid), public.close_package(uuid) from public, anon;
grant execute on function public.grant_plan(uuid, uuid), public.close_package(uuid) to authenticated;

notify pgrst, 'reload schema';
