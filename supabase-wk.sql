-- Нова модель «Тренування»: програми (рівень, зони, розділ або вибрані учні), прогрес, власні тренування, таймінги для тренера.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-workouts.sql (з нього береться функція workout_open) і supabase-nested.sql.
-- Старі таблиці (section_workouts, section_programs, student_workouts, workout_shares, workout_sessions) цей файл НЕ чіпає.

-- Допоміжні перевірки (виконує сервер, не додаток)
create or replace function public.wk_assigned(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.wk_program_students s where s.program_id = p_id and s.student_id = auth.uid())
$$;

create table if not exists public.wk_programs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  level text not null default 'mid' check (level in ('light', 'mid', 'hard')),
  zones text[] not null default '{}',
  section_id text references public.content_sections (id) on delete set null,
  kind text not null default 'single' check (kind in ('single', 'plan')),
  n_workouts integer not null default 1,
  n_weeks integer not null default 1,
  est_min integer not null default 0,
  published boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists wk_programs_section_idx on public.wk_programs (section_id);

create table if not exists public.wk_program_students (
  program_id uuid not null references public.wk_programs (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  primary key (program_id, student_id)
);
create index if not exists wk_program_students_student_idx on public.wk_program_students (student_id);

-- Склад програми окремо, щоб його віддавав сервер лише тому, хто має доступ
create table if not exists public.wk_program_bodies (
  program_id uuid primary key references public.wk_programs (id) on delete cascade,
  body jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.wk_body_ok(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or exists (
    select 1 from public.wk_programs p
    where p.id = p_id and p.published and auth.uid() is not null and (
      public.wk_assigned(p.id)
      or (p.section_id is not null and public.workout_open(p.section_id))
    )
  )
$$;
grant execute on function public.wk_assigned(uuid) to authenticated;
grant execute on function public.wk_body_ok(uuid) to authenticated;

alter table public.wk_programs enable row level security;
drop policy if exists "wkp read" on public.wk_programs;
-- Назву, рівень і зони бачать усі учні для програм розділів (щоб показати замок); індивідуальні бачить лише той, кому видано.
create policy "wkp read" on public.wk_programs for select to authenticated using (
  public.is_admin() or (
    published and (
      public.wk_assigned(id)
      or (section_id is not null and exists (select 1 from public.content_sections s where s.id = section_id and s.published))
    )
  )
);
drop policy if exists "wkp admin" on public.wk_programs;
create policy "wkp admin" on public.wk_programs for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.wk_program_bodies enable row level security;
drop policy if exists "wkb read" on public.wk_program_bodies;
create policy "wkb read" on public.wk_program_bodies for select to authenticated using (public.wk_body_ok(program_id));
drop policy if exists "wkb admin" on public.wk_program_bodies;
create policy "wkb admin" on public.wk_program_bodies for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.wk_program_students enable row level security;
drop policy if exists "wks own" on public.wk_program_students;
create policy "wks own" on public.wk_program_students for select to authenticated using (student_id = auth.uid());
drop policy if exists "wks admin" on public.wk_program_students;
create policy "wks admin" on public.wk_program_students for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Прогрес учня в програмі
create table if not exists public.wk_runs (
  student_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.wk_programs (id) on delete cascade,
  started_on date,
  done jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (student_id, program_id)
);
alter table public.wk_runs enable row level security;
drop policy if exists "wkr own" on public.wk_runs;
create policy "wkr own" on public.wk_runs for all to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());
drop policy if exists "wkr admin read" on public.wk_runs;
create policy "wkr admin read" on public.wk_runs for select to authenticated using (public.is_admin());

-- Власні тренування учня
create table if not exists public.wk_mine (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  workout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists wk_mine_student_idx on public.wk_mine (student_id);
alter table public.wk_mine enable row level security;
drop policy if exists "wkm own" on public.wk_mine;
create policy "wkm own" on public.wk_mine for all to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());
drop policy if exists "wkm admin read" on public.wk_mine;
create policy "wkm admin read" on public.wk_mine for select to authenticated using (public.is_admin());

-- Таймінги для тренера: учень пише лише поки діє ведення; бачить і очищує їх тільки тренер
create table if not exists public.wk_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists wk_sessions_student_idx on public.wk_sessions (student_id, started_at desc);
alter table public.wk_sessions enable row level security;
drop policy if exists "wkse insert" on public.wk_sessions;
create policy "wkse insert" on public.wk_sessions for insert to authenticated with check (
  student_id = auth.uid() and length(data::text) < 200000
  and exists (select 1 from public.coaching_access c where c.student_id = auth.uid() and c.expires_at > now())
);
drop policy if exists "wkse admin read" on public.wk_sessions;
create policy "wkse admin read" on public.wk_sessions for select to authenticated using (public.is_admin());

create or replace function public.wk_clear_data(p_student uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'forbidden'; end if;
  delete from public.wk_sessions where student_id = p_student;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.wk_clear_data(uuid) to authenticated;

revoke all on public.wk_programs, public.wk_program_bodies, public.wk_program_students, public.wk_runs, public.wk_mine, public.wk_sessions from anon;
notify pgrst, 'reload schema';
