-- Безкоштовні пакети (ціна 0) активуються одразу, без підтвердження тренера.
-- Supabase -> SQL Editor -> New query -> вставити все -> Run. Можна запускати повторно.
-- Запускати ПІСЛЯ supabase-features.sql (потрібна grant_plan_access).
create or replace function public.claim_free_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  a public.access_plans;
  snap jsonb;
  exp timestamptz;
begin
  if uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from public.access_plans where id = p_plan and active;
  if not found then raise exception 'not_found'; end if;
  if a.price <> 0 then raise exception 'not_free'; end if;
  -- уже діючий такий самий пакет повторно не береться
  if exists (select 1 from public.student_packages
             where student_id = uid and plan_id = p_plan and closed_at is null and expires_at > now()) then
    raise exception 'already_active';
  end if;
  snap := jsonb_build_object('title', a.title, 'sections', to_jsonb(a.sections), 'exercises', to_jsonb(a.exercises),
                             'days', a.days, 'price', a.price, 'currency', a.currency, 'coaching', a.coaching,
                             'ai_food', a.ai_food, 'ai_body', a.ai_body, 'dyn', a.dyn);
  exp := public.grant_plan_access(uid, snap);
  insert into public.payment_requests (student_id, plan_id, plan, status, decided_at)
  values (uid, p_plan, snap, 'approved', now());
  begin
    insert into public.student_packages (student_id, plan_id, plan, source, expires_at, granted_by)
    values (uid, p_plan, snap, 'payment', exp, uid);
  exception when check_violation then
    insert into public.student_packages (student_id, plan_id, plan, source, expires_at, granted_by)
    values (uid, p_plan, snap, 'manual', exp, uid);
  end;
end $$;
revoke all on function public.claim_free_plan(uuid) from public, anon;
grant execute on function public.claim_free_plan(uuid) to authenticated;
notify pgrst, 'reload schema';
