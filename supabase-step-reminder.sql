-- Нагадування про введення кроків: учень сам вмикає і ставить час (Профіль -> Пуш-сповіщення).
-- Пуш не надсилається, якщо за сьогодні кроки вже внесені. Час рахується за Asia/Taipei, як і решта нагадувань.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Потрібні: supabase-push.sql і supabase-training.sql. Після цього перевстановіть Edge Function push (supabase functions deploy push).
create table if not exists public.step_reminders (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  enabled    boolean not null default true,
  at         time not null default '20:00',
  sent_day   date,
  queued_at  timestamptz,
  sent_at    timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.step_reminders enable row level security;
drop policy if exists step_rem_own on public.step_reminders;
create policy step_rem_own on public.step_reminders
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.step_reminders from anon;

-- Кожні 5 хвилин: хто увімкнув, настав час (вікно 2 години, якщо запуск пропущено), сьогодні ще не надсилали і кроків немає.
create or replace function public.step_reminders_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  rec record;
  tz constant text := 'Asia/Taipei';
  nowl timestamp := (now() at time zone tz);
  today date := nowl::date;
begin
  for rec in
    select r.user_id
    from public.step_reminders r
    where r.enabled
      and nowl >= today + r.at and nowl < today + r.at + interval '2 hours'
      and r.sent_day is distinct from today
      and exists (select 1 from public.push_subscriptions p where p.user_id = r.user_id)
      and not exists (
        select 1 from public.workout_log w, jsonb_array_elements(w.train) e
        where w.user_id = r.user_id and w.day = today and e->>'kind' = 'k' and coalesce((e->>'n')::numeric, 0) > 0
      )
  loop
    update public.step_reminders set sent_day = today, queued_at = now() where user_id = rec.user_id;
    begin
      perform net.http_post(
        url := 'https://qbgeogmupdigvmywgdoi.supabase.co/functions/v1/push',
        body := jsonb_build_object('type', 'steps', 'student_id', rec.user_id),
        headers := jsonb_build_object('Content-Type', 'application/json')
      );
    exception when others then
      null;
    end;
  end loop;
end $$;
revoke all on function public.step_reminders_tick() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'step-reminders';
  perform cron.schedule('step-reminders', '*/5 * * * *', 'select public.step_reminders_tick()');
exception when others then
  raise notice 'pg_cron не налаштовано: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
