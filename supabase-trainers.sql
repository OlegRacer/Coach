-- Вибір тренера: тренер розкладу прив'язується до акаунта адміна, учень сам вибирає свого тренера.
-- Запусти один раз у Supabase -> SQL Editor -> New query -> Run (можна повторно). Потрібні supabase-schedule.sql і supabase-student-notes.sql.
-- Після цього онови Edge Function push (supabase/functions/push/index.ts) і задеплой її.
alter table public.trainers add column if not exists user_id uuid references public.profiles (id) on delete set null;
alter table public.trainers add column if not exists about text not null default '' check (char_length(about) <= 200);
create unique index if not exists trainers_user_idx on public.trainers (user_id) where user_id is not null;

-- Учень бачить свої прив'язки
drop policy if exists student_trainers_own_read on public.student_trainers;
create policy student_trainers_own_read on public.student_trainers for select to authenticated using (student_id = auth.uid());

-- Учень вибирає тренера (одного): старі прив'язки замінюються. null — прибрати вибір. Можна лише тренера з акаунтом.
create or replace function public.choose_trainer(p_trainer uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  if p_trainer is not null and not exists (select 1 from public.trainers where id = p_trainer and user_id is not null) then
    raise exception 'no_trainer';
  end if;
  delete from public.student_trainers where student_id = auth.uid();
  if p_trainer is not null then
    insert into public.student_trainers (student_id, trainer_id) values (auth.uid(), p_trainer);
  end if;
end $$;
revoke all on function public.choose_trainer(uuid) from public, anon;
grant execute on function public.choose_trainer(uuid) to authenticated;

notify pgrst, 'reload schema';
