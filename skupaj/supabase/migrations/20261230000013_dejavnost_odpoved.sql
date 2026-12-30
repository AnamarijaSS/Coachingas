-- Dejavnosti: odpoved posameznega termina in obvestilo drugemu staršu.
alter table public.recurring_activities add column if not exists cancelled_days date[] not null default '{}';

-- Na odpovedan dan nihče ne pelje, zato tudi opomnika za prevoz ni.
create or replace function public.activity_driver(p_activity uuid, p_day date)
returns uuid language sql stable security definer set search_path = public
as $$
  select case when exists (select 1 from public.recurring_activities a where a.id = p_activity and p_day = any (a.cancelled_days)) then null
  else coalesce(
    (select d.driver_id from public.activity_drivers d where d.activity_id = p_activity and d.day = p_day),
    (select public.parent_on(a.family_id, p_day) from public.recurring_activities a where a.id = p_activity)) end;
$$;

-- Ob odpovedi ali spremembi dejavnosti obvestimo druge starše in skrbnike v družini.
create or replace function public.on_activity_change()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  m record;
  d date;
  wd text[] := array['pon','tor','sre','čet','pet','sob','ned'];
  child text := coalesce((select c.name from public.children c where c.id = new.child_id), '');
  added date[];
  restored date[];
  label text;
begin
  select coalesce(array_agg(x), '{}') into added from unnest(new.cancelled_days) x where not (x = any (old.cancelled_days)) and x >= current_date;
  select coalesce(array_agg(x), '{}') into restored from unnest(old.cancelled_days) x where not (x = any (new.cancelled_days)) and x >= current_date;
  for m in select fm.user_id from public.family_members fm
            where fm.family_id = new.family_id and fm.role in ('parent', 'caregiver') and fm.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000') loop
    foreach d in array added loop
      label := wd[extract(isodow from d)::int] || ' ' || extract(day from d) || '. ' || extract(month from d) || '.';
      perform public.notify(m.user_id, new.family_id, 'activity', 'Odpovedano: ' || new.title || ', ' || label,
        case when child <> '' then child || ' ta dan nima dejavnosti ' || new.title || '.' else 'Ta dan dejavnosti ni.' end,
        '/sola', 'actcancel:' || new.id || ':' || d || ':' || m.user_id);
    end loop;
    foreach d in array restored loop
      label := wd[extract(isodow from d)::int] || ' ' || extract(day from d) || '. ' || extract(month from d) || '.';
      perform public.notify(m.user_id, new.family_id, 'activity', 'Spet velja: ' || new.title || ', ' || label,
        'Termin ni več odpovedan.', '/sola', 'actrestore:' || new.id || ':' || d || ':' || m.user_id || ':' || extract(epoch from now())::bigint);
    end loop;
    if (new.weekdays, new.start_time, new.end_time, new.location, new.title) is distinct from (old.weekdays, old.start_time, old.end_time, old.location, old.title)
       and (new.end_date is null or new.end_date >= current_date) then
      perform public.notify(m.user_id, new.family_id, 'activity', 'Spremenjeno: ' || new.title,
        array_to_string(array(select wd[x] from unnest(new.weekdays) x order by x), ', ') || ' ob ' || replace(new.start_time, ':', '.')
          || case when new.location <> '' then ' · ' || new.location else '' end,
        '/sola', 'actedit:' || new.id || ':' || m.user_id || ':' || extract(epoch from now())::bigint);
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists on_activity_change on public.recurring_activities;
create trigger on_activity_change after update on public.recurring_activities for each row execute function public.on_activity_change();
