-- Партнери (студії): посилання й адреса, інвентар для класу. Запусти один раз у Supabase -> SQL Editor (можна повторно).
-- Потрібні supabase-studios.sql, supabase-classes.sql та supabase-equipment.sql.
alter table public.studios add column if not exists url text not null default '';
alter table public.studios add column if not exists address text not null default '';
alter table public.studio_classes add column if not exists equipment text[] not null default '{}';
notify pgrst, 'reload schema';
