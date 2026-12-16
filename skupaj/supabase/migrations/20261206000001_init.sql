-- Nestalong: osnovna shema
-- Podatki o družini, otrocih, koledarju, sporočilih, stroških in naročninah.
-- Vsa pravila dostopa so v bazi (RLS), aplikacija jim ne more uiti.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Uporabniki in naročnine
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  email text,
  created_at timestamptz not null default now()
);

-- status: trialing | active | past_due | canceled | comp | expired
-- source: trial | stripe | comp
create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null check (status in ('trialing','active','past_due','canceled','comp','expired')),
  source text not null check (source in ('trial','stripe','comp')),
  current_period_end timestamptz,          -- null pri comp pomeni brez omejitve
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  comp_reason text,
  updated_at timestamptz not null default now()
);

-- Nastavitve aplikacije (cena, preizkusno obdobje). Bere jih lahko vsak.
create table public.app_settings (
  key text primary key,
  value jsonb not null
);
insert into public.app_settings (key, value) values
  ('trial_days', '14'),
  ('price_label', '"150 € na leto"');

-- Darilne kode za brezplačne račune.
create table public.promo_codes (
  code text primary key check (code = upper(code) and length(code) >= 6),
  note text,
  max_uses int not null default 1 check (max_uses > 0),
  uses int not null default 0,
  duration_days int check (duration_days is null or duration_days > 0), -- null = za vedno
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.promo_redemptions (
  code text not null references public.promo_codes (code),
  user_id uuid not null references auth.users (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (code, user_id)
);

-- Ali ima uporabnik pravico pisati (aktivna, preizkusna ali brezplačna naročnina)?
create or replace function public.has_access(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid
      and s.status in ('trialing','active','past_due','comp')
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

-- Ob registraciji: profil in preizkusno obdobje.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  days int;
begin
  select (value #>> '{}')::int into days from public.app_settings where key = 'trial_days';
  insert into public.profiles (id, display_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''), new.email);
  insert into public.subscriptions (user_id, status, source, current_period_end)
  values (new.id, 'trialing', 'trial', now() + make_interval(days => coalesce(days, 14)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Unovčenje darilne kode: račun postane brezplačen.
create or replace function public.redeem_code(p_code text)
returns public.subscriptions
language plpgsql security definer set search_path = public
as $$
declare
  c public.promo_codes;
  uid uuid := auth.uid();
  result public.subscriptions;
begin
  if uid is null then raise exception 'Niste prijavljeni.'; end if;
  select * into c from public.promo_codes where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Koda ne obstaja.'; end if;
  if c.expires_at is not null and c.expires_at < now() then raise exception 'Koda je potekla.'; end if;
  if c.uses >= c.max_uses then raise exception 'Koda je že porabljena.'; end if;
  if exists (select 1 from public.promo_redemptions where code = c.code and user_id = uid) then
    raise exception 'To kodo ste že unovčili.';
  end if;

  update public.promo_codes set uses = uses + 1 where code = c.code;
  insert into public.promo_redemptions (code, user_id) values (c.code, uid);

  update public.subscriptions
     set status = 'comp', source = 'comp',
         current_period_end = case when c.duration_days is null then null
                                   else now() + make_interval(days => c.duration_days) end,
         comp_reason = coalesce(c.note, 'koda ' || c.code),
         updated_at = now()
   where user_id = uid
   returning * into result;
  return result;
end;
$$;

-- Ročna dodelitev brezplačnega računa (samo za administratorja prek SQL).
create or replace function public.grant_comp(p_email text, p_days int default null, p_reason text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then raise exception 'Uporabnik % ne obstaja.', p_email; end if;
  update public.subscriptions
     set status = 'comp', source = 'comp',
         current_period_end = case when p_days is null then null else now() + make_interval(days => p_days) end,
         comp_reason = p_reason, updated_at = now()
   where user_id = uid;
end;
$$;
revoke execute on function public.grant_comp(text, int, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Družina in člani
-- ---------------------------------------------------------------------------

create type public.member_role as enum ('parent', 'caregiver', 'observer');

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.family_members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  label text not null default '',            -- npr. Mama, Oče, Babica, Mediatorka
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index on public.family_members (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  role public.member_role not null default 'parent',
  label text not null default '',
  code text not null unique default upper(encode(extensions.gen_random_bytes(5), 'hex')),
  created_by uuid not null references auth.users (id),
  accepted_by uuid references auth.users (id),
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);

create or replace function public.member_role_of(f uuid)
returns public.member_role
language sql stable security definer set search_path = public
as $$ select role from public.family_members where family_id = f and user_id = auth.uid(); $$;

create or replace function public.is_member(f uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.member_role_of(f) is not null; $$;

-- Starši in opazovalci berejo vse; skrbniki (babica, varuška) samo koledar in otroke.
create or replace function public.can_read_private(f uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.member_role_of(f) in ('parent', 'observer'); $$;

-- Pisati sme samo starš z aktivno naročnino.
create or replace function public.can_write(f uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.member_role_of(f) = 'parent' and public.has_access(auth.uid()); $$;

-- Ustvari družino in ustvarjalca doda kot starša.
create or replace function public.create_family(p_name text, p_label text)
returns public.families
language plpgsql security definer set search_path = public
as $$
declare fam public.families;
begin
  if auth.uid() is null then raise exception 'Niste prijavljeni.'; end if;
  insert into public.families (name, created_by) values (p_name, auth.uid()) returning * into fam;
  insert into public.family_members (family_id, user_id, role, label) values (fam.id, auth.uid(), 'parent', coalesce(p_label, ''));
  return fam;
end;
$$;

create or replace function public.accept_invitation(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare inv public.invitations;
begin
  if auth.uid() is null then raise exception 'Niste prijavljeni.'; end if;
  select * into inv from public.invitations where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Povabilo ne obstaja.'; end if;
  if inv.accepted_at is not null then raise exception 'Povabilo je že uporabljeno.'; end if;
  if inv.expires_at < now() then raise exception 'Povabilo je poteklo.'; end if;
  if inv.role = 'parent' and (select count(*) from public.family_members where family_id = inv.family_id and role = 'parent') >= 2 then
    raise exception 'Družina že ima dva starša.';
  end if;
  insert into public.family_members (family_id, user_id, role, label)
  values (inv.family_id, auth.uid(), inv.role, inv.label)
  on conflict (family_id, user_id) do nothing;
  update public.invitations set accepted_by = auth.uid(), accepted_at = now() where id = inv.id;
  return inv.family_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Otroci in kartoteka
-- ---------------------------------------------------------------------------

create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  birth_date date,
  institution_type text not null default 'none' check (institution_type in ('none','kindergarten','school')),
  institution_name text not null default '',
  group_name text not null default '',       -- razred ali skupina
  teacher text not null default '',
  clothing_size text not null default '',
  shoe_size text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index on public.children (family_id);

create table public.child_health (
  child_id uuid primary key references public.children (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  allergies text not null default '',
  conditions text not null default '',
  pediatrician text not null default '',
  dentist text not null default '',
  vaccinations text not null default '',
  notes text not null default '',
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  name text not null,
  dose text not null default '',
  schedule text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  name text not null,
  role text not null default '',
  phone text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);

create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  label text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Koledar bivanja
-- ---------------------------------------------------------------------------

-- Ponavljajoči urnik: cycle[i] je starš (user_id), pri katerem je otrok i-ti dan cikla od start_date.
create table public.custody_schedules (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  pattern text not null,
  start_date date not null,
  cycle uuid[] not null check (array_length(cycle, 1) between 1 and 56),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.custody_overrides (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  day date not null,
  parent_id uuid not null references auth.users (id),
  swap_request_id uuid,
  created_at timestamptz not null default now(),
  unique (family_id, day)
);

create table public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  requested_by uuid not null default auth.uid() references auth.users (id),
  days date[] not null check (array_length(days, 1) between 1 and 31),
  to_parent uuid not null references auth.users (id),       -- pri kom bi bili otroci te dni
  return_days date[] not null default '{}',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid references public.children (id) on delete set null,
  title text not null check (length(title) between 1 and 120),
  category text not null default 'other' check (category in ('handover','health','school','activity','other')),
  starts_at timestamptz not null,
  location text not null default '',
  responsible_id uuid references auth.users (id),
  notes text not null default '',
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.events (family_id, starts_at);

-- Odločitev o zamenjavi: odloča samo drugi starš, sprejem zapiše dneve v koledar.
create or replace function public.decide_swap(p_id uuid, p_accept boolean)
returns public.swap_requests
language plpgsql security definer set search_path = public
as $$
declare
  r public.swap_requests;
  other uuid;
  d date;
begin
  select * into r from public.swap_requests where id = p_id for update;
  if not found then raise exception 'Prošnja ne obstaja.'; end if;
  if not public.can_write(r.family_id) then raise exception 'Nimate pravice odločati.'; end if;
  if r.requested_by = auth.uid() then raise exception 'O lastni prošnji ne morete odločati.'; end if;
  if r.status <> 'pending' then raise exception 'O prošnji je že odločeno.'; end if;

  update public.swap_requests
     set status = case when p_accept then 'accepted' else 'declined' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id returning * into r;

  if p_accept then
    foreach d in array r.days loop
      insert into public.custody_overrides (family_id, day, parent_id, swap_request_id)
      values (r.family_id, d, r.to_parent, r.id)
      on conflict (family_id, day) do update set parent_id = excluded.parent_id, swap_request_id = excluded.swap_request_id;
    end loop;
    select user_id into other from public.family_members
     where family_id = r.family_id and role = 'parent' and user_id <> r.to_parent limit 1;
    if other is not null then
      foreach d in array r.return_days loop
        insert into public.custody_overrides (family_id, day, parent_id, swap_request_id)
        values (r.family_id, d, other, r.id)
        on conflict (family_id, day) do update set parent_id = excluded.parent_id, swap_request_id = excluded.swap_request_id;
      end loop;
    end if;
  end if;
  return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sporočila z nespremenljivim zapisom
-- ---------------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  seq bigint not null,
  sender_id uuid not null default auth.uid() references auth.users (id),
  topic text not null default 'general' check (topic in ('general','health','school','expenses','schedule')),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  prev_hash text not null,
  hash text not null,
  unique (family_id, seq)
);
create index on public.messages (family_id, created_at);

create table public.message_reads (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create or replace function public.message_hash(p_prev text, p_family uuid, p_seq bigint, p_sender uuid, p_topic text, p_body text, p_at timestamptz)
returns text language sql immutable set search_path = public
as $$
  select encode(extensions.digest(
    p_prev || '|' || p_family::text || '|' || p_seq::text || '|' || p_sender::text || '|' || p_topic || '|' ||
    to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || p_body,
    'sha256'), 'hex');
$$;

-- Pred vstavljanjem: strežnik določi čas, zaporedno številko in verigo kontrolnih vsot.
create or replace function public.messages_before_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
declare last public.messages;
begin
  perform pg_advisory_xact_lock(hashtext(new.family_id::text));
  select * into last from public.messages where family_id = new.family_id order by seq desc limit 1;
  new.created_at := now();
  new.seq := coalesce(last.seq, 0) + 1;
  new.prev_hash := coalesce(last.hash, 'GENESIS');
  new.hash := public.message_hash(new.prev_hash, new.family_id, new.seq, new.sender_id, new.topic, new.body, new.created_at);
  return new;
end;
$$;
create trigger messages_chain before insert on public.messages
  for each row execute function public.messages_before_insert();

create or replace function public.forbid_change()
returns trigger language plpgsql
as $$
begin
  raise exception 'Zapisa v tabeli % ni mogoče spreminjati ali brisati.', tg_table_name;
end;
$$;
create trigger messages_immutable before update or delete on public.messages
  for each row execute function public.forbid_change();
create trigger message_reads_immutable before update or delete on public.message_reads
  for each row execute function public.forbid_change();

-- Preverjanje celotne verige: vrne prvo neskladno zaporedno številko ali null.
create or replace function public.verify_message_chain(p_family uuid)
returns bigint language plpgsql stable security definer set search_path = public
as $$
declare
  m public.messages;
  prev text := 'GENESIS';
begin
  if not public.can_read_private(p_family) then raise exception 'Ni dostopa.'; end if;
  for m in select * from public.messages where family_id = p_family order by seq loop
    if m.prev_hash <> prev or m.hash <> public.message_hash(m.prev_hash, m.family_id, m.seq, m.sender_id, m.topic, m.body, m.created_at) then
      return m.seq;
    end if;
    prev := m.hash;
  end loop;
  return null;
end;
$$;

create or replace function public.mark_read(p_ids uuid[])
returns void language sql security definer set search_path = public
as $$
  insert into public.message_reads (message_id, user_id)
  select m.id, auth.uid() from public.messages m
   where m.id = any(p_ids) and m.sender_id <> auth.uid() and public.can_read_private(m.family_id)
  on conflict do nothing;
$$;

-- ---------------------------------------------------------------------------
-- Stroški
-- ---------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid references public.children (id) on delete set null,
  description text not null check (length(description) between 1 and 200),
  category text not null default 'other' check (category in ('health','school','clothes','activities','food','other')),
  amount_cents int not null check (amount_cents > 0 and amount_cents < 100000000),
  paid_by uuid not null default auth.uid() references auth.users (id),
  payer_share_pct int not null default 50 check (payer_share_pct between 0 and 100),
  expense_date date not null default current_date,
  receipt_path text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  reject_reason text,
  created_at timestamptz not null default now()
);
create index on public.expenses (family_id, expense_date desc);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  from_user uuid not null default auth.uid() references auth.users (id),
  to_user uuid not null references auth.users (id),
  amount_cents int not null check (amount_cents > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.decide_expense(p_id uuid, p_approve boolean, p_reason text default null)
returns public.expenses
language plpgsql security definer set search_path = public
as $$
declare e public.expenses;
begin
  select * into e from public.expenses where id = p_id for update;
  if not found then raise exception 'Strošek ne obstaja.'; end if;
  if not public.can_write(e.family_id) then raise exception 'Nimate pravice odločati.'; end if;
  if e.paid_by = auth.uid() then raise exception 'Lastnega stroška ne morete potrditi.'; end if;
  if e.status <> 'pending' then raise exception 'O strošku je že odločeno.'; end if;
  update public.expenses
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(),
         reject_reason = case when p_approve then null else p_reason end
   where id = p_id returning * into e;
  return e;
end;
$$;

-- Stroški, zamenjave in poravnave so po vnosu nespremenljivi, razen prek funkcij decide_*.
create or replace function public.guard_decided_rows()
returns trigger language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'pending' then raise exception 'Odločenega zapisa ni mogoče izbrisati.'; end if;
    return old;
  end if;
  -- posodobitev je dovoljena samo funkcijam decide_* (security definer, lastnik tabele)
  if current_user not in ('postgres', 'supabase_admin', 'service_role') then
    raise exception 'Zapisa ni mogoče neposredno spreminjati.';
  end if;
  return new;
end;
$$;
create trigger expenses_guard before update or delete on public.expenses
  for each row execute function public.guard_decided_rows();
create trigger swaps_guard before update or delete on public.swap_requests
  for each row execute function public.guard_decided_rows();
create trigger settlements_immutable before update or delete on public.settlements
  for each row execute function public.forbid_change();

-- ---------------------------------------------------------------------------
-- Dnevnik sprememb (kartoteka, koledar)
-- ---------------------------------------------------------------------------

create table public.activity_log (
  id bigint generated always as identity primary key,
  family_id uuid not null references public.families (id) on delete cascade,
  actor_id uuid references auth.users (id),
  table_name text not null,
  row_id text not null,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_log (family_id, created_at desc);
create trigger activity_log_immutable before update or delete on public.activity_log
  for each row execute function public.forbid_change();

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.activity_log (family_id, actor_id, table_name, row_id, action, old_data, new_data)
  values (
    (rec ->> 'family_id')::uuid,
    auth.uid(),
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'child_id'),
    lower(tg_op),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger log_children after insert or update or delete on public.children for each row execute function public.log_activity();
create trigger log_health after insert or update on public.child_health for each row execute function public.log_activity();
create trigger log_medications after insert or update or delete on public.medications for each row execute function public.log_activity();
create trigger log_schedules after insert or update or delete on public.custody_schedules for each row execute function public.log_activity();
create trigger log_swaps after insert or update on public.swap_requests for each row execute function public.log_activity();
create trigger log_expenses after insert or update on public.expenses for each row execute function public.log_activity();
create trigger log_events after insert or update or delete on public.events for each row execute function public.log_activity();

-- Ob spremembi zdravja zabeleži, kdo je spremenil.
create or replace function public.touch_health()
returns trigger language plpgsql
as $$ begin new.updated_by := auth.uid(); new.updated_at := now(); return new; end; $$;
create trigger child_health_touch before insert or update on public.child_health
  for each row execute function public.touch_health();

-- ---------------------------------------------------------------------------
-- Pravila dostopa (RLS)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.app_settings enable row level security;
alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.invitations enable row level security;
alter table public.children enable row level security;
alter table public.child_health enable row level security;
alter table public.medications enable row level security;
alter table public.contacts enable row level security;
alter table public.packing_items enable row level security;
alter table public.custody_schedules enable row level security;
alter table public.custody_overrides enable row level security;
alter table public.swap_requests enable row level security;
alter table public.events enable row level security;
alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
alter table public.expenses enable row level security;
alter table public.settlements enable row level security;
alter table public.activity_log enable row level security;

-- Profili: svoj profil in profili članov skupnih družin.
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from public.family_members a join public.family_members b on a.family_id = b.family_id
    where a.user_id = auth.uid() and b.user_id = profiles.id)
);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy subscriptions_read on public.subscriptions for select to authenticated using (user_id = auth.uid());
create policy settings_read on public.app_settings for select to anon, authenticated using (true);

create policy families_read on public.families for select to authenticated using (public.is_member(id));
create policy families_update on public.families for update to authenticated using (public.can_write(id)) with check (public.can_write(id));

create policy members_read on public.family_members for select to authenticated using (public.is_member(family_id));
create policy members_update_self on public.family_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy members_remove on public.family_members for delete to authenticated
  using (public.can_write(family_id) and role <> 'parent');

create policy invitations_read on public.invitations for select to authenticated using (public.member_role_of(family_id) = 'parent');
create policy invitations_insert on public.invitations for insert to authenticated
  with check (public.can_write(family_id) and created_by = auth.uid());
create policy invitations_delete on public.invitations for delete to authenticated
  using (public.can_write(family_id) and accepted_at is null);

-- Kartoteka in koledar: vsi člani berejo, starši z naročnino pišejo.
do $$
declare t text;
begin
  foreach t in array array['children','child_health','medications','contacts','packing_items','custody_schedules','events'] loop
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (public.is_member(family_id))', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.can_write(family_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.can_write(family_id)) with check (public.can_write(family_id))', t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (public.can_write(family_id))', t);
  end loop;
end $$;

-- Zamenjani dnevi nastanejo samo s sprejeto prošnjo (decide_swap), nikoli neposredno.
create policy custody_overrides_read on public.custody_overrides for select to authenticated using (public.is_member(family_id));

-- Zamenjave: berejo vsi člani; vloži jo starš z naročnino; preklic samo lastne, še neodločene.
create policy swaps_read on public.swap_requests for select to authenticated using (public.is_member(family_id));
create policy swaps_insert on public.swap_requests for insert to authenticated
  with check (public.can_write(family_id) and requested_by = auth.uid() and status = 'pending' and decided_by is null and decided_at is null);
create policy swaps_delete on public.swap_requests for delete to authenticated
  using (requested_by = auth.uid() and status = 'pending');

-- Sporočila: berejo starši in opazovalci; pišejo starši z naročnino, samo v svojem imenu.
create policy messages_read on public.messages for select to authenticated using (public.can_read_private(family_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (public.can_write(family_id) and sender_id = auth.uid());
create policy reads_read on public.message_reads for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and public.can_read_private(m.family_id)));

-- Stroški in poravnave.
create policy expenses_read on public.expenses for select to authenticated using (public.can_read_private(family_id));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (public.can_write(family_id) and paid_by = auth.uid() and status = 'pending' and decided_by is null and decided_at is null and reject_reason is null);
create policy expenses_delete on public.expenses for delete to authenticated
  using (paid_by = auth.uid() and status = 'pending');
create policy settlements_read on public.settlements for select to authenticated using (public.can_read_private(family_id));
create policy settlements_insert on public.settlements for insert to authenticated
  with check (public.can_write(family_id) and from_user = auth.uid());

create policy activity_read on public.activity_log for select to authenticated using (public.can_read_private(family_id));

-- Uporabnik sme pri sebi spremeniti samo ime, ne vloge, družine ali e-naslova.
revoke update on public.family_members from public, anon, authenticated;
grant update (label) on public.family_members to authenticated;
revoke update on public.profiles from public, anon, authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Funkcije, ki jih kliče aplikacija.
grant execute on function public.redeem_code(text) to authenticated;
grant execute on function public.create_family(text, text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.decide_swap(uuid, boolean) to authenticated;
grant execute on function public.decide_expense(uuid, boolean, text) to authenticated;
grant execute on function public.verify_message_chain(uuid) to authenticated;
grant execute on function public.mark_read(uuid[]) to authenticated;
grant execute on function public.has_access(uuid) to authenticated;
