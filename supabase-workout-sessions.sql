-- Таймінги тренувань для тренера (режим ведення): відпочинок, «+15 с», переходи між вправами.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-workouts.sql і supabase-workout-programs.sql.
-- Учень може записати сесію лише поки діє ведення (перевіряє сервер). Бачить і видаляє їх лише тренер.

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists workout_sessions_student_idx on public.workout_sessions (student_id, started_at desc);
alter table public.workout_sessions enable row level security;

drop policy if exists "wsn insert" on public.workout_sessions;
create policy "wsn insert" on public.workout_sessions for insert to authenticated
  with check (
    student_id = auth.uid()
    and length(data::text) < 200000
    and exists (select 1 from public.coaching_access c where c.student_id = auth.uid() and c.expires_at > now())
  );
drop policy if exists "wsn admin read" on public.workout_sessions;
create policy "wsn admin read" on public.workout_sessions for select to authenticated using (public.is_admin());
revoke all on public.workout_sessions from anon;

-- Кнопка «Очистити дані тренувань»: видаляє всі сесії учня. Лише тренер. Прогрес у програмах не чіпає.
create or replace function public.clear_workout_data(p_student uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'forbidden'; end if;
  delete from public.workout_sessions where student_id = p_student;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.clear_workout_data(uuid) to authenticated;

notify pgrst, 'reload schema';
