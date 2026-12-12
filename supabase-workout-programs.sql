-- Програми з кількох тренувань: склад програми (section_programs) і прогрес учня (program_runs).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-workouts.sql. Доступ до програми такий самий, як до її розділу.

create table if not exists public.section_programs (
  section_id text primary key references public.content_sections (id) on delete cascade,
  program jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.section_programs enable row level security;
drop policy if exists "sp read" on public.section_programs;
create policy "sp read" on public.section_programs for select to authenticated using (public.workout_open(section_id));
drop policy if exists "sp admin" on public.section_programs;
create policy "sp admin" on public.section_programs for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.section_programs from anon;

-- Прогрес учня: коли почав і які тренування пройдено (за порядковим номером у програмі).
create table if not exists public.program_runs (
  student_id uuid not null references auth.users (id) on delete cascade,
  section_id text not null references public.content_sections (id) on delete cascade,
  started_on date,
  done jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (student_id, section_id)
);
alter table public.program_runs enable row level security;
drop policy if exists "pr own" on public.program_runs;
create policy "pr own" on public.program_runs for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
drop policy if exists "pr admin read" on public.program_runs;
create policy "pr admin read" on public.program_runs for select to authenticated using (public.is_admin());
revoke all on public.program_runs from anon;

notify pgrst, 'reload schema';
