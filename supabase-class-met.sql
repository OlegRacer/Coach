-- MET класу (витрата енергії) для калорій групових занять.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
alter table public.studio_classes add column if not exists met numeric(3,1) check (met is null or (met >= 1 and met <= 15));
notify pgrst, 'reload schema';

-- MET окремого заняття (приватні заняття без класу)
alter table public.schedule_slots add column if not exists met numeric(3,1) check (met is null or (met >= 1 and met <= 15));
notify pgrst, 'reload schema';
