-- Заміна тренера на заняття: разова (одна дата) або на період.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно. Потрібен supabase-schedule.sql.

create table if not exists public.slot_subs (
  id         uuid primary key default gen_random_uuid(),
  slot_id    uuid not null references public.schedule_slots (id) on delete cascade,
  trainer_id uuid not null references public.trainers (id) on delete cascade,
  from_date  date not null,
  to_date    date not null,
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);
alter table public.slot_subs enable row level security;

-- Заміну бачать усі (учні теж), міняє лише адмін
drop policy if exists slot_subs_read on public.slot_subs;
create policy slot_subs_read on public.slot_subs for select to anon, authenticated using (true);
drop policy if exists slot_subs_write on public.slot_subs;
create policy slot_subs_write on public.slot_subs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.slot_subs to anon, authenticated;

notify pgrst, 'reload schema';
