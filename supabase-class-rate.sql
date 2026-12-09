-- Пуш після кінця класу з розкладу: «Як пройшов клас? Оціни втому 0-10» (0 = не ходив, калорії не додаються).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Потрібні: supabase-schedule.sql, supabase-class-met.sql, supabase-substitutions.sql (і заміни, і винятки розкладу).
-- Після цього онови Edge Function push (supabase/functions/push/index.ts) і задеплой її.
create table if not exists public.class_rate_requests (
  user_id     uuid not null references auth.users (id) on delete cascade,
  slot_id     uuid not null,
  day         date not null,
  name        text not null default '',
  min         int  not null default 60,
  met         numeric(3,1) not null default 4,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  answered_at timestamptz,
  rate        int check (rate between 0 and 10),
  primary key (user_id, slot_id, day)
);
alter table public.class_rate_requests enable row level security;
revoke all on public.class_rate_requests from anon;
drop policy if exists class_rate_own on public.class_rate_requests;
create policy class_rate_own on public.class_rate_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists class_rate_upd on public.class_rate_requests;
create policy class_rate_upd on public.class_rate_requests for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Кожні 10 хв: заняття розкладу, що закінчились 10-45 хв тому, для учнів, які в ньому записані (з урахуванням скасувань, переносів і паузи).
create or replace function public.class_rate_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  rec record;
  tz constant text := 'Asia/Taipei';
  nowl timestamp := now() at time zone tz;
  today date := (now() at time zone tz)::date;
begin
  if extract(hour from nowl) < 6 then return; end if;
  for rec in
    select o.slot_id, o.student_id, o.title, o.dur, o.met
    from (
      select s.id as slot_id, ss.student_id, coalesce(c.name, s.title) as title, s.duration_min as dur,
             coalesce(s.met, c.met, case c.intensity when 'h' then 6 when 'm' then 3 else 4 end)::numeric as met,
             s.start_time as st
      from public.schedule_slots s
      join public.slot_students ss on ss.slot_id = s.id
      left join public.studio_classes c on c.id = s.class_id
      where ((s.weekday is not null and s.weekday = extract(isodow from today)::int) or s.on_date = today)
        and not (s.pause_from is not null and s.pause_to is not null and today between s.pause_from and s.pause_to)
        and not exists (select 1 from public.slot_exceptions x where x.slot_id = s.id and x.orig_date = today)
      union all
      select s.id, ss.student_id, coalesce(c.name, s.title), s.duration_min,
             coalesce(s.met, c.met, case c.intensity when 'h' then 6 when 'm' then 3 else 4 end)::numeric,
             coalesce(x.new_time, s.start_time)
      from public.schedule_slots s
      join public.slot_students ss on ss.slot_id = s.id
      join public.slot_exceptions x on x.slot_id = s.id and x.kind = 'move' and x.new_date = today
      left join public.studio_classes c on c.id = s.class_id
    ) o
    where (today + o.st + make_interval(mins => o.dur)) between nowl - interval '45 minutes' and nowl - interval '10 minutes'
  loop
    insert into public.class_rate_requests (user_id, slot_id, day, name, min, met)
    values (rec.student_id, rec.slot_id, today, left(rec.title, 120), rec.dur, rec.met)
    on conflict do nothing;
    if found then
      begin
        perform net.http_post(
          url := 'https://qbgeogmupdigvmywgdoi.supabase.co/functions/v1/push',
          body := jsonb_build_object('type', 'class_rate', 'student_id', rec.student_id, 'slot_id', rec.slot_id, 'day', today),
          headers := jsonb_build_object('Content-Type', 'application/json')
        );
      exception when others then
        null;
      end;
    end if;
  end loop;
end $$;
revoke all on function public.class_rate_tick() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'class-rate';
  perform cron.schedule('class-rate', '*/10 * * * *', 'select public.class_rate_tick()');
exception when others then
  raise notice 'pg_cron не налаштовано: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
