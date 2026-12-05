-- Крепатура: оцінка 1-10 (все тіло і по зонах) і пуш через 2 дні після силового.
-- Запусти один раз у Supabase -> SQL Editor -> New query -> Run (можна повторно). Потрібні supabase-payments.sql (is_admin) і supabase-training.sql.
-- Після цього онови Edge Function push (supabase/functions/push/index.ts) і задеплой її.
create table if not exists public.soreness_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  level int not null check (level between 0 and 10),
  zones jsonb not null default '{}',
  wd date,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists public.soreness_notified (
  user_id uuid not null references auth.users(id) on delete cascade,
  wd date not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (user_id, wd)
);
alter table public.soreness_log enable row level security;
alter table public.soreness_notified enable row level security;
revoke all on public.soreness_log, public.soreness_notified from anon;

drop policy if exists soreness_own on public.soreness_log;
create policy soreness_own on public.soreness_log for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists soreness_admin on public.soreness_log;
create policy soreness_admin on public.soreness_log for select to authenticated using (public.is_admin());

-- Пуш: учням, у кого 2 дні тому було силове (є підходи без розминки), і ще нема оцінки крепатури. Щодня, 10:00-20:00 за Тайбеєм.
create or replace function public.soreness_reminders() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  rec record;
  tz constant text := 'Asia/Taipei';
  hr int := extract(hour from (now() at time zone tz));
  today date := (now() at time zone tz)::date;
begin
  if hr < 10 or hr > 20 then return; end if;
  for rec in
    select w.user_id, w.day as wd
    from public.workout_log w
    where w.day = today - 2
      and exists (select 1 from jsonb_array_elements(w.train) e where e->>'kind' = 's')
      and not exists (select 1 from public.soreness_log s where s.user_id = w.user_id and s.day >= w.day + 1)
      and not exists (select 1 from public.soreness_notified n where n.user_id = w.user_id and n.wd = w.day)
  loop
    insert into public.soreness_notified (user_id, wd) values (rec.user_id, rec.wd) on conflict do nothing;
    begin
      perform net.http_post(
        url := 'https://qbgeogmupdigvmywgdoi.supabase.co/functions/v1/push',
        body := jsonb_build_object('type', 'soreness', 'student_id', rec.user_id, 'wd', rec.wd),
        headers := jsonb_build_object('Content-Type', 'application/json')
      );
    exception when others then
      null;
    end;
  end loop;
end $$;
revoke all on function public.soreness_reminders() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'soreness-reminders';
  perform cron.schedule('soreness-reminders', '*/30 * * * *', 'select public.soreness_reminders()');
exception when others then
  raise notice 'pg_cron не налаштовано: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
