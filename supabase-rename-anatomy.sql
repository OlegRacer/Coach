-- Перейменувати розділ «Анатомія» на «Тренування» й поставити новий опис.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Потім назву й опис можна змінювати олівцем на плитці (як в інших розділах).
do $$
declare ty text;
begin
  select data_type into ty from information_schema.columns
   where table_schema = 'public' and table_name = 'content_sections' and column_name = 'title';
  if ty = 'jsonb' then
    update public.content_sections
       set title = jsonb_build_object('uk', 'Тренування', 'en', 'Training', 'zh-TW', '訓練'),
           hint  = jsonb_build_object('uk', 'Зони тіла й готові програми тренувань', 'en', 'Body zones and ready workout programs', 'zh-TW', '身體部位與現成訓練課程')
     where kind = 'anatomy';
  else
    update public.content_sections
       set title = 'Тренування', hint = 'Зони тіла й готові програми тренувань'
     where kind = 'anatomy';
  end if;
end $$;
notify pgrst, 'reload schema';
