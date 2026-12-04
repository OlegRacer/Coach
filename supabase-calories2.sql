-- Калорії: варіанти «Робота й побут» з коефіцієнтами та параметри розрахунку (кроки). Запусти один раз у SQL Editor (можна повторно).
create table if not exists public.lifestyle_options (
  id text primary key default gen_random_uuid()::text,
  position int not null default 0,
  title jsonb not null default '{}',
  hint jsonb not null default '{}',
  k numeric not null default 1.2,
  created_at timestamptz not null default now()
);
create table if not exists public.calorie_settings (
  id int primary key check (id = 1),
  step_kcal numeric not null default 0.5,
  base_steps int not null default 3000
);
insert into public.calorie_settings (id) values (1) on conflict do nothing;
alter table public.lifestyle_options enable row level security;
alter table public.calorie_settings enable row level security;
revoke all on public.lifestyle_options, public.calorie_settings from anon;
drop policy if exists lifestyle_sel on public.lifestyle_options;
create policy lifestyle_sel on public.lifestyle_options for select to authenticated using (true);
drop policy if exists lifestyle_admin on public.lifestyle_options;
create policy lifestyle_admin on public.lifestyle_options for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists calset_sel on public.calorie_settings;
create policy calset_sel on public.calorie_settings for select to authenticated using (true);
drop policy if exists calset_admin on public.calorie_settings;
create policy calset_admin on public.calorie_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.lifestyle_options (id, position, title, hint, k)
select * from (values
  ('sit', 0, '{"uk":"Сидяча, висока розумова робота","en":"Sedentary, heavy mental work","zh-TW":"久坐、高腦力工作"}'::jsonb, '{"uk":"Більшість дня сидите, мало рухаєтесь","en":"Mostly seated, little movement","zh-TW":"大部分時間坐著，活動少"}'::jsonb, 1.2),
  ('mix', 1, '{"uk":"Сидяча з рухом","en":"Seated with some movement","zh-TW":"久坐但有走動"}'::jsonb, '{"uk":"Частину дня на ногах, офіс з ходьбою","en":"Part of the day on your feet","zh-TW":"部分時間站立或走動"}'::jsonb, 1.3),
  ('stand', 2, '{"uk":"На ногах увесь день","en":"On your feet all day","zh-TW":"整天站立"}'::jsonb, '{"uk":"Викладач, продавець, тренер","en":"Teacher, shop assistant, trainer","zh-TW":"老師、店員、教練"}'::jsonb, 1.4),
  ('phys', 3, '{"uk":"Фізична робота","en":"Physical work","zh-TW":"體力工作"}'::jsonb, '{"uk":"Будівництво, склад, догляд","en":"Construction, warehouse, care work","zh-TW":"營建、倉儲、照護"}'::jsonb, 1.6)
) v(id, position, title, hint, k)
where not exists (select 1 from public.lifestyle_options);
notify pgrst, 'reload schema';
