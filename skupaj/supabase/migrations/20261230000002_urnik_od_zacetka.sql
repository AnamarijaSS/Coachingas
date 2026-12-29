-- Urnik velja od svojega začetka naprej: za prejšnje dni ostane prejšnji urnik, pred prvim urnikom ga ni.
create or replace function public.parent_on(p_family uuid, p_day date)
returns uuid language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select parent_id from public.custody_overrides where family_id = p_family and day = p_day),
    (select s.cycle[(((p_day - s.start_date) % array_length(s.cycle, 1)) + array_length(s.cycle, 1)) % array_length(s.cycle, 1) + 1]
       from public.custody_schedules s
      where s.family_id = p_family and s.start_date <= p_day
      order by s.created_at desc limit 1)
  );
$$;
revoke execute on function public.parent_on(uuid, date) from public, anon, authenticated;
