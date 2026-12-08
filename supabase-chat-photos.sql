-- Фото в особистих чатах. Фото лежить на сервері лише до доставки: одержувач завантажує його на пристрій, і воно видаляється.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Потрібні supabase-chat.sql і supabase-chat-trainers.sql. Після цього перерозгорни Edge Function push (supabase/functions/push/index.ts).

alter table public.chat_messages add column if not exists has_photo boolean not null default false;
alter table public.chat_messages add column if not exists photo_path text;

-- Повідомлення може бути лише фото (без тексту)
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'public.chat_messages'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%body%' loop
    execute format('alter table public.chat_messages drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.chat_messages add constraint chat_messages_body_ck
  check (char_length(btrim(body)) <= 1000 and (char_length(btrim(body)) >= 1 or has_photo));

-- Вставка: як раніше + шлях фото лише в папку цієї розмови
drop policy if exists chat_insert on public.chat_messages;
create policy chat_insert on public.chat_messages for insert to authenticated
  with check (
    sender_id = auth.uid() and public.chat_can_write(student_id) and not pinned and read_at is null and edited_at is null
    and (photo_path is null or photo_path like student_id::text || '/%')
    and (
      coalesce(public.is_admin(), false)
      or trainer_id is null
      or exists (select 1 from public.trainers tr where tr.id = chat_messages.trainer_id and tr.user_id is not null)
    )
  );

-- Одержувач підтверджує, що забрав фото: шлях стирається
create or replace function public.chat_photo_done(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.chat_messages set photo_path = null
  where id = p_id and has_photo and sender_id <> auth.uid() and (student_id = auth.uid() or coalesce(public.is_admin(), false));
end $$;
grant execute on function public.chat_photo_done(uuid) to authenticated;

-- Приватне сховище: папка = id учня; бачать і видаляють лише учень і тренери
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

drop policy if exists chat_photos_insert on storage.objects;
create policy chat_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-photos' and ((storage.foldername(name))[1] = auth.uid()::text or coalesce(public.is_admin(), false)));
drop policy if exists chat_photos_select on storage.objects;
create policy chat_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and ((storage.foldername(name))[1] = auth.uid()::text or coalesce(public.is_admin(), false)));
drop policy if exists chat_photos_delete on storage.objects;
create policy chat_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-photos' and ((storage.foldername(name))[1] = auth.uid()::text or coalesce(public.is_admin(), false)));

-- У списках розмов фото без тексту показуємо як 📷
create or replace function public.chat_threads() returns table (
  student_id uuid, trainer_id uuid, trainer_name text, full_name text, email text, last_body text, last_at timestamptz, last_by_student boolean, unread integer, muted boolean
) language sql stable security definer set search_path = public as $$
  select t.student_id, t.trainer_id, tr.name, public.student_display_name(t.student_id), p.email, case when btrim(t.body) = '' then '📷' else t.body end, t.created_at, (t.sender_id = t.student_id),
    (select count(*)::int from public.chat_messages u where u.student_id = t.student_id and u.trainer_id is not distinct from t.trainer_id and u.read_at is null and u.sender_id = t.student_id),
    exists (select 1 from public.chat_mutes m where m.student_id = t.student_id)
  from (select distinct on (student_id, trainer_id) * from public.chat_messages order by student_id, trainer_id, created_at desc) t
  join public.profiles p on p.id = t.student_id
  left join public.trainers tr on tr.id = t.trainer_id
  where coalesce(public.is_admin(), false)
  order by t.created_at desc
$$;

create or replace function public.chat_student_convos() returns table (
  trainer_id uuid, trainer_name text, last_body text, last_at timestamptz, unread integer, is_current boolean
) language sql stable security definer set search_path = public as $$
  with c as (
    select distinct m.trainer_id from public.chat_messages m where m.student_id = auth.uid()
    union
    select st.trainer_id from public.student_trainers st where st.student_id = auth.uid()
  )
  select c.trainer_id, tr.name,
    (select case when btrim(m.body) = '' then '📷' else m.body end from public.chat_messages m where m.student_id = auth.uid() and m.trainer_id is not distinct from c.trainer_id order by m.created_at desc limit 1),
    (select m.created_at from public.chat_messages m where m.student_id = auth.uid() and m.trainer_id is not distinct from c.trainer_id order by m.created_at desc limit 1),
    (select count(*)::int from public.chat_messages m where m.student_id = auth.uid() and m.trainer_id is not distinct from c.trainer_id and m.read_at is null and m.sender_id <> auth.uid()),
    exists (select 1 from public.student_trainers st where st.student_id = auth.uid() and st.trainer_id is not distinct from c.trainer_id and c.trainer_id is not null)
  from c left join public.trainers tr on tr.id = c.trainer_id
  order by 6 desc, 4 desc nulls last
$$;
grant execute on function public.chat_threads(), public.chat_student_convos() to authenticated;
notify pgrst, 'reload schema';
