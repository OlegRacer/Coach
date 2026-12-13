-- Втома, яку учень ставить сам (плитка «Втома» у віджеті): тепер зберігається на сервері, а не лише на телефоні.
-- Supabase -> SQL Editor -> Run. Можна запускати повторно. Потрібен is_admin() (supabase-payments.sql).
create table if not exists public.fatigue_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  value int not null check (value between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.fatigue_log enable row level security;
revoke all on public.fatigue_log from anon;
drop policy if exists fatigue_own on public.fatigue_log;
create policy fatigue_own on public.fatigue_log for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists fatigue_admin on public.fatigue_log;
create policy fatigue_admin on public.fatigue_log for select to authenticated using (public.is_admin());
notify pgrst, 'reload schema';
