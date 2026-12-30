-- Dejavnosti: stalni voznik. Če je nastavljen, pelje vedno isti starš,
-- za posamezen termin pa se lahko dogovorita drugače (activity_drivers ima prednost).
alter table public.recurring_activities add column if not exists default_driver uuid references auth.users (id) on delete set null;

create or replace function public.activity_driver(p_activity uuid, p_day date)
returns uuid language sql stable security definer set search_path = public
as $$
  select case when exists (select 1 from public.recurring_activities a where a.id = p_activity and p_day = any (a.cancelled_days)) then null
  else coalesce(
    (select d.driver_id from public.activity_drivers d where d.activity_id = p_activity and d.day = p_day),
    (select a.default_driver from public.recurring_activities a where a.id = p_activity
       and exists (select 1 from public.family_members m where m.family_id = a.family_id and m.user_id = a.default_driver and m.role = 'parent')),
    (select public.parent_on(a.family_id, p_day) from public.recurring_activities a where a.id = p_activity)) end;
$$;
