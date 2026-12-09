-- MET власного класу учня (інша студія) у «Додати тренування».
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
alter table public.student_plan_items add column if not exists met numeric(3,1) check (met is null or (met >= 1 and met <= 15));
notify pgrst, 'reload schema';
