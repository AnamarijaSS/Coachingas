-- Šolske obveznosti: testi s pripravo, nastopi z udeležbo, tedenski treningi s prevozom.

-- Testi in nastopi sta nova vrsta dogodka.
alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category in ('handover','health','school','activity','other','test','performance'));
alter table public.events
  add column if not exists subject text not null default '' check (length(subject) <= 60),
  add column if not exists prep_days smallint not null default 0 check (prep_days between 0 and 14),
  add column if not exists result text not null default '' check (length(result) <= 200);

-- Kdo pride na nastop ali tekmo. Vsak starš označi samo zase.
create table if not exists public.event_attendance (
  event_id uuid not null references public.events (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null check (status in ('pridem','ne_morem')),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_attendance enable row level security;
create policy attendance_read on public.event_attendance for select to authenticated using (public.is_member(family_id));
create policy attendance_insert on public.event_attendance for insert to authenticated
  with check (public.can_write(family_id) and user_id = auth.uid()
    and exists (select 1 from public.events e where e.id = event_id and e.family_id = event_attendance.family_id));
create policy attendance_update on public.event_attendance for update to authenticated
  using (user_id = auth.uid() and public.can_write(family_id))
  with check (user_id = auth.uid() and public.can_write(family_id)
    and exists (select 1 from public.events e where e.id = event_id and e.family_id = event_attendance.family_id));
create policy attendance_delete on public.event_attendance for delete to authenticated
  using (user_id = auth.uid() and public.can_write(family_id));

-- Tedenski trening ali krožek. Dnevi v tednu: 1 = ponedeljek … 7 = nedelja.
create table if not exists public.recurring_activities (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid references public.children (id) on delete set null,
  title text not null check (length(title) between 1 and 80),
  weekdays smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  start_time text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text not null default '' check (end_time = '' or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  location text not null default '' check (length(location) <= 120),
  start_date date not null default current_date,
  end_date date,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists recurring_activities_family on public.recurring_activities (family_id);
alter table public.recurring_activities enable row level security;
create policy recurring_activities_read on public.recurring_activities for select to authenticated using (public.is_member(family_id));
create policy recurring_activities_insert on public.recurring_activities for insert to authenticated with check (public.can_write(family_id));
create policy recurring_activities_update on public.recurring_activities for update to authenticated using (public.can_write(family_id)) with check (public.can_write(family_id));
create policy recurring_activities_delete on public.recurring_activities for delete to authenticated using (public.can_write(family_id));
create trigger log_recurring_activities after insert or update or delete on public.recurring_activities for each row execute function public.log_activity();

-- Prevoz na posamezen termin. Brez vrstice pelje starš, pri katerem je otrok tisti dan.
create table if not exists public.activity_drivers (
  activity_id uuid not null references public.recurring_activities (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  day date not null,
  driver_id uuid references auth.users (id),
  set_by uuid not null default auth.uid() references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (activity_id, day)
);
alter table public.activity_drivers enable row level security;
create policy activity_drivers_read on public.activity_drivers for select to authenticated using (public.is_member(family_id));
create policy activity_drivers_insert on public.activity_drivers for insert to authenticated
  with check (public.can_write(family_id) and set_by = auth.uid()
    and exists (select 1 from public.recurring_activities a where a.id = activity_id and a.family_id = activity_drivers.family_id));
create policy activity_drivers_update on public.activity_drivers for update to authenticated
  using (public.can_write(family_id))
  with check (public.can_write(family_id) and set_by = auth.uid()
    and exists (select 1 from public.recurring_activities a where a.id = activity_id and a.family_id = activity_drivers.family_id));
create policy activity_drivers_delete on public.activity_drivers for delete to authenticated using (public.can_write(family_id));

-- Kdo pelje na trening na določen dan.
create or replace function public.activity_driver(p_activity uuid, p_day date)
returns uuid language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select d.driver_id from public.activity_drivers d where d.activity_id = p_activity and d.day = p_day),
    (select public.parent_on(a.family_id, p_day) from public.recurring_activities a where a.id = p_activity));
$$;

-- Opomniki za šolo: začetek priprave na test, večer pred testom, prevoz na jutrišnji trening.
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
          'Danes se začne priprava na test' || case when r.subject <> '' then ' iz predmeta ' || r.subject else '' end,
          child || ' piše test ' || to_char(test_day, 'FMDD. FMMM.') || '. Otroci so ta čas pri vas, nekaj minut vaje na dan bo pomagalo.',
          '/sola', 'testprep:' || r.id || ':' || who);
      end if;
    end if;
    -- Večer pred testom.
    if today = test_day - 1 and extract(hour from local_now) >= 17 then
      who := public.parent_on(r.family_id, today);
      if who is not null then
        perform public.notify(who, r.family_id, 'test_prep', 'Jutri je test' || case when r.subject <> '' then ' iz predmeta ' || r.subject else '' end,
          child || ' piše jutri. Preverite, ali je torba pripravljena.', '/sola', 'testeve:' || r.id || ':' || who);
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
revoke execute on function public.generate_school_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.generate_school_reminders(timestamptz) to service_role;
revoke execute on function public.activity_driver(uuid, date) from public, anon;
