-- Zaslon Danes se osveži v živo, ko se spremeni kaj, kar čaka na uporabnika.
-- Realtime upošteva pravila RLS, zato vsak dobi le spremembe, ki jih sme videti.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach t in array array['swap_requests','expenses','settlements','settlement_status','expense_agreements','notifications',
                           'custody_overrides','custody_schedules','events','event_attendance','recurring_activities','activity_drivers'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
