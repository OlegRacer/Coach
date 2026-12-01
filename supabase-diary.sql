-- Щоденник: вода, їжа (ккал/БЖВ) і вага. Застосунок вивантажує раз на день пачкою, зберігає рік.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
create table if not exists public.daily_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  water jsonb not null default '[]',
  food jsonb not null default '[]',
  water_ml integer not null default 0,
  kcal integer not null default 0,
  protein integer not null default 0,
  fat integer not null default 0,
  carbs integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists public.weight_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kg numeric(5,1) not null,
  primary key (user_id, day)
);
alter table public.daily_log enable row level security;
alter table public.weight_log enable row level security;
do $$
declare t text;
begin
  foreach t in array array['daily_log','weight_log'] loop
    execute format('drop policy if exists %I on public.%I', t || '_sel', t);
    execute format('drop policy if exists %I on public.%I', t || '_ins', t);
    execute format('drop policy if exists %I on public.%I', t || '_upd', t);
    execute format('drop policy if exists %I on public.%I', t || '_del', t);
    execute format('create policy %I on public.%I for select using (auth.uid() = user_id)', t || '_sel', t);
    execute format('create policy %I on public.%I for insert with check (auth.uid() = user_id)', t || '_ins', t);
    execute format('create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_upd', t);
    execute format('create policy %I on public.%I for delete using (auth.uid() = user_id)', t || '_del', t);
  end loop;
end $$;
-- тренер бачить щоденники учнів
do $$
begin
  if exists (select 1 from pg_proc where proname = 'is_admin') then
    drop policy if exists daily_log_admin on public.daily_log;
    drop policy if exists weight_log_admin on public.weight_log;
    create policy daily_log_admin on public.daily_log for select using (public.is_admin());
    create policy weight_log_admin on public.weight_log for select using (public.is_admin());
  end if;
end $$;
