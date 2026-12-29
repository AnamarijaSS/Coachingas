-- E-poštna obvestila: privzeto en povzetek na dan, ali takoj, ali izklopljeno.
-- Opomniki o preizkusu in naročnini gredo po e-pošti vedno, ker zadevajo denar.
alter table public.notification_prefs
  add column email_mode text not null default 'dnevno' check (email_mode in ('takoj', 'dnevno', 'izklop')),
  add column email_digest_on date;
alter table public.notifications add column email_sent_at timestamptz;
create index on public.notifications (created_at) where email_sent_at is null;
-- Že obstoječih obvestil ne pošiljamo za nazaj.
update public.notifications set email_sent_at = now() where email_sent_at is null;
