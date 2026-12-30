-- Naročnina na koledar (iCal): vsak član družine ima svojo skrivno povezavo.
-- Povezavo lahko kadar koli zamenja; stara takoj preneha delovati.
create table if not exists public.calendar_feeds (
  user_id uuid not null references auth.users (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') ,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  primary key (user_id, family_id)
);
alter table public.calendar_feeds enable row level security;
create policy calendar_feeds_own on public.calendar_feeds for select to authenticated using (user_id = auth.uid());
create policy calendar_feeds_delete on public.calendar_feeds for delete to authenticated using (user_id = auth.uid());

-- Vrne obstoječo povezavo ali ustvari novo. p_new = true zamenja povezavo.
create or replace function public.calendar_feed_token(p_family uuid, p_new boolean default false)
returns text language plpgsql security definer set search_path = public, extensions
as $$
declare t text;
begin
  if not exists (select 1 from public.family_members where family_id = p_family and user_id = auth.uid()) then
    raise exception 'Niste član te družine.';
  end if;
  if p_new then delete from public.calendar_feeds where user_id = auth.uid() and family_id = p_family; end if;
  insert into public.calendar_feeds (user_id, family_id) values (auth.uid(), p_family)
    on conflict (user_id, family_id) do nothing;
  select token into t from public.calendar_feeds where user_id = auth.uid() and family_id = p_family;
  return t;
end;
$$;
revoke execute on function public.calendar_feed_token(uuid, boolean) from public, anon;
grant execute on function public.calendar_feed_token(uuid, boolean) to authenticated;

-- Pri kom so otroci po dnevih (za strežnik, ki pripravi koledar).
create or replace function public.custody_days(p_family uuid, p_from date, p_to date)
returns table (day date, parent uuid) language sql stable security definer set search_path = public
as $$
  select d::date, public.parent_on(p_family, d::date)
    from generate_series(p_from, p_to, interval '1 day') d;
$$;
revoke execute on function public.custody_days(uuid, date, date) from public, anon, authenticated;
grant execute on function public.custody_days(uuid, date, date) to service_role;
