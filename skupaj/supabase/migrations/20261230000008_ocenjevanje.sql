-- »Test« v obvestilih postane »ocenjevanje«.
create or replace function public.generate_school_reminders(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public
as $$
declare
  local_now timestamp := p_now at time zone 'Europe/Ljubljana';
  today date := local_now::date;
  r record;
  who uuid;
  child text;
  test_day date;
  before_count int;
begin
  select count(*) into before_count from public.notifications;
  if extract(hour from local_now) < 7 then return 0; end if;

  for r in select e.id, e.family_id, e.child_id, e.subject, e.title, e.prep_days, e.starts_at from public.events e
            where e.category = 'test' and e.prep_days > 0
              and (e.starts_at at time zone 'Europe/Ljubljana')::date between today and today + 14 loop
    test_day := (r.starts_at at time zone 'Europe/Ljubljana')::date;
    child := coalesce((select c.name from public.children c where c.id = r.child_id), 'Otroci');
    -- Prvi dan priprave: starš, pri katerem je otrok tisti dan.
    if today = test_day - r.prep_days then
      who := public.parent_on(r.family_id, today);
      if who is not null then
        perform public.notify(who, r.family_id, 'test_prep',
          'Danes se začne priprava na ocenjevanje' || case when r.subject <> '' then ' (' || r.subject || ')' else '' end,
          child || ' ima ocenjevanje ' || to_char(test_day, 'FMDD. FMMM.') || '. Otroci so ta čas pri vas, nekaj minut vaje na dan bo pomagalo.',
          '/sola', 'testprep:' || r.id || ':' || who);
      end if;
    end if;
    -- Večer pred testom.
    if today = test_day - 1 and extract(hour from local_now) >= 17 then
      who := public.parent_on(r.family_id, today);
      if who is not null then
        perform public.notify(who, r.family_id, 'test_prep', 'Jutri je ocenjevanje' || case when r.subject <> '' then ' (' || r.subject || ')' else '' end,
          child || ' ima jutri ocenjevanje. Preverite, ali je torba pripravljena.', '/sola', 'testeve:' || r.id || ':' || who);
      end if;
    end if;
  end loop;

  -- Trening jutri: kdo pelje, od 17. ure dalje.
  if extract(hour from local_now) >= 17 then
    for r in select a.id, a.family_id, a.child_id, a.title, a.start_time from public.recurring_activities a
              where extract(isodow from today + 1)::smallint = any (a.weekdays)
                and a.start_date <= today + 1 and (a.end_date is null or a.end_date >= today + 1) loop
      who := public.activity_driver(r.id, today + 1);
      if who is not null then
        child := coalesce((select c.name from public.children c where c.id = r.child_id), 'Otroci');
        perform public.notify(who, r.family_id, 'activity', 'Jutri ob ' || replace(r.start_time, ':', '.') || ': ' || r.title,
          child || ' ima jutri ' || r.title || '. Prevoz je pri vas.', '/sola', 'act:' || r.id || ':' || (today + 1) || ':' || who);
      end if;
    end loop;
  end if;

  return (select count(*) from public.notifications) - before_count;
end;
$$;
