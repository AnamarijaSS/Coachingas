-- Slovnično pravilno: »k očetu«, »k mami«; za imena »k drugemu staršu (Ana)«.
create or replace function public.k_label(p_label text)
returns text language sql immutable set search_path = public
as $$
  select case lower(trim(p_label))
    when 'mama' then 'k mami' when 'mami' then 'k mami' when 'mamica' then 'k mamici' when 'mati' then 'k materi'
    when 'oče' then 'k očetu' when 'oce' then 'k očetu' when 'ati' then 'k atiju' when 'oči' then 'k očiju'
    when 'babica' then 'k babici' when 'babi' then 'k babi' when 'dedek' then 'k dedku' when 'dedi' then 'k dediju'
    else 'k drugemu staršu (' || p_label || ')'
  end;
$$;

create or replace function public.generate_reminders(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public
as $$
declare
  local_now timestamp := p_now at time zone 'Europe/Ljubljana';
  today date := local_now::date;
  f record;
  r record;
  a uuid;
  b uuid;
  before_count int;
begin
  select count(*) into before_count from public.notifications;

  -- Predaja jutri: od 17. ure dalje, enkrat na dan.
  if extract(hour from local_now) >= 17 then
    for f in select id from public.families loop
      a := public.parent_on(f.id, today);
      b := public.parent_on(f.id, today + 1);
      if a is not null and b is not null and a <> b then
        for r in select user_id from public.family_members where family_id = f.id and role in ('parent', 'caregiver') loop
          perform public.notify(r.user_id, f.id, 'handover', 'Jutri je predaja',
            case when r.user_id = b then 'Otroci jutri pridejo k vam.'
                 when r.user_id = a then 'Otroci jutri gredo ' || public.k_label(public.member_label(f.id, b)) || '. Preverite seznam za menjavo.'
                 else 'Otroci jutri gredo ' || public.k_label(public.member_label(f.id, b)) || '.' end,
            '/pregled', 'handover:' || f.id || ':' || (today + 1) || ':' || r.user_id);
        end loop;
      end if;
    end loop;
  end if;

  -- Strošek čaka na potrditev več kot 7 dni.
  for r in select e.id, e.family_id, e.description, e.paid_by from public.expenses e
            where e.status = 'pending' and e.created_at < p_now - interval '7 days' loop
    for f in select user_id from public.family_members where family_id = r.family_id and role = 'parent' and user_id <> r.paid_by loop
      perform public.notify(f.user_id, r.family_id, 'expense_wait', 'Strošek čaka že 7 dni', r.description, '/stroski', 'exp7:' || r.id || ':' || f.user_id);
    end loop;
  end loop;

  -- Prošnja za zamenjavo čaka več kot 3 dni.
  for r in select s.id, s.family_id, s.requested_by from public.swap_requests s
            where s.status = 'pending' and s.created_at < p_now - interval '3 days' loop
    for f in select user_id from public.family_members where family_id = r.family_id and role = 'parent' and user_id <> r.requested_by loop
      perform public.notify(f.user_id, r.family_id, 'swap_wait', 'Prošnja za zamenjavo čaka na odgovor', 'Odgovor pomaga obema pri načrtovanju.', '/koledar', 'swap3:' || r.id || ':' || f.user_id);
    end loop;
  end loop;

  -- Preizkus se izteče čez 3 dni.
  for r in select user_id, current_period_end from public.subscriptions
            where status = 'trialing' and current_period_end between p_now and p_now + interval '3 days' loop
    perform public.notify(r.user_id, null, 'trial_end', 'Preizkus se izteče čez nekaj dni',
      'Po izteku lahko vse zapise še naprej berete in izvozite.', '/narocnina', 'trial:' || r.user_id || ':' || r.current_period_end::date);
  end loop;

  -- Letna naročnina se podaljša čez 7 dni: brez presenečenj na izpisku.
  for r in select user_id, current_period_end from public.subscriptions
            where status = 'active' and source = 'stripe' and current_period_end between p_now and p_now + interval '7 days' loop
    perform public.notify(r.user_id, null, 'renewal', 'Naročnina se podaljša ' || to_char(r.current_period_end at time zone 'Europe/Ljubljana', 'FMDD. FMMM. YYYY'),
      'Preklic je mogoč v Naročnini. Zapisi ostanejo vaši tudi brez naročnine.', '/narocnina', 'renew:' || r.user_id || ':' || r.current_period_end::date);
  end loop;

  return (select count(*) from public.notifications) - before_count;
end;
$$;
