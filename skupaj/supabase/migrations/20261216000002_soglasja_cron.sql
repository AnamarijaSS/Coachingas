-- Soglasja (politika zasebnosti, AI pomoč) in samodejni zagon obvestil.

-- ---------------------------------------------------------------------------
-- 1. Politika zasebnosti: katero različico je uporabnik sprejel in kdaj.
-- ---------------------------------------------------------------------------
insert into public.app_settings (key, value) values ('privacy_version', '"2026-12"')
on conflict (key) do nothing;

alter table public.profiles
  add column privacy_version text,
  add column privacy_accepted_at timestamptz;

-- Sprejem trenutne različice (ob novi različici politike jo aplikacija ponudi znova).
create or replace function public.accept_privacy()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v text;
begin
  if auth.uid() is null then raise exception 'Niste prijavljeni.'; end if;
  select value #>> '{}' into v from public.app_settings where key = 'privacy_version';
  update public.profiles set privacy_version = v, privacy_accepted_at = now() where id = auth.uid();
  return v;
end;
$$;

-- Čas sprejema določi baza, ne aplikacija.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 2. AI pomoč samo z izrecnim soglasjem (besedilo se obdela pri ponudniku v ZDA).
-- ---------------------------------------------------------------------------
alter table public.notification_prefs alter column ai_enabled set default false;
alter table public.notification_prefs add column ai_consent_at timestamptz;
update public.notification_prefs set ai_enabled = false where ai_consent_at is null;

create or replace function public.set_ai_consent()
returns trigger
language plpgsql
as $$
begin
  if new.ai_enabled then
    new.ai_consent_at := case
      when tg_op = 'UPDATE' and old.ai_enabled then old.ai_consent_at
      else now() end;
  else
    new.ai_consent_at := null;
  end if;
  return new;
end;
$$;

create trigger notification_prefs_ai_consent
  before insert or update on public.notification_prefs
  for each row execute function public.set_ai_consent();

-- Člani družine vidijo, kdo uporablja AI pomoč (preglednost med staršema).
create or replace function public.ai_members(p_family uuid)
returns setof uuid
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.can_read_private(p_family) then raise exception 'Ni dostopa.'; end if;
  return query
    select m.user_id from public.family_members m
      join public.notification_prefs p on p.user_id = m.user_id
     where m.family_id = p_family and m.role = 'parent' and p.ai_enabled and p.ai_consent_at is not null;
end;
$$;

-- Nov uporabnik: preizkus, sprejeta politika in (neobvezno) soglasje za AI iz obrazca za registracijo.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  days int;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  select (value #>> '{}')::int into days from public.app_settings where key = 'trial_days';
  insert into public.profiles (id, display_name, email, privacy_version, privacy_accepted_at)
  values (
    new.id,
    coalesce(meta ->> 'display_name', ''),
    new.email,
    nullif(meta ->> 'privacy_version', ''),
    case when coalesce(meta ->> 'privacy_version', '') <> '' then now() end
  );
  insert into public.subscriptions (user_id, status, source, current_period_end)
  values (new.id, 'trialing', 'trial', now() + make_interval(days => coalesce(days, 14)));
  insert into public.notification_prefs (user_id, ai_enabled)
  values (new.id, coalesce(meta ->> 'ai_consent', '') = 'true');
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Obvestila vsaki 2 minuti: pg_cron pokliče funkcijo obvestila.
--    Naslov projekta in skrivnost sta v Supabase Vault; nastavi ju setup_obvestila().
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
end;
$$;

create or replace function public.vault_secret(p_name text)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  v text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_name;
  return v;
end;
$$;

-- Enkratna nastavitev (v SQL urejevalniku): select setup_obvestila('https://<ref>.supabase.co');
-- Skrivnost ustvari baza sama, zato je ni treba nikamor kopirati.
create or replace function public.setup_obvestila(p_project_url text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  existing uuid;
begin
  if to_regclass('vault.secrets') is null then raise exception 'Supabase Vault ni na voljo.'; end if;
  if p_project_url !~ '^https?://' then raise exception 'Vpišite naslov projekta, npr. https://abcd.supabase.co'; end if;

  execute 'select id from vault.secrets where name = $1' into existing using 'nestalong_project_url';
  if existing is null then
    execute 'select vault.create_secret($1, $2)' using rtrim(p_project_url, '/'), 'nestalong_project_url';
  else
    execute 'select vault.update_secret($1, $2)' using existing, rtrim(p_project_url, '/');
  end if;

  execute 'select id from vault.secrets where name = $1' into existing using 'nestalong_cron_secret';
  if existing is null then
    execute 'select vault.create_secret($1, $2)'
      using encode(extensions.gen_random_bytes(24), 'hex'), 'nestalong_cron_secret';
  end if;
  return 'Obvestila so nastavljena. Prvi zagon bo v 2 minutah.';
end;
$$;

-- Funkcija obvestila preveri skrivnost s tem klicem (service_role), če CRON_SECRET ni nastavljen.
create or replace function public.cron_secret_ok(p_secret text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select p_secret is not null and length(p_secret) >= 32 and p_secret = public.vault_secret('nestalong_cron_secret');
$$;

create or replace function public.run_obvestila()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  url text := public.vault_secret('nestalong_project_url');
  secret text := public.vault_secret('nestalong_cron_secret');
  request_id bigint;
begin
  if url is null or secret is null or to_regnamespace('net') is null then return null; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 30000)'
    into request_id
    using url || '/functions/v1/obvestila', '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret);
  return request_id;
end;
$$;

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('nestalong-obvestila', '*/2 * * * *', 'select public.run_obvestila()');
  end if;
end;
$$;

revoke execute on function public.vault_secret(text), public.setup_obvestila(text),
  public.cron_secret_ok(text), public.run_obvestila()
  from public, anon, authenticated;
grant execute on function public.cron_secret_ok(text) to service_role;
grant execute on function public.accept_privacy(), public.ai_members(uuid) to authenticated;
