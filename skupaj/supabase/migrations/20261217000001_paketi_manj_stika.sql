-- Nestalong: paketi (Osnovni, Standard, Premium), plačilo za drugega starša in način »Manj stika«.

-- ---------------------------------------------------------------------------
-- Paketi
-- ---------------------------------------------------------------------------

-- plan: osnovni | standard | premium. Preizkus in brezplačni računi imajo premium, da starš vidi vse.
-- source 'partner': naročnino plača drugi starš (covered_by).
alter table public.subscriptions
  add column plan text not null default 'standard' check (plan in ('osnovni', 'standard', 'premium')),
  add column covered_by uuid references auth.users (id) on delete set null;
alter table public.subscriptions drop constraint subscriptions_source_check;
alter table public.subscriptions add constraint subscriptions_source_check check (source in ('trial', 'stripe', 'comp', 'partner'));
update public.subscriptions set plan = 'premium' where source in ('trial', 'comp');

alter table public.promo_codes
  add column plan text not null default 'premium' check (plan in ('osnovni', 'standard', 'premium'));

-- Cenik za prikaz v aplikaciji (z DDV). Cene v Stripu morajo biti enake.
delete from public.app_settings where key = 'price_label';
insert into public.app_settings (key, value) values
  ('plans', '[
    {"id":"osnovni","ime":"Osnovni","cena_1":79,"cena_2":145,"opis":"Koledar bivanja, sporočila z zapisom, stroški z delitvijo, kartoteka otrok, izvoz in način Manj stika."},
    {"id":"standard","ime":"Standard","cena_1":119,"cena_2":219,"opis":"Vse iz Osnovnega ter AI pomoč pri tonu, bistvo prejetih sporočil in čas, ko je drugi starš prebral sporočilo (če drugi starš ne deli časa branja, samo da je prebral).","priljubljen":true},
    {"id":"premium","ime":"Premium","cena_1":169,"cena_2":311,"opis":"Vse iz Standarda ter uvoz obvestil vrtca in šole v koledar in branje računov s fotografije."}
  ]')
on conflict (key) do update set value = excluded.value;

create or replace function public.plan_rank(p text)
returns int language sql immutable as $$
  select case p when 'osnovni' then 1 when 'standard' then 2 when 'premium' then 3 else 0 end;
$$;

-- Paket, ki uporabniku trenutno velja (null brez veljavne naročnine).
create or replace function public.plan_of(uid uuid)
returns text language sql stable security definer set search_path = public
as $$
  select case when public.has_access(uid) then (select plan from public.subscriptions where user_id = uid) end;
$$;

create or replace function public.plan_allows(uid uuid, p_min text)
returns boolean language sql stable security definer set search_path = public
as $$ select public.plan_rank(public.plan_of(uid)) >= public.plan_rank(p_min); $$;

-- Preizkus začne s paketom premium.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  days int;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  pv text := nullif(meta ->> 'privacy_version', '');
  ai boolean := coalesce(meta ->> 'ai_consent', '') = 'true';
begin
  select (value #>> '{}')::int into days from public.app_settings where key = 'trial_days';
  insert into public.profiles (id, display_name, email, privacy_version, privacy_accepted_at)
  values (new.id, coalesce(meta ->> 'display_name', ''), new.email, pv, case when pv is not null then now() end);
  insert into public.subscriptions (user_id, status, source, plan, current_period_end)
  values (new.id, 'trialing', 'trial', 'premium', now() + make_interval(days => coalesce(days, 14)));
  insert into public.notification_prefs (user_id, ai_enabled)
  values (new.id, ai);
  return new;
end;
$$;

-- Darilna koda dodeli paket, ki je zapisan pri kodi.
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
     set status = 'comp', source = 'comp', plan = c.plan, covered_by = null,
         current_period_end = case when c.duration_days is null then null
                                   else now() + make_interval(days => c.duration_days) end,
         comp_reason = coalesce(c.note, 'koda ' || c.code),
         updated_at = now()
   where user_id = uid
   returning * into result;
  return result;
end;
$$;

drop function public.grant_comp(text, int, text);
create or replace function public.grant_comp(p_email text, p_days int default null, p_reason text default null, p_plan text default 'premium')
returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then raise exception 'Uporabnik % ne obstaja.', p_email; end if;
  update public.subscriptions
     set status = 'comp', source = 'comp', plan = p_plan, covered_by = null,
         current_period_end = case when p_days is null then null else now() + make_interval(days => p_days) end,
         comp_reason = p_reason, updated_at = now()
   where user_id = uid;
end;
$$;
revoke execute on function public.grant_comp(text, int, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Plačilo za drugega starša
-- ---------------------------------------------------------------------------

-- Drugi starš v isti družini, za katerega sme uporabnik plačati (null, če ga ni).
create or replace function public.partner_of(p_payer uuid, p_family uuid)
returns uuid language sql stable security definer set search_path = public
as $$
  select m.user_id from public.family_members m
   where m.family_id = p_family and m.role = 'parent' and m.user_id <> p_payer
     and exists (select 1 from public.family_members me
                  where me.family_id = p_family and me.user_id = p_payer and me.role = 'parent')
   order by m.joined_at limit 1;
$$;

-- Naročnino plačnika prenese na drugega starša. Kliče jo samo strežnik (webhook Stripe).
-- Lastne plačane ali brezplačne naročnine drugega starša ne prepiše.
create or replace function public.sync_partner(p_payer uuid, p_partner uuid, p_status text, p_plan text, p_period_end timestamptz)
returns boolean language plpgsql security definer set search_path = public
as $$
declare s public.subscriptions;
begin
  select * into s from public.subscriptions where user_id = p_partner for update;
  if not found then return false; end if;
  if s.source = 'stripe' and s.status in ('active', 'past_due') and (s.current_period_end is null or s.current_period_end > now()) then
    return false;
  end if;
  if s.status = 'comp' and (s.current_period_end is null or s.current_period_end > now()) then
    return false;
  end if;
  if s.source = 'partner' and s.covered_by is distinct from p_payer and s.status in ('active', 'past_due')
     and s.current_period_end > now() then
    return false;
  end if;
  update public.subscriptions
     set status = p_status, source = 'partner', plan = p_plan, covered_by = p_payer,
         current_period_end = p_period_end, updated_at = now()
   where user_id = p_partner;
  return true;
end;
$$;

-- Ko plačnikova naročnina poteče, poteče tudi kritje drugega starša.
create or replace function public.end_partner_cover(p_payer uuid)
returns int language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  update public.subscriptions
     set status = 'expired', updated_at = now()
   where covered_by = p_payer and source = 'partner' and status <> 'expired';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.sync_partner(uuid, uuid, text, text, timestamptz), public.end_partner_cover(uuid),
  public.partner_of(uuid, uuid) from public, anon, authenticated;
grant execute on function public.sync_partner(uuid, uuid, text, text, timestamptz), public.end_partner_cover(uuid),
  public.partner_of(uuid, uuid) to service_role;
grant execute on function public.plan_of(uuid), public.plan_allows(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Način »Manj stika«
-- ---------------------------------------------------------------------------

-- Za starša, ki preboleva razhod. »Manj stika« je samo stikalo, ki vklopi več nastavitev hkrati:
-- obvestila enkrat na dan, tihi čas ter dve nastavitvi, ki ju lahko vsak starš vklopi tudi posebej:
--   skrij_cas_branja: drugi starš vidi samo »prebrano«, brez časa,
--   teme_obvezne:     drugi starš mora vsakemu sporočilu izbrati temo o otrocih.
-- Drugi starš vidi samo učinek teh dveh nastavitev, nikoli tega, ali je vklopljen način Manj stika.
-- Ker ju starši vklapljajo tudi iz drugih razlogov (zasebnost, red), iz njiju ni mogoče sklepati na Manj stika.
alter table public.notification_prefs
  add column manj_stika boolean not null default false,
  add column skrij_cas_branja boolean not null default false,
  add column teme_obvezne boolean not null default false;

create or replace function public.hides_read_time(uid uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select skrij_cas_branja from public.notification_prefs where user_id = uid), false); $$;

create or replace function public.wants_topics(uid uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select teme_obvezne from public.notification_prefs where user_id = uid), false); $$;

-- Ali mora ta uporabnik pri sporočilih v družini izbrati temo (ker jo zahteva drugi starš)?
create or replace function public.topic_required(p_family uuid)
returns boolean language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_member(p_family) then raise exception 'Ni dostopa.'; end if;
  return exists (
    select 1 from public.family_members m
     where m.family_id = p_family and m.role = 'parent' and m.user_id <> auth.uid() and public.wants_topics(m.user_id)
  );
end;
$$;

-- Sporočilo brez teme ni dovoljeno, če prejemnik zahteva teme.
create or replace function public.messages_require_topic()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.topic = 'general' and exists (
    select 1 from public.family_members m
     where m.family_id = new.family_id and m.role = 'parent' and m.user_id <> new.sender_id and public.wants_topics(m.user_id)
  ) then
    raise exception 'V tej družini ima vsako sporočilo temo, ki zadeva otroke. Izberite temo nad sporočili.';
  end if;
  return new;
end;
$$;
create trigger messages_require_topic before insert on public.messages
  for each row execute function public.messages_require_topic();

-- Neposreden dostop do potrdil o branju: vrstic starša, ki skriva čas branja, drugi starš ne dobi.
-- Zaslon in izvoz uporabljata read_status spodaj.
drop policy reads_read on public.message_reads;
create policy reads_read on public.message_reads for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and public.can_read_private(m.family_id)
            and (message_reads.user_id = auth.uid()
                 or public.member_role_of(m.family_id) = 'observer'
                 or not public.hides_read_time(message_reads.user_id))));

-- Stanje branja za zaslon in izvoz. Pri staršu, ki skriva čas branja, drugi starš vidi samo,
-- da je sporočilo prebrano (read_at je null). Čas vidita bralec sam in opazovalec.
create or replace function public.read_status(p_ids uuid[])
returns table (message_id uuid, user_id uuid, read_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select r.message_id, r.user_id,
         case when r.user_id = auth.uid()
                or public.member_role_of(m.family_id) = 'observer'
                or not public.hides_read_time(r.user_id)
              then r.read_at end
  from public.message_reads r
  join public.messages m on m.id = r.message_id
  where r.message_id = any(p_ids)
    and public.can_read_private(m.family_id);
$$;
revoke execute on function public.read_status(uuid[]) from public, anon;
grant execute on function public.read_status(uuid[]) to authenticated;

-- hides_read_time kliče pravilo dostopa, zato ga mora smeti klicati prijavljen uporabnik.
-- Razkrije samo to, kar drugi starš že vidi (»prebrano« brez časa), nič o načinu Manj stika.
revoke execute on function public.hides_read_time(uuid) from public, anon;
revoke execute on function public.wants_topics(uuid) from public, anon, authenticated;
grant execute on function public.topic_required(uuid) to authenticated;
