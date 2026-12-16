-- Nestalong: AI pomoč, obvestila in pregled za zadrževanje strank.
-- AI nikoli ne spreminja ali skriva zapisa: shranjuje samo porabo in pomožne povzetke za bralca.

-- ---------------------------------------------------------------------------
-- Popravek: pravice za nečlana vrnejo false, ne null.
-- (»if not null« v PL/pgSQL ne sproži napake, zato bi nečlan lahko prešel preverjanje.)
-- ---------------------------------------------------------------------------

create or replace function public.can_read_private(f uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.member_role_of(f) in ('parent', 'observer'), false); $$;

create or replace function public.can_write(f uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.member_role_of(f) = 'parent', false) and public.has_access(auth.uid()); $$;

-- ---------------------------------------------------------------------------
-- Nastavitve
-- ---------------------------------------------------------------------------

insert into public.app_settings (key, value) values
  ('ai_enabled', 'true'),
  ('ai_model', '"claude-haiku-5-5"'),
  ('ai_monthly_limit', '150')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- AI: poraba in povzetki prejetih sporočil
-- ---------------------------------------------------------------------------

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  task text not null,
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.ai_usage (user_id, created_at);

-- Bistvo prejetega sporočila za bralca. Izvirnik ostane nespremenjen v zapisu in izvozu.
create table public.message_insights (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Obvestila
-- ---------------------------------------------------------------------------

-- messages_mode: takoj | dnevno | izklop. Tihi čas zadrži obvestila na telefon do jutra.
create table public.notification_prefs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  messages_mode text not null default 'takoj' check (messages_mode in ('takoj', 'dnevno', 'izklop')),
  digest_hour int not null default 18 check (digest_hour between 0 and 23),
  quiet_hours boolean not null default true,
  quiet_start int not null default 21 check (quiet_start between 0 and 23),
  quiet_end int not null default 7 check (quiet_end between 0 and 23),
  ai_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null default '',
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

-- Besedila obvestil so namenoma nevtralna: nikoli ne vsebujejo vsebine sporočila drugega starša.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  family_id uuid references public.families (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text not null default '/pregled',
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  push_sent_at timestamptz
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (created_at) where push_sent_at is null;

create or replace function public.notify(p_user uuid, p_family uuid, p_kind text, p_title text, p_body text, p_link text, p_key text default null)
returns void language sql security definer set search_path = public
as $$
  insert into public.notifications (user_id, family_id, kind, title, body, link, dedupe_key)
  values (p_user, p_family, p_kind, p_title, p_body, p_link, p_key)
  on conflict (dedupe_key) do nothing;
$$;

-- Ime člana, kot ga vidijo drugi (oznaka ali prikazno ime).
create or replace function public.member_label(p_family uuid, p_user uuid)
returns text language sql stable security definer set search_path = public
as $$
  select coalesce(nullif(m.label, ''), nullif(p.display_name, ''), 'drugi starš')
    from public.family_members m left join public.profiles p on p.id = m.user_id
   where m.family_id = p_family and m.user_id = p_user;
$$;

create or replace function public.on_message_notify()
returns trigger language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  for r in select user_id from public.family_members
            where family_id = new.family_id and role = 'parent' and user_id <> new.sender_id loop
    perform public.notify(r.user_id, new.family_id, 'message', 'Novo sporočilo',
      'Preberete ga lahko, ko boste pripravljeni.', '/sporocila', 'msg:' || new.id || ':' || r.user_id);
  end loop;
  return null;
end;
$$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.on_message_notify();

create or replace function public.on_swap_notify()
returns trigger language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in select user_id from public.family_members
              where family_id = new.family_id and role = 'parent' and user_id <> new.requested_by loop
      perform public.notify(r.user_id, new.family_id, 'swap', 'Prošnja za zamenjavo dni',
        public.member_label(new.family_id, new.requested_by) || ' predlaga spremembo urnika.', '/koledar', 'swap:' || new.id || ':' || r.user_id);
    end loop;
  elsif new.status <> old.status and new.status in ('accepted', 'declined') then
    perform public.notify(new.requested_by, new.family_id, 'swap_decided',
      case when new.status = 'accepted' then 'Zamenjava je sprejeta' else 'Zamenjava je zavrnjena' end,
      'Koledar je posodobljen.', '/koledar', 'swapdone:' || new.id);
  end if;
  return null;
end;
$$;
create trigger swaps_notify after insert or update on public.swap_requests
  for each row execute function public.on_swap_notify();

create or replace function public.on_expense_notify()
returns trigger language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in select user_id from public.family_members
              where family_id = new.family_id and role = 'parent' and user_id <> new.paid_by loop
      perform public.notify(r.user_id, new.family_id, 'expense', 'Strošek čaka na potrditev',
        new.description, '/stroski', 'exp:' || new.id || ':' || r.user_id);
    end loop;
  elsif new.status <> old.status and new.status in ('approved', 'rejected') then
    perform public.notify(new.paid_by, new.family_id, 'expense_decided',
      case when new.status = 'approved' then 'Strošek je potrjen' else 'Strošek je zavrnjen' end,
      new.description, '/stroski', 'expdone:' || new.id);
  end if;
  return null;
end;
$$;
create trigger expenses_notify after insert or update on public.expenses
  for each row execute function public.on_expense_notify();

-- Pri katerem staršu so otroci na dani dan (zamenjani dnevi imajo prednost pred urnikom).
create or replace function public.parent_on(p_family uuid, p_day date)
returns uuid language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select parent_id from public.custody_overrides where family_id = p_family and day = p_day),
    (select s.cycle[(((p_day - s.start_date) % array_length(s.cycle, 1)) + array_length(s.cycle, 1)) % array_length(s.cycle, 1) + 1]
       from public.custody_schedules s where s.family_id = p_family order by s.created_at desc limit 1)
  );
$$;

-- Opomniki, ki jih vsakih nekaj minut ustvari funkcija »obvestila«. Ponovni klic ne podvaja.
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
                 when r.user_id = a then 'Otroci jutri gredo k: ' || public.member_label(f.id, b) || '. Preverite seznam za menjavo.'
                 else 'Otroci jutri gredo k: ' || public.member_label(f.id, b) || '.' end,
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

-- ---------------------------------------------------------------------------
-- Pregled za starša: kaj je skupaj že urejeno (vrednost naročnine na enem mestu)
-- ---------------------------------------------------------------------------

create or replace function public.family_stats(p_family uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.can_read_private(p_family) then raise exception 'Ni dostopa.'; end if;
  return jsonb_build_object(
    'since', (select created_at from public.families where id = p_family),
    'messages', (select count(*) from public.messages where family_id = p_family),
    'chain_ok', public.verify_message_chain(p_family) is null,
    'swaps_accepted', (select count(*) from public.swap_requests where family_id = p_family and status = 'accepted'),
    'expenses_decided', (select count(*) from public.expenses where family_id = p_family and status <> 'pending'),
    'expenses_cents', (select coalesce(sum(amount_cents), 0) from public.expenses where family_id = p_family and status = 'approved'),
    'events', (select count(*) from public.events where family_id = p_family)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Pravila dostopa
-- ---------------------------------------------------------------------------

alter table public.ai_usage enable row level security;
alter table public.message_insights enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.push_tokens enable row level security;
alter table public.notifications enable row level security;

-- Porabo in povzetke zapisuje samo strežnik (service_role); uporabnik vidi svoje.
create policy ai_usage_read on public.ai_usage for select to authenticated using (user_id = auth.uid());
create policy insights_read on public.message_insights for select to authenticated using (user_id = auth.uid());

create policy prefs_read on public.notification_prefs for select to authenticated using (user_id = auth.uid());
create policy prefs_insert on public.notification_prefs for insert to authenticated with check (user_id = auth.uid());
create policy prefs_update on public.notification_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy push_read on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy push_insert on public.push_tokens for insert to authenticated with check (user_id = auth.uid());
create policy push_update on public.push_tokens for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_delete on public.push_tokens for delete to authenticated using (user_id = auth.uid());

create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.notifications from public, anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke insert, update, delete on public.ai_usage, public.message_insights from public, anon, authenticated;

-- Notranje funkcije niso za klic iz aplikacije.
revoke execute on function public.notify(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.member_label(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.parent_on(uuid, date) from public, anon, authenticated;
revoke execute on function public.generate_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.generate_reminders(timestamptz) to service_role;
grant execute on function public.family_stats(uuid) to authenticated;
