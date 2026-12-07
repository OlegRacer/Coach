-- Опитування про крепатуру й втому, яке тренер надсилає пушем (вкладка «Пуш-повідомлення»).
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно. Потрібен supabase-soreness.sql.
-- Після цього задеплой Edge Function push (supabase/functions/push/index.ts).

alter table public.soreness_log add column if not exists fatigue int check (fatigue is null or fatigue between 1 and 10);

create table if not exists public.soreness_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.soreness_requests enable row level security;
revoke all on public.soreness_requests from anon;
-- читає свої запити учень, усі читає адмін; пише лише Edge Function (service role)
drop policy if exists soreness_req_own on public.soreness_requests;
create policy soreness_req_own on public.soreness_requests for select to authenticated using (auth.uid() = user_id);
drop policy if exists soreness_req_admin on public.soreness_requests;
create policy soreness_req_admin on public.soreness_requests for select to authenticated using (public.is_admin());

notify pgrst, 'reload schema';
