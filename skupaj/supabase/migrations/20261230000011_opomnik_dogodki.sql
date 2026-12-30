-- Opomnik za dogodke iz koledarja: zvečer pred dogodkom (od 17. ure) staršu, ki je zanj odgovoren,
-- sicer staršu, pri katerem je otrok tisti dan. Na nastope in tekme opomni oba starša.
-- Predaje in ocenjevanja imajo svoje opomnike.
create or replace function public.generate_event_reminders(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public
as $$
declare
  local_now timestamp := p_now at time zone 'Europe/Ljubljana';
  tomorrow date := (p_now at time zone 'Europe/Ljubljana')::date + 1;
  r record;
  who uuid;
  label text;
  hhmm text;
  before_count int;
begin
  if extract(hour from local_now) < 17 then return 0; end if;
  select count(*) into before_count from public.notifications;
  for r in select e.id, e.family_id, e.child_id, e.title, e.category, e.starts_at, e.location, e.responsible_id
             from public.events e
            where e.category not in ('handover', 'test')
              and (e.starts_at at time zone 'Europe/Ljubljana')::date = tomorrow loop
    hhmm := to_char(r.starts_at at time zone 'Europe/Ljubljana', 'FMHH24.MI');
    label := coalesce((select c.name from public.children c where c.id = r.child_id), '');
    for who in
      select m.user_id from public.family_members m
       where m.family_id = r.family_id and m.role = 'parent'
         and (r.category = 'performance'
              or m.user_id = coalesce(r.responsible_id, public.parent_on(r.family_id, tomorrow)))
    loop
      perform public.notify(who, r.family_id, 'event',
        -- Naslov gre tudi v e-pošto: pri zdravju brez podrobnosti.
        'Jutri ob ' || hhmm || ': ' || case when r.category = 'health' then 'zdravniški termin' else r.title end,
        concat_ws(' · ', nullif(r.title, ''), nullif(label, ''), nullif(r.location, '')),
        '/koledar', 'event:' || r.id || ':' || who);
    end loop;
  end loop;
  return (select count(*) from public.notifications) - before_count;
end;
$$;
revoke execute on function public.generate_event_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.generate_event_reminders(timestamptz) to service_role;
