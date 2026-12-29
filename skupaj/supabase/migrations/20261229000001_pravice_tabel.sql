-- Novi projekti Supabase (od leta 2026) tabelam, ki jih ustvari vloga postgres,
-- ne dodelijo več samodejno pravic SELECT, INSERT, UPDATE in DELETE za vloge API.
-- Brez tega prijavljen starš ne vidi ničesar. Kdo kaj sme, še vedno določajo pravila RLS.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
-- Neprijavljen obiskovalec bere samo javne nastavitve (pravilo settings_read).
grant select on public.app_settings to anon;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

-- Ponovno uveljavi omejitve stolpcev iz prejšnjih migracij: splošni GRANT zgoraj bi jih sicer razveljavil
-- (na primer opazovalec bi si sam spremenil vlogo v starša).
revoke update on public.family_members from public, anon, authenticated;
grant update (label) on public.family_members to authenticated;
revoke update on public.profiles from public, anon, authenticated;
grant update (display_name) on public.profiles to authenticated;
revoke insert, update, delete on public.notifications from public, anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke insert, update, delete on public.ai_usage, public.message_insights from public, anon, authenticated;
