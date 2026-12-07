-- Приватні заняття: бачить лише призначений студент (slot_students), тренери й адміни. Інші учні класу не бачать.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Потрібні supabase-schedule.sql (і подальші зміни розкладу зі студіями й класами).

alter table public.schedule_slots add column if not exists private boolean not null default false;

drop policy if exists slots_read on public.schedule_slots;
create policy slots_read on public.schedule_slots for select to anon, authenticated using (
  not private
  or coalesce(public.is_admin(), false)
  or exists (select 1 from public.slot_students ss where ss.slot_id = schedule_slots.id and ss.student_id = auth.uid())
);

notify pgrst, 'reload schema';
