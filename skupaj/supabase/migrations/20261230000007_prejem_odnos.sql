-- 1) Potrditev prejema vračila. Vračilo šteje v stanje šele, ko ga prejemnik potrdi,
--    ali samodejno po 7 dneh brez odgovora. Zapis vračila ostane nespremenljiv.
create table if not exists public.settlement_status (
  settlement_id uuid primary key references public.settlements (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  status text not null check (status in ('confirmed','disputed')),
  auto boolean not null default false,
  decided_by uuid references auth.users (id),
  decided_at timestamptz not null default now()
);
alter table public.settlement_status enable row level security;
create policy settlement_status_read on public.settlement_status for select to authenticated using (public.can_read_private(family_id));

-- Obstoječa vračila so potrjena, da se stanje med starši ne spremeni.
insert into public.settlement_status (settlement_id, family_id, status, auto, decided_at)
  select s.id, s.family_id, 'confirmed', true, s.created_at from public.settlements s
  on conflict do nothing;

-- Prejemnik potrdi ali označi, da denarja ni prejel. Spremeniti se da samo »ni prejeto« v »prejeto«.
create or replace function public.decide_settlement(p_id uuid, p_received boolean)
returns text language plpgsql security definer set search_path = public
as $$
declare
  s public.settlements;
  cur text;
begin
  select * into s from public.settlements where id = p_id;
  if s.id is null or s.to_user <> auth.uid() then raise exception 'To vračilo potrdi samo tisti, ki ga prejme.'; end if;
  if not public.can_write(s.family_id) then raise exception 'Potrditev zahteva aktivno naročnino.'; end if;
  select status into cur from public.settlement_status where settlement_id = p_id;
  if cur = 'confirmed' then raise exception 'Vračilo je že potrjeno.'; end if;
  insert into public.settlement_status (settlement_id, family_id, status, auto, decided_by, decided_at)
    values (p_id, s.family_id, case when p_received then 'confirmed' else 'disputed' end, false, auth.uid(), now())
    on conflict (settlement_id) do update set status = excluded.status, auto = false, decided_by = excluded.decided_by, decided_at = excluded.decided_at;
  perform public.notify(s.from_user, s.family_id, 'settlement',
    case when p_received then 'Vračilo je potrjeno' else 'Vračilo ni potrjeno' end,
    case when p_received then 'Prejem ' || to_char(s.amount_cents / 100.0, 'FM999G990D00') || ' € je potrjen.'
         else 'Prejemnik denarja še ni prejel. Preverite nakazilo in se dogovorita v sporočilih.' end,
    '/stroski', 'setdec:' || p_id || ':' || p_received::text);
  return case when p_received then 'confirmed' else 'disputed' end;
end;
$$;
revoke execute on function public.decide_settlement(uuid, boolean) from public, anon;
grant execute on function public.decide_settlement(uuid, boolean) to authenticated;

-- Obvestilo prejemniku ob novem vračilu.
create or replace function public.on_settlement_notify()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform public.notify(new.to_user, new.family_id, 'settlement', 'Potrdite prejem vračila',
    public.member_label(new.family_id, new.from_user) || ' je zabeležil(a) vračilo ' || to_char(new.amount_cents / 100.0, 'FM999G990D00') || ' €. Ko denar prejmete, kliknite »Prejeto«.',
    '/stroski', 'set:' || new.id);
  return null;
end;
$$;
drop trigger if exists on_settlement_notify on public.settlements;
create trigger on_settlement_notify after insert on public.settlements for each row execute function public.on_settlement_notify();
revoke execute on function public.on_settlement_notify() from public, anon, authenticated;

-- Samodejna potrditev po 7 dneh brez odgovora. Sporno vračilo ostane sporno.
create or replace function public.auto_confirm_settlements(p_now timestamptz default now())
returns int language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  insert into public.settlement_status (settlement_id, family_id, status, auto, decided_at)
    select s.id, s.family_id, 'confirmed', true, p_now from public.settlements s
     where s.created_at < p_now - interval '7 days'
       and not exists (select 1 from public.settlement_status x where x.settlement_id = s.id)
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.auto_confirm_settlements(timestamptz) from public, anon, authenticated;
grant execute on function public.auto_confirm_settlements(timestamptz) to service_role;

-- 2) Kako se starš vidi v odnosu. Zasebno: vsak starš vidi samo svoj odgovor.
alter table public.notification_prefs
  add column if not exists odnos text check (odnos in ('sodelujeva','tezko','razhod')),
  add column if not exists preveri_ton boolean not null default true;
