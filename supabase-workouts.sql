-- Готові тренування: тренування в розділі (section_workouts), власні тренування учня (student_workouts).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-nested.sql. get_content() цей файл НЕ чіпає.
-- Склад тренування бачить лише той, у кого відкритий розділ: це перевіряє сервер (RLS), а не додаток.

create or replace function public.workout_open(p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or (
    auth.uid() is not null
    and not exists (  -- розділ і всі його предки опубліковані
      select 1 from public.section_tree() tr join public.content_sections a on a.id = tr.anc
      where tr.id = p_section and not a.published
    )
    and exists (  -- доступ або «безкоштовно» на розділі чи на предку
      select 1 from public.section_tree() tr join public.content_sections a on a.id = tr.anc
      where tr.id = p_section and (
        a.free or exists (
          select 1 from public.section_access x
          where x.student_id = auth.uid() and x.section = a.id and x.expires_at > now()
        )
      )
    )
  )
$$;
grant execute on function public.workout_open(text) to authenticated;

create table if not exists public.section_workouts (
  section_id text primary key references public.content_sections (id) on delete cascade,
  workout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.section_workouts enable row level security;
drop policy if exists "sw read" on public.section_workouts;
create policy "sw read" on public.section_workouts for select to authenticated using (public.workout_open(section_id));
drop policy if exists "sw admin" on public.section_workouts;
create policy "sw admin" on public.section_workouts for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.section_workouts from anon;

create table if not exists public.student_workouts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  workout jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists student_workouts_student_idx on public.student_workouts (student_id);
alter table public.student_workouts enable row level security;
drop policy if exists "swk own" on public.student_workouts;
create policy "swk own" on public.student_workouts for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
drop policy if exists "swk admin read" on public.student_workouts;
create policy "swk admin read" on public.student_workouts for select to authenticated using (public.is_admin());
revoke all on public.student_workouts from anon;

notify pgrst, 'reload schema';
