-- Вода: скільки випито за день. Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
create table if not exists public.water_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  ml integer not null default 0 check (ml >= 0 and ml <= 10000),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.water_log enable row level security;
drop policy if exists water_own_select on public.water_log;
drop policy if exists water_own_insert on public.water_log;
drop policy if exists water_own_update on public.water_log;
create policy water_own_select on public.water_log for select using (auth.uid() = user_id);
create policy water_own_insert on public.water_log for insert with check (auth.uid() = user_id);
create policy water_own_update on public.water_log for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
