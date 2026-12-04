-- Тренування: журнал (силові, активності, кроки), рівні тренованості, налаштування, рівень учня, тип класу.
-- Запусти один раз у Supabase -> SQL Editor -> New query -> Run (можна повторно). Потрібні supabase-payments.sql (is_admin) і supabase-classes.sql.
create table if not exists public.workout_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  train jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists public.training_levels (
  id uuid primary key default gen_random_uuid(),
  position int not null default 0,
  title jsonb not null default '{}',
  emoji text not null default '',
  min_sets int not null default 0,
  max_sets int not null default 20,
  created_at timestamptz not null default now()
);
create table if not exists public.training_settings (
  id int primary key check (id = 1),
  act_goal int not null default 150,
  steps_goal int not null default 10000,
  rpe_warn numeric not null default 8
);
insert into public.training_settings (id) values (1) on conflict do nothing;
create table if not exists public.training_profile (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level_id uuid references public.training_levels(id) on delete set null,
  set_by text not null default 'student',
  updated_at timestamptz not null default now()
);
alter table public.studio_classes add column if not exists kind text;
alter table public.studio_classes add column if not exists sets int;
alter table public.studio_classes add column if not exists intensity text not null default 'm';
alter table public.student_plan_items add column if not exists wtype text;

alter table public.workout_log enable row level security;
alter table public.training_levels enable row level security;
alter table public.training_settings enable row level security;
alter table public.training_profile enable row level security;
revoke all on public.workout_log, public.training_levels, public.training_settings, public.training_profile from anon;

drop policy if exists workout_log_own on public.workout_log;
create policy workout_log_own on public.workout_log for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists workout_log_admin on public.workout_log;
create policy workout_log_admin on public.workout_log for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists training_levels_sel on public.training_levels;
create policy training_levels_sel on public.training_levels for select to authenticated using (true);
drop policy if exists training_levels_admin on public.training_levels;
create policy training_levels_admin on public.training_levels for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists training_settings_sel on public.training_settings;
create policy training_settings_sel on public.training_settings for select to authenticated using (true);
drop policy if exists training_settings_admin on public.training_settings;
create policy training_settings_admin on public.training_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists training_profile_own on public.training_profile;
create policy training_profile_own on public.training_profile for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists training_profile_admin on public.training_profile;
create policy training_profile_admin on public.training_profile for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 5 рівнів за замовчуванням (назви й межі змінюються в адмінці)
insert into public.training_levels (position, title, emoji, min_sets, max_sets)
select * from (values
  (0, '{"uk":"Новачок","en":"Beginner","zh-TW":"新手"}'::jsonb, '🪺', 10, 20),
  (1, '{"uk":"Учень","en":"Learner","zh-TW":"學員"}'::jsonb, '🐣', 20, 30),
  (2, '{"uk":"Аматор","en":"Amateur","zh-TW":"業餘"}'::jsonb, '🐥', 30, 45),
  (3, '{"uk":"Просунутий","en":"Advanced","zh-TW":"進階"}'::jsonb, '🐦‍⬛', 45, 65),
  (4, '{"uk":"Експерт","en":"Expert","zh-TW":"專家"}'::jsonb, '🦅', 65, 100)
) v(position, title, emoji, min_sets, max_sets)
where not exists (select 1 from public.training_levels);
notify pgrst, 'reload schema';
