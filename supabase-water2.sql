-- Вода: журнал напоїв (кожен запис) + дозвіл видаляти старі записи (зберігаємо 1 рік, застосунок сам чистить).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
create table if not exists public.water_entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  ts timestamptz not null default now(),
  drink text not null default 'water',
  raw_ml integer not null,
  ml integer not null
);
create index if not exists water_entries_user_day on public.water_entries (user_id, day);
alter table public.water_entries enable row level security;
drop policy if exists we_own_select on public.water_entries;
drop policy if exists we_own_insert on public.water_entries;
drop policy if exists we_own_delete on public.water_entries;
create policy we_own_select on public.water_entries for select using (auth.uid() = user_id);
create policy we_own_insert on public.water_entries for insert with check (auth.uid() = user_id);
create policy we_own_delete on public.water_entries for delete using (auth.uid() = user_id);
drop policy if exists water_own_delete on public.water_log;
create policy water_own_delete on public.water_log for delete using (auth.uid() = user_id);
