-- Razdelitev po dogovoru: poljuben odstotek ali točen znesek, ki ga krije drugi starš.
alter table public.expenses
  add column if not exists other_share_cents int check (other_share_cents is null or other_share_cents >= 0);
alter table public.expenses drop constraint if exists expenses_other_share_le_amount;
alter table public.expenses add constraint expenses_other_share_le_amount
  check (other_share_cents is null or other_share_cents <= amount_cents);

-- Dogovorjeni delež, ki ga starš običajno plača sam (zasebna privzeta vrednost za nov strošek).
alter table public.notification_prefs
  add column if not exists moj_delez smallint not null default 50 check (moj_delez between 0 and 100);
