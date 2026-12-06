-- Чат: окрема розмова з кожним тренером. Розмова = учень + тренер; повідомлення без тренера лишаються в «Загальній».
-- Запусти один раз у Supabase -> SQL Editor -> New query -> Run (можна повторно). Потрібні supabase-chat.sql і supabase-trainers.sql.
-- Після цього онови Edge Function push (supabase/functions/push/index.ts) і задеплой її.
alter table public.chat_messages add column if not exists trainer_id uuid references public.trainers (id) on delete set null;
create index if not exists chat_messages_conv on public.chat_messages (student_id, trainer_id, created_at desc);

-- Учень пише лише в загальну розмову або своєму поточному тренеру; тренер у будь-яку
drop policy if exists chat_insert on public.chat_messages;
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (
    sender_id = auth.uid() and public.chat_can_write(student_id) and not pinned and read_at is null and edited_at is null
    and (
      coalesce(public.is_admin(), false)
      or trainer_id is null
      or exists (select 1 from public.student_trainers st where st.student_id = auth.uid() and st.trainer_id = chat_messages.trainer_id)
    )
  );

-- Прочитано / очистити: лише в одній розмові
drop function if exists public.chat_mark_read(uuid);
create or replace function public.chat_mark_read(p_student uuid, p_trainer uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (p_student = auth.uid() or coalesce(public.is_admin(), false)) then return; end if;
  update public.chat_messages set read_at = now()
  where student_id = p_student and trainer_id is not distinct from p_trainer and read_at is null and sender_id <> auth.uid();
end $$;

drop function if exists public.chat_clear(uuid);
create or replace function public.chat_clear(p_student uuid, p_trainer uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then return; end if;
  delete from public.chat_messages where student_id = p_student and trainer_id is not distinct from p_trainer and not pinned;
end $$;

-- Непрочитані: учню від тренерів; тренеру з прив'язкою до акаунта лише його розмови і загальні (без прив'язки бачить усе)
create or replace function public.chat_unread() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.chat_messages m
  where m.read_at is null and m.sender_id <> auth.uid()
    and (
      m.student_id = auth.uid()
      or (
        coalesce(public.is_admin(), false)
        and (
          not exists (select 1 from public.trainers t where t.user_id = auth.uid())
          or m.trainer_id is null
          or m.trainer_id in (select t.id from public.trainers t where t.user_id = auth.uid())
        )
      )
    )
$$;

-- Список розмов для тренера: учень x тренер
drop function if exists public.chat_threads();
create or replace function public.chat_threads() returns table (
  student_id uuid, trainer_id uuid, trainer_name text, full_name text, email text, last_body text, last_at timestamptz, last_by_student boolean, unread integer, muted boolean
) language sql stable security definer set search_path = public as $$
  select t.student_id, t.trainer_id, tr.name, public.student_display_name(t.student_id), p.email, t.body, t.created_at, (t.sender_id = t.student_id),
    (select count(*)::int from public.chat_messages u where u.student_id = t.student_id and u.trainer_id is not distinct from t.trainer_id and u.read_at is null and u.sender_id = t.student_id),
    exists (select 1 from public.chat_mutes m where m.student_id = t.student_id)
  from (select distinct on (student_id, trainer_id) * from public.chat_messages order by student_id, trainer_id, created_at desc) t
  join public.profiles p on p.id = t.student_id
  left join public.trainers tr on tr.id = t.trainer_id
  where coalesce(public.is_admin(), false)
  order by t.created_at desc
$$;

-- Розмови учня: з кожним тренером, з яким є листування, і з поточним (навіть порожня)
create or replace function public.chat_student_convos() returns table (
  trainer_id uuid, trainer_name text, last_body text, last_at timestamptz, unread integer, is_current boolean
) language sql stable security definer set search_path = public as $$
  with c as (
    select distinct m.trainer_id from public.chat_messages m where m.student_id = auth.uid()
    union
    select st.trainer_id from public.student_trainers st where st.student_id = auth.uid()
  )
  select c.trainer_id, tr.name,
    (select m.body from public.chat_messages m where m.student_id = auth.uid() and m.trainer_id is not distinct from c.trainer_id order by m.created_at desc limit 1),
    (select m.created_at from public.chat_messages m where m.student_id = auth.uid() and m.trainer_id is not distinct from c.trainer_id order by m.created_at desc limit 1),
    (select count(*)::int from public.chat_messages m where m.student_id = auth.uid() and m.trainer_id is not distinct from c.trainer_id and m.read_at is null and m.sender_id <> auth.uid()),
    exists (select 1 from public.student_trainers st where st.student_id = auth.uid() and st.trainer_id is not distinct from c.trainer_id and c.trainer_id is not null)
  from c left join public.trainers tr on tr.id = c.trainer_id
  order by 6 desc, 4 desc nulls last
$$;

grant execute on function public.chat_mark_read(uuid, uuid), public.chat_clear(uuid, uuid), public.chat_unread(), public.chat_threads(), public.chat_student_convos() to authenticated;
notify pgrst, 'reload schema';
