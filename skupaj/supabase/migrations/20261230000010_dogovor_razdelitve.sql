-- Skupni dogovor o razdelitvi stroškov. En starš predlaga, drugi potrdi.
-- shares: delež predlagatelja v odstotkih, privzeto ("default") in po kategorijah stroškov.
create or replace function public.valid_shares(p jsonb)
returns boolean language sql immutable set search_path = public
as $$
  select jsonb_typeof(p) = 'object'
     and p ? 'default'
     and not exists (
       select 1 from jsonb_each(p) e
        where e.key not in ('default','health','school','clothes','activities','food','other')
           or jsonb_typeof(e.value) <> 'number'
           or (e.value)::numeric not between 0 and 100
           or (e.value)::numeric <> trunc((e.value)::numeric));
$$;

create table if not exists public.expense_agreements (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  proposed_by uuid not null default auth.uid() references auth.users (id),
  shares jsonb not null check (public.valid_shares(shares)),
  note text not null default '' check (length(note) <= 300),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','withdrawn')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists expense_agreements_one_pending on public.expense_agreements (family_id) where status = 'pending';
alter table public.expense_agreements enable row level security;
create policy expense_agreements_read on public.expense_agreements for select to authenticated using (public.can_read_private(family_id));
create policy expense_agreements_insert on public.expense_agreements for insert to authenticated
  with check (public.can_write(family_id) and proposed_by = auth.uid() and status = 'pending' and decided_by is null and decided_at is null
    and public.member_role_of(family_id) = 'parent');
create trigger log_expense_agreements after insert or update on public.expense_agreements for each row execute function public.log_activity();

-- Odločitev: samo drugi starš. Predlagatelj lahko svoj predlog umakne.
create or replace function public.decide_agreement(p_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public
as $$
declare a public.expense_agreements;
begin
  select * into a from public.expense_agreements where id = p_id for update;
  if a.id is null or a.status <> 'pending' then raise exception 'Ta predlog ni več odprt.'; end if;
  if a.proposed_by = auth.uid() then
    if p_accept then raise exception 'Svojega predloga ne morete potrditi sami.'; end if;
    update public.expense_agreements set status = 'withdrawn', decided_by = auth.uid(), decided_at = now() where id = p_id;
    return 'withdrawn';
  end if;
  if public.member_role_of(a.family_id) is distinct from 'parent' or not public.can_write(a.family_id) then
    raise exception 'O dogovoru odloča drugi starš z aktivno naročnino.';
  end if;
  update public.expense_agreements
     set status = case when p_accept then 'accepted' else 'rejected' end, decided_by = auth.uid(), decided_at = now()
   where id = p_id;
  perform public.notify(a.proposed_by, a.family_id, 'agreement',
    case when p_accept then 'Dogovor o razdelitvi stroškov je potrjen' else 'Dogovor o razdelitvi ni sprejet' end,
    case when p_accept then 'Od zdaj se nov strošek razdeli po dogovoru.' else 'Pogovorita se in predlagajte novega.' end,
    '/stroski', 'agrdec:' || p_id);
  return case when p_accept then 'accepted' else 'rejected' end;
end;
$$;
revoke execute on function public.decide_agreement(uuid, boolean) from public, anon;
grant execute on function public.decide_agreement(uuid, boolean) to authenticated;

create or replace function public.on_agreement_notify()
returns trigger language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  for r in select user_id from public.family_members where family_id = new.family_id and role = 'parent' and user_id <> new.proposed_by loop
    perform public.notify(r.user_id, new.family_id, 'agreement', 'Predlog dogovora o razdelitvi stroškov',
      public.member_label(new.family_id, new.proposed_by) || ' predlaga, kako si delita stroške. Preglejte in potrdite ali predlagajte drugače.',
      '/stroski', 'agr:' || new.id || ':' || r.user_id);
  end loop;
  return null;
end;
$$;
drop trigger if exists on_agreement_notify on public.expense_agreements;
create trigger on_agreement_notify after insert on public.expense_agreements for each row execute function public.on_agreement_notify();
revoke execute on function public.on_agreement_notify() from public, anon, authenticated;
