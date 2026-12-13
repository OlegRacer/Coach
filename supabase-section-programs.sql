-- Програма тренувань у розділі: зони тіла і рівень, щоб вона з'являлась у вкладці «Тренування».
-- Supabase -> SQL Editor -> Run. Можна запускати повторно. get_content() міняти не треба: він віддає всі колонки розділу.
alter table public.content_sections add column if not exists zones text[] not null default '{}';
alter table public.content_sections add column if not exists program_level text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'content_sections_program_level_chk') then
    alter table public.content_sections add constraint content_sections_program_level_chk
      check (program_level is null or program_level in ('light','mid','hard'));
  end if;
end $$;
notify pgrst, 'reload schema';
