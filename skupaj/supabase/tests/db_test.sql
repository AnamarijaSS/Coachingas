-- Testi pravil dostopa, nespremenljivosti in naročnin.
\set QUIET on

create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'TEST NI USPEL: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

-- Pričakovana napaka: stavek mora pasti.
create function pg_temp.fails(stmt text, msg text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute stmt;
    get diagnostics n = row_count;
    if n = 0 then
      raise notice 'ok (0 vrstic): %', msg;
      return;
    end if;
  exception when others then
    raise notice 'ok (zavrnjeno): % [%]', msg, sqlerrm;
    return;
  end;
  raise exception 'TEST NI USPEL (stavek bi moral pasti): %', msg;
end $$;

create function pg_temp.uid(mail text) returns uuid language sql security definer as $$ select id from auth.users where email = mail $$;

create function pg_temp.login(mail text) returns void language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce((select id::text from auth.users where email = mail), ''), false);
end $$;

-- Uporabniki: mama, oče, babica, coach, tujec.
insert into auth.users (email, raw_user_meta_data) values
  ('mama@test.si', '{"display_name":"Ana"}'),
  ('oce@test.si', '{"display_name":"Marko"}'),
  ('babica@test.si', '{}'),
  ('coach@test.si', '{}'),
  ('tujec@test.si', '{}');

select pg_temp.ok((select count(*) = 5 from public.subscriptions where status = 'trialing'), 'nov uporabnik dobi preizkusno obdobje');
select pg_temp.ok((select current_period_end > now() + interval '13 days' from public.subscriptions where user_id = pg_temp.uid('mama@test.si')), 'preizkus traja 14 dni');

-- Mama ustvari družino in povabi.
select pg_temp.login('mama@test.si');
set role authenticated;
select (public.create_family('Novak', 'Mama')).id as fam \gset
insert into public.invitations (family_id, role, label, created_by, code) values
  (:'fam', 'parent', 'Oče', auth.uid(), 'INVOCE01'),
  (:'fam', 'caregiver', 'Babica', auth.uid(), 'INVBAB01'),
  (:'fam', 'observer', 'Coach', auth.uid(), 'INVCOA01');
insert into public.children (family_id, name, institution_type) values (:'fam', 'Lana', 'school'), (:'fam', 'Tim', 'kindergarten');
select id as lana from public.children where name = 'Lana' \gset
insert into public.child_health (child_id, family_id, allergies) values (:'lana', :'fam', 'arašidi');
reset role;

select pg_temp.login('oce@test.si');      set role authenticated; select public.accept_invitation('invoce01'); reset role;
select pg_temp.login('babica@test.si');   set role authenticated; select public.accept_invitation('INVBAB01'); reset role;
select pg_temp.login('coach@test.si');    set role authenticated; select public.accept_invitation('INVCOA01'); reset role;

select pg_temp.login('tujec@test.si');
set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.children), 'tujec ne vidi otrok');
select pg_temp.ok((select count(*) = 0 from public.families), 'tujec ne vidi družine');
select pg_temp.fails($$select public.accept_invitation('INVOCE01')$$, 'povabila ni mogoče uporabiti dvakrat');
reset role;

-- Oče piše, babica bere samo koledar in otroke.
select pg_temp.login('oce@test.si');
set role authenticated;
select pg_temp.ok((select count(*) = 2 from public.children), 'oče vidi oba otroka');
select pg_temp.ok((select allergies = 'arašidi' from public.child_health), 'oče vidi zdravstvene podatke');
insert into public.messages (family_id, topic, body) values (:'fam', 'health', 'Tim je kašljal, sirup ob 21.00.');
reset role;

select pg_temp.login('mama@test.si');
set role authenticated;
insert into public.messages (family_id, body) values (:'fam', 'Hvala, v sredo greva k pediatru.');
select pg_temp.ok((select count(*) = 2 from public.messages), 'mama vidi sporočila');
select pg_temp.ok((select seq = 2 and prev_hash = (select hash from public.messages where seq = 1) from public.messages where seq = 2), 'sporočila so povezana v verigo');
select pg_temp.ok(public.verify_message_chain(:'fam') is null, 'veriga sporočil je nepoškodovana');
select public.mark_read(array_agg(id)) from public.messages;
select pg_temp.ok((select count(*) = 1 from public.message_reads), 'branje se zabeleži samo za tuja sporočila');
select pg_temp.fails($$update public.messages set body = 'spremenjeno'$$, 'sporočila ni mogoče urediti');
select pg_temp.fails($$delete from public.messages$$, 'sporočila ni mogoče izbrisati');
select pg_temp.fails(format($$insert into public.messages (family_id, sender_id, body) values (%L, %L, 'lažno')$$, :'fam', pg_temp.uid('oce@test.si')), 'ni mogoče pisati v imenu drugega starša');
reset role;

-- Tudi administrator baze sporočila ne more neopazno spremeniti.
select pg_temp.fails($$update public.messages set body = 'x'$$, 'tudi lastnik baze ne more urejati sporočil');
alter table public.messages disable trigger messages_immutable;
update public.messages set body = 'ponaredek' where seq = 1;
alter table public.messages enable trigger messages_immutable;
select pg_temp.login('mama@test.si');
set role authenticated;
select pg_temp.ok(public.verify_message_chain(:'fam') = 1, 'preverjanje odkrije ponarejeno sporočilo');
reset role;

select pg_temp.login('babica@test.si');
set role authenticated;
select pg_temp.ok((select count(*) = 2 from public.children), 'babica vidi otroke');
select pg_temp.ok((select count(*) = 0 from public.messages), 'babica ne vidi sporočil');
select pg_temp.ok((select count(*) = 0 from public.expenses), 'babica ne vidi stroškov');
select pg_temp.fails(format($$insert into public.events (family_id, title, starts_at) values (%L, 'x', now())$$, :'fam'), 'babica ne more vnašati dogodkov');
reset role;

select pg_temp.login('coach@test.si');
set role authenticated;
select pg_temp.ok((select count(*) = 2 from public.messages), 'coach vidi sporočila');
select pg_temp.fails(format($$insert into public.messages (family_id, body) values (%L, 'nasvet')$$, :'fam'), 'coach ne more pisati sporočil');
select pg_temp.fails($$update public.family_members set role = 'parent' where user_id = auth.uid()$$, 'coach si ne more sam dodeliti vloge starša');
select pg_temp.ok((select role = 'observer' from public.family_members where user_id = auth.uid()), 'coach ostane opazovalec');
reset role;

-- Stroški: potrdi samo drugi starš, po odločitvi so nespremenljivi.
select pg_temp.login('mama@test.si');
set role authenticated;
insert into public.expenses (family_id, description, amount_cents) values (:'fam', 'Zimska bunda', 8990) returning id as exp \gset
select pg_temp.fails(format($$select public.decide_expense(%L, true)$$, :'exp'), 'lastnega stroška ni mogoče potrditi');
select pg_temp.fails(format($$update public.expenses set amount_cents = 1 where id = %L$$, :'exp'), 'stroška ni mogoče neposredno spremeniti');
reset role;
select pg_temp.login('oce@test.si');
set role authenticated;
select (public.decide_expense(:'exp', true)).status as st \gset
select pg_temp.ok(:'st' = 'approved', 'oče potrdi strošek');
select pg_temp.fails(format($$select public.decide_expense(%L, false)$$, :'exp'), 'o strošku ni mogoče odločiti dvakrat');
reset role;
select pg_temp.login('mama@test.si');
set role authenticated;
select pg_temp.fails(format($$delete from public.expenses where id = %L$$, :'exp'), 'potrjenega stroška ni mogoče izbrisati');
reset role;

-- Zamenjava dni.
select pg_temp.login('oce@test.si');
set role authenticated;
insert into public.swap_requests (family_id, days, to_parent, return_days, note)
values (:'fam', array['2026-12-19','2026-12-20']::date[], auth.uid(), array['2026-12-27']::date[], 'obisk babice')
returning id as swap \gset
select pg_temp.fails(format($$select public.decide_swap(%L, true)$$, :'swap'), 'o lastni prošnji ni mogoče odločiti');
select pg_temp.fails(format($$insert into public.custody_overrides (family_id, day, parent_id) values (%L, '2026-12-24', auth.uid())$$, :'fam'), 'dneva ni mogoče prepisati mimo prošnje');
select pg_temp.fails(format($$insert into public.expenses (family_id, description, amount_cents, decided_by) values (%L, 'x', 100, auth.uid())$$, :'fam'), 'strošek ne more biti vnesen kot že odločen');
reset role;
select pg_temp.login('mama@test.si');
set role authenticated;
select public.decide_swap(:'swap', true);
select pg_temp.ok((select count(*) = 3 from public.custody_overrides), 'sprejeta zamenjava zapiše 3 dni');
select pg_temp.ok((select parent_id = pg_temp.uid('mama@test.si') from public.custody_overrides where day = '2026-12-27'), 'povratni dan je pri mami');
reset role;

-- Dnevnik sprememb.
select pg_temp.ok((select count(*) >= 5 from public.activity_log where family_id = :'fam'), 'spremembe so zabeležene v dnevniku');

-- Naročnina potekla: samo branje.
update public.subscriptions set status = 'expired', current_period_end = now() - interval '1 day' where user_id = pg_temp.uid('mama@test.si');
select pg_temp.login('mama@test.si');
set role authenticated;
select pg_temp.fails(format($$insert into public.messages (family_id, body) values (%L, 'brez naročnine')$$, :'fam'), 'brez naročnine ni pisanja');
select pg_temp.ok((select count(*) = 2 from public.messages), 'brez naročnine branje ostane');
select pg_temp.fails($$update public.subscriptions set status = 'active'$$, 'uporabnik si ne more sam vklopiti naročnine');
reset role;
select pg_temp.ok((select status = 'expired' from public.subscriptions where user_id = pg_temp.uid('mama@test.si')), 'naročnina ostane potekla');

-- Darilna koda.
insert into public.promo_codes (code, note, max_uses) values ('PILOT2027', 'pilotna družina', 1);
select pg_temp.login('mama@test.si');
set role authenticated;
select (public.redeem_code('pilot2027')).status as st \gset
select pg_temp.ok(:'st' = 'comp', 'darilna koda omogoči brezplačen račun');
insert into public.messages (family_id, body) values (:'fam', 'Spet lahko pišem.');
select pg_temp.ok((select count(*) = 3 from public.messages), 'z darilno kodo pisanje deluje');
select pg_temp.fails($$select public.redeem_code('PILOT2027')$$, 'kode ni mogoče unovčiti dvakrat');
reset role;
select pg_temp.login('tujec@test.si');
set role authenticated;
select pg_temp.fails($$select public.redeem_code('PILOT2027')$$, 'porabljene kode ni mogoče unovčiti');
select pg_temp.fails($$select public.grant_comp('tujec@test.si')$$, 'uporabnik si ne more sam dodeliti brezplačnega računa');
reset role;

select public.grant_comp('tujec@test.si', 365, 'stranka coachinga');
select pg_temp.ok((select status = 'comp' and current_period_end > now() + interval '364 days' from public.subscriptions where user_id = pg_temp.uid('tujec@test.si')), 'administrator dodeli brezplačno leto');

-- ---------------------------------------------------------------------------
-- Obvestila, AI poraba in pregled
-- ---------------------------------------------------------------------------
select pg_temp.login('oce@test.si');
set role authenticated;
select pg_temp.ok((select count(*) > 0 from public.notifications where kind = 'message'), 'oče dobi obvestilo o mamínem sporočilu');
select pg_temp.ok((select bool_and(body not like '%lahko pišem%') from public.notifications), 'obvestilo ne razkrije vsebine sporočila');
select pg_temp.ok((select count(*) = 0 from public.notifications where user_id <> auth.uid()), 'vsak vidi samo svoja obvestila');
select pg_temp.fails($$insert into public.notifications (user_id, kind, title) values (auth.uid(), 'x', 'lažno')$$, 'obvestila ni mogoče ponarediti');
select pg_temp.fails($$update public.notifications set title = 'drugače'$$, 'besedila obvestila ni mogoče spremeniti');
update public.notifications set read_at = now() where kind = 'message';
select pg_temp.ok((select bool_and(read_at is not null) from public.notifications where kind = 'message'), 'obvestilo se označi kot prebrano');
select pg_temp.fails($$insert into public.ai_usage (user_id, task, model) values (auth.uid(), 'predlog', 'x')$$, 'porabe AI ni mogoče vpisati mimo strežnika');
select pg_temp.fails($$select public.generate_reminders()$$, 'opomnikov ne more sprožiti uporabnik');
select pg_temp.fails(format($$select public.parent_on(%L, current_date)$$, :'fam'), 'notranja funkcija urnika ni dostopna');
update public.notification_prefs set messages_mode = 'dnevno' where user_id = auth.uid();
select pg_temp.ok((select messages_mode = 'dnevno' from public.notification_prefs), 'starš nastavi dnevni povzetek sporočil');
select pg_temp.fails(format($$update public.notification_prefs set messages_mode = 'izklop' where user_id = %L$$, pg_temp.uid('mama@test.si')), 'nastavitev ni mogoče pisati za drugega');
reset role;

select pg_temp.login('babica@test.si');
set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.notifications where kind in ('message', 'expense')), 'babica ne dobi obvestil o sporočilih in stroških');
reset role;

-- Opomnik za predajo: 10. 3. 2027 so otroci pri mami, 11. 3. pri očetu.
insert into public.custody_schedules (family_id, pattern, start_date, cycle, created_by, created_at)
values (:'fam', 'test', '2027-03-10', array[pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si')], pg_temp.uid('mama@test.si'), now() + interval '1 minute');
select public.generate_reminders('2027-03-10 18:00 Europe/Ljubljana') as n1 \gset
select public.generate_reminders('2027-03-10 18:30 Europe/Ljubljana') as n2 \gset
select pg_temp.ok((select count(*) = 3 from public.notifications where kind = 'handover'), 'opomnik za predajo dobijo oba starša in babica');
select pg_temp.ok((select body = 'Otroci jutri pridejo k vam.' from public.notifications where kind = 'handover' and user_id = pg_temp.uid('oce@test.si')), 'oče dobi besedilo za prihod otrok');
select pg_temp.ok(:n2 = 0, 'ponovni zagon opomnikov ne podvaja');
select pg_temp.ok((select count(*) = 0 from public.notifications where kind = 'handover' and user_id = pg_temp.uid('coach@test.si')), 'coach ne dobi opomnika za predajo');
select public.generate_reminders('2027-03-11 10:00 Europe/Ljubljana') as n3 \gset
select pg_temp.ok((select count(*) = 3 from public.notifications where kind = 'handover'), 'pred 17. uro opomnika za predajo ni');

select pg_temp.login('mama@test.si');
set role authenticated;
select public.family_stats(:'fam') as stats \gset
select pg_temp.ok((:'stats'::jsonb ->> 'messages')::int = 3 and (:'stats'::jsonb ->> 'swaps_accepted')::int = 1, 'pregled pokaže zapis in dogovore');
select pg_temp.ok(not (:'stats'::jsonb ->> 'chain_ok')::boolean, 'pregled opozori na ponarejeno sporočilo iz zgornjega testa');
reset role;
select pg_temp.login('tujec@test.si');
set role authenticated;
select pg_temp.fails(format($$select public.family_stats(%L)$$, :'fam'), 'tujec ne vidi pregleda družine');
select pg_temp.fails(format($$select public.verify_message_chain(%L)$$, :'fam'), 'tujec ne more preverjati tuje verige');
reset role;
select pg_temp.login('oce@test.si'); set role authenticated;
insert into public.expenses (family_id, description, amount_cents) values (:'fam', 'Copati', 1990) returning id as exp2 \gset
reset role;
select pg_temp.login('tujec@test.si'); set role authenticated;
select pg_temp.fails(format($$select public.decide_expense(%L, true)$$, :'exp2'), 'tujec z naročnino ne more potrditi tujega stroška');
reset role;

-- ---------------------------------------------------------------------------
-- Soglasja: politika zasebnosti in AI pomoč
-- ---------------------------------------------------------------------------
insert into auth.users (email, raw_user_meta_data) values
  ('nova@test.si', '{"display_name":"Nova","privacy_version":"2026-12","ai_consent":true}'),
  ('brez@test.si', '{"display_name":"Brez","ai_consent":"morda"}');
select pg_temp.ok((select privacy_version = '2026-12' and privacy_accepted_at is not null from public.profiles where id = pg_temp.uid('nova@test.si')), 'ob registraciji se zapiše sprejeta politika in čas');
select pg_temp.ok((select ai_enabled and ai_consent_at is not null from public.notification_prefs where user_id = pg_temp.uid('nova@test.si')), 'soglasje za AI iz registracije se zapiše s časom');
select pg_temp.ok((select privacy_version is null from public.profiles where id = pg_temp.uid('brez@test.si')), 'brez strinjanja politika ni sprejeta');
select pg_temp.ok((select not ai_enabled and ai_consent_at is null from public.notification_prefs where user_id = pg_temp.uid('brez@test.si')), 'AI je privzeto izklopljen, nejasna vrednost ne šteje za soglasje');

select pg_temp.login('brez@test.si');
set role authenticated;
select pg_temp.fails($$update public.profiles set privacy_version = '2026-12' where id = auth.uid()$$, 'sprejema politike ni mogoče vpisati mimo baze');
update public.profiles set display_name = 'Brez Novi' where id = auth.uid();
select pg_temp.ok((select display_name = 'Brez Novi' from public.profiles where id = auth.uid()), 'ime lahko uporabnik še vedno spremeni');
select public.accept_privacy();
select pg_temp.ok((select privacy_version = '2026-12' and privacy_accepted_at > now() - interval '1 minute' from public.profiles where id = auth.uid()), 'sprejem trenutne politike');
update public.notification_prefs set ai_enabled = true, ai_consent_at = '2020-01-01' where user_id = auth.uid();
select pg_temp.ok((select ai_consent_at > now() - interval '1 minute' from public.notification_prefs where user_id = auth.uid()), 'čas soglasja za AI določi baza, ne uporabnik');
update public.notification_prefs set ai_enabled = false where user_id = auth.uid();
select pg_temp.ok((select ai_consent_at is null from public.notification_prefs where user_id = auth.uid()), 'izklop AI prekliče soglasje');
select pg_temp.fails($$select public.run_obvestila()$$, 'uporabnik ne more sprožiti pošiljanja obvestil');
select pg_temp.fails($$select public.setup_obvestila('https://x.supabase.co')$$, 'uporabnik ne more nastaviti obvestil');
select pg_temp.fails($$select public.cron_secret_ok('x')$$, 'uporabnik ne more ugibati skrivnosti');
select pg_temp.fails(format($$select public.ai_members(%L)$$, :'fam'), 'tujec ne vidi, kdo v družini uporablja AI');
reset role;

select pg_temp.login('oce@test.si'); set role authenticated;
update public.notification_prefs set ai_enabled = true where user_id = auth.uid();
reset role;
select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.ok((select array_agg(x) = array[pg_temp.uid('oce@test.si')] from public.ai_members(:'fam') x), 'starš vidi, da drugi starš uporablja AI');
reset role;

set role service_role;
select pg_temp.ok(not public.cron_secret_ok('a'), 'brez skrivnosti v Vaultu se obvestila ne sprožijo');
reset role;
select pg_temp.ok(public.run_obvestila() is null, 'brez nastavitve načrtovano opravilo ne kliče ničesar');

-- ---------------------------------------------------------------------------
-- Paketi
-- ---------------------------------------------------------------------------
select pg_temp.ok((select plan = 'premium' from public.subscriptions where user_id = pg_temp.uid('nova@test.si')), 'preizkus začne s paketom premium');
select pg_temp.ok(public.plan_of(pg_temp.uid('nova@test.si')) = 'premium', 'paket velja med preizkusom');
insert into public.promo_codes (code, note, max_uses, plan) values ('OSNOVA01', 'test', 1, 'osnovni');
select pg_temp.login('brez@test.si'); set role authenticated;
select public.redeem_code('OSNOVA01');
select pg_temp.ok((select plan = 'osnovni' and status = 'comp' from public.subscriptions where user_id = auth.uid()), 'darilna koda dodeli paket, zapisan pri kodi');
select pg_temp.fails($$update public.subscriptions set plan = 'premium' where user_id = auth.uid()$$, 'uporabnik si ne more sam zvišati paketa');
select pg_temp.fails(format($$select public.sync_partner(auth.uid(), %L, 'active', 'premium', now() + interval '1 year')$$, pg_temp.uid('tujec@test.si')), 'uporabnik si ne more sam dodeliti kritja');
reset role;
select pg_temp.ok(public.plan_allows(pg_temp.uid('brez@test.si'), 'osnovni') and not public.plan_allows(pg_temp.uid('brez@test.si'), 'standard'), 'osnovni paket ne vključuje funkcij standarda');
update public.subscriptions set status = 'expired', current_period_end = now() - interval '1 day' where user_id = pg_temp.uid('brez@test.si');
select pg_temp.ok(public.plan_of(pg_temp.uid('brez@test.si')) is null and not public.plan_allows(pg_temp.uid('brez@test.si'), 'osnovni'), 'brez veljavne naročnine ni paketa');

-- ---------------------------------------------------------------------------
-- Način Manj stika
-- ---------------------------------------------------------------------------
update public.subscriptions set status = 'active', source = 'stripe', plan = 'standard', current_period_end = now() + interval '1 year'
 where user_id in (pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'));
select pg_temp.login('oce@test.si'); set role authenticated;
update public.notification_prefs set manj_stika = true, teme_obvezne = true, messages_mode = 'dnevno' where user_id = auth.uid();
select pg_temp.ok(not public.topic_required(:'fam'), 'starš v načinu Manj stika ne dobi omejitev zase');
reset role;

select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.ok(public.topic_required(:'fam'), 'drugi starš ve samo, da mora izbrati temo');
select pg_temp.ok((select count(*) = 0 from public.notification_prefs where manj_stika), 'drugi starš ne more prebrati, ali je vklopljen način Manj stika');
select pg_temp.fails(format($$insert into public.messages (family_id, body) values (%L, 'Kako si kaj?')$$, :'fam'), 'sporočilo brez teme ni dovoljeno, ko ima prejemnik Manj stika');
insert into public.messages (family_id, topic, body) values (:'fam', 'school', 'Roditeljski sestanek je v torek ob 17.00.') returning id as lc_msg \gset
reset role;

select pg_temp.login('oce@test.si'); set role authenticated;
select public.mark_read(array[:'lc_msg']::uuid[]);
select pg_temp.ok((select count(*) = 1 from public.message_reads where message_id = :'lc_msg'), 'starš v načinu Manj stika vidi svoj čas branja');
select pg_temp.ok((select bool_and(read_at is not null) from public.read_status(array[:'lc_msg']::uuid[])), 'bralec prek read_status vidi svoj čas');
insert into public.messages (family_id, body) values (:'fam', 'Hvala za obvestilo.');
select pg_temp.ok(true, 'starš v načinu Manj stika sam lahko piše brez teme');
reset role;

select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.message_reads where message_id = :'lc_msg'), 'drugi starš ne vidi, kdaj je bilo sporočilo prebrano');
select pg_temp.ok((select count(*) = 1 and bool_and(read_at is null) from public.read_status(array[:'lc_msg']::uuid[])), 'drugi starš vidi samo »prebrano«, brez časa');
reset role;
select pg_temp.login('coach@test.si'); set role authenticated;
select pg_temp.ok((select count(*) = 1 from public.message_reads where message_id = :'lc_msg'), 'strokovnjak vidi čas branja');
select pg_temp.ok((select bool_and(read_at is not null) from public.read_status(array[:'lc_msg']::uuid[])), 'strokovnjak prek read_status vidi točen čas');
reset role;
select pg_temp.login('tujec@test.si'); set role authenticated;
select pg_temp.fails(format($$select public.topic_required(%L)$$, :'fam'), 'tujec ne vidi nastavitev družine');
select pg_temp.ok((select count(*) = 0 from public.read_status(array[:'lc_msg']::uuid[])), 'tujec ne vidi stanja branja');
reset role;

-- »Teme obvezne« deluje tudi brez načina Manj stika, čas branja pa se skrije samo v njem.
select pg_temp.login('oce@test.si'); set role authenticated;
update public.notification_prefs set manj_stika = false, teme_obvezne = true where user_id = auth.uid();
reset role;
select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.ok(public.topic_required(:'fam'), 'samo »teme obvezne« zahteva temo tudi brez načina Manj stika');
select pg_temp.ok((select bool_and(read_at is not null) from public.read_status(array[:'lc_msg']::uuid[])), 'brez načina Manj stika drugi starš spet vidi čas branja');
reset role;
select pg_temp.login('oce@test.si'); set role authenticated;
update public.notification_prefs set teme_obvezne = false where user_id = auth.uid();
reset role;
select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.ok(not public.topic_required(:'fam'), 'brez obveznih tem in brez Manj stika tema ni zahtevana');
reset role;


-- ---------------------------------------------------------------------------
-- Plačilo za drugega starša
-- ---------------------------------------------------------------------------
select pg_temp.ok(public.partner_of(pg_temp.uid('mama@test.si'), :'fam') = pg_temp.uid('oce@test.si'), 'drugi starš v družini je najden');
select pg_temp.ok(public.partner_of(pg_temp.uid('coach@test.si'), :'fam') is null, 'opazovalec ne more plačati za starša');
select pg_temp.ok(public.partner_of(pg_temp.uid('tujec@test.si'), :'fam') is null, 'tujec ne more plačati za starša');
select pg_temp.ok(not public.sync_partner(pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'), 'active', 'premium', now() + interval '1 year'), 'lastne plačane naročnine drugega starša kritje ne prepiše');
update public.subscriptions set status = 'expired', source = 'trial', current_period_end = now() - interval '1 day' where user_id = pg_temp.uid('oce@test.si');
select pg_temp.ok(public.sync_partner(pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'), 'active', 'premium', now() + interval '1 year'), 'plačnik pokrije drugega starša');
select pg_temp.ok((select source = 'partner' and plan = 'premium' and covered_by = pg_temp.uid('mama@test.si') from public.subscriptions where user_id = pg_temp.uid('oce@test.si')), 'kritje zapiše paket in plačnika');
select pg_temp.ok(public.has_access(pg_temp.uid('oce@test.si')), 'pokriti starš lahko piše');
select pg_temp.ok(not public.sync_partner(pg_temp.uid('tujec@test.si'), pg_temp.uid('oce@test.si'), 'active', 'osnovni', now() + interval '1 year'), 'veljavnega kritja ne more prevzeti drug plačnik');
select pg_temp.ok(public.end_partner_cover(pg_temp.uid('mama@test.si')) = 1, 'ob preklicu plačnika se kritje konča');
select pg_temp.ok(not public.has_access(pg_temp.uid('oce@test.si')), 'po koncu kritja drugi starš bere, ne piše');
select public.grant_comp('oce@test.si', null, 'test', 'standard');
select pg_temp.ok(not public.sync_partner(pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'), 'active', 'premium', now() + interval '1 year'), 'brezplačnega računa kritje ne prepiše');

-- ---------------------------------------------------------------------------
-- Urnik velja od svojega začetka: prejšnji dnevi ostanejo po prejšnjem urniku
-- ---------------------------------------------------------------------------
delete from public.custody_overrides where family_id = :'fam';
delete from public.custody_schedules where family_id = :'fam';
insert into public.custody_schedules (family_id, pattern, start_date, cycle, created_by, created_at)
  values (:'fam', 'week', date '2030-01-07', array[pg_temp.uid('mama@test.si')]::uuid[], pg_temp.uid('mama@test.si'), now() - interval '1 day');
insert into public.custody_schedules (family_id, pattern, start_date, cycle, created_by, created_at)
  values (:'fam', 'visits', date '2030-02-04', array[pg_temp.uid('oce@test.si')]::uuid[], pg_temp.uid('mama@test.si'), now());
select pg_temp.ok(public.parent_on(:'fam', date '2030-01-01') is null, 'pred prvim urnikom ni urnika');
select pg_temp.ok(public.parent_on(:'fam', date '2030-01-20') = pg_temp.uid('mama@test.si'), 'pred začetkom novega urnika velja prejšnji urnik');
select pg_temp.ok(public.parent_on(:'fam', date '2030-02-10') = pg_temp.uid('oce@test.si'), 'od začetka novega urnika velja novi urnik');
select pg_temp.ok(public.k_label('Oče') = 'k očetu', 'oznaka Oče se pravilno sklanja');
select pg_temp.ok(public.k_label('Ana') = 'k drugemu staršu (Ana)', 'ime se ne sklanja napačno');

-- ---------------------------------------------------------------------------
-- Šolske obveznosti: priprava na test, prevoz na trening
-- ---------------------------------------------------------------------------
insert into public.events (family_id, title, category, subject, prep_days, starts_at, created_by)
  values (:'fam', 'Test', 'test', 'matematika', 3, timestamptz '2030-01-21 08:00 Europe/Ljubljana', pg_temp.uid('mama@test.si'));
select pg_temp.ok(public.generate_school_reminders(timestamptz '2030-01-17 09:00 Europe/Ljubljana') = 0, 'pred začetkom priprave ni opomnika');
select pg_temp.ok(public.generate_school_reminders(timestamptz '2030-01-18 09:00 Europe/Ljubljana') = 1, 'prvi dan priprave dobi opomnik starš, pri katerem je otrok');
select pg_temp.ok((select count(*) = 1 from public.notifications where kind = 'test_prep' and user_id = pg_temp.uid('mama@test.si')), 'opomnik za pripravo gre mami');
select pg_temp.ok(public.generate_school_reminders(timestamptz '2030-01-18 10:00 Europe/Ljubljana') = 0, 'opomnik za pripravo se ne ponovi');
insert into public.recurring_activities (family_id, title, weekdays, start_time, start_date, created_by)
  values (:'fam', 'trening', array[2]::smallint[], '17:00', date '2030-01-01', pg_temp.uid('mama@test.si'));
select pg_temp.ok(public.activity_driver((select id from public.recurring_activities where title = 'trening'), date '2030-01-22') = pg_temp.uid('mama@test.si'), 'brez dogovora pelje starš, pri katerem je otrok');
insert into public.activity_drivers (activity_id, family_id, day, driver_id, set_by)
  values ((select id from public.recurring_activities where title = 'trening'), :'fam', date '2030-01-22', pg_temp.uid('oce@test.si'), pg_temp.uid('mama@test.si'));
select pg_temp.ok(public.activity_driver((select id from public.recurring_activities where title = 'trening'), date '2030-01-22') = pg_temp.uid('oce@test.si'), 'dogovorjen prevoz ima prednost');
select pg_temp.ok(public.generate_school_reminders(timestamptz '2030-01-21 18:00 Europe/Ljubljana') = 1, 'večer pred treningom dobi opomnik tisti, ki pelje');
select pg_temp.ok((select count(*) = 1 from public.notifications where kind = 'activity' and title like 'Jutri%' and user_id = pg_temp.uid('oce@test.si')), 'opomnik za prevoz gre očetu');
update public.activity_drivers set driver_id = pg_temp.uid('oce@test.si'), set_by = pg_temp.uid('mama@test.si') where day = date '2030-01-22';
insert into public.activity_drivers (activity_id, family_id, day, driver_id, set_by)
  values ((select id from public.recurring_activities where title = 'trening'), :'fam', date '2030-01-29', pg_temp.uid('oce@test.si'), pg_temp.uid('mama@test.si'));
select pg_temp.ok((select count(*) = 2 from public.notifications where title like 'Prošnja za prevoz%' and user_id = pg_temp.uid('oce@test.si')), 'prošnja za prevoz obvesti drugega starša');

-- ---------------------------------------------------------------------------
-- Potrditev prejema vračila
-- ---------------------------------------------------------------------------
select pg_temp.login('mama@test.si'); set role authenticated;
insert into public.settlements (family_id, to_user, amount_cents) values (:'fam', pg_temp.uid('oce@test.si'), 2500);
reset role;
select pg_temp.ok((select count(*) = 1 from public.notifications where kind = 'settlement' and user_id = pg_temp.uid('oce@test.si')), 'prejemnik dobi prošnjo za potrditev prejema');
select pg_temp.ok(not exists (select 1 from public.settlement_status x join public.settlements s on s.id = x.settlement_id where s.amount_cents = 2500), 'novo vračilo čaka na potrditev');
select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.fails($$ select public.decide_settlement((select id from public.settlements where amount_cents = 2500), true) $$, 'plačnik ne more sam potrditi prejema');
reset role;
select pg_temp.login('oce@test.si'); set role authenticated;
select pg_temp.ok(public.decide_settlement((select id from public.settlements where amount_cents = 2500), false) = 'disputed', 'prejemnik lahko označi, da denarja ni prejel');
select pg_temp.ok(public.decide_settlement((select id from public.settlements where amount_cents = 2500), true) = 'confirmed', 'kasneje lahko prejem potrdi');
select pg_temp.fails($$ select public.decide_settlement((select id from public.settlements where amount_cents = 2500), false) $$, 'potrjenega prejema ni mogoče preklicati');
reset role;
insert into public.settlements (family_id, from_user, to_user, amount_cents, created_at) values (:'fam', pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'), 1700, now() - interval '8 days');
select pg_temp.ok(public.auto_confirm_settlements() = 1, 'po 7 dneh brez odgovora se prejem potrdi samodejno');
select pg_temp.ok((select auto from public.settlement_status x join public.settlements s on s.id = x.settlement_id where s.amount_cents = 1700), 'samodejna potrditev je označena');

-- ---------------------------------------------------------------------------
-- Razdelitev po dogovoru
-- ---------------------------------------------------------------------------
select pg_temp.fails($$ insert into public.expenses (family_id, paid_by, description, amount_cents, other_share_cents) values ((select id from public.families limit 1), (select id from auth.users where email = 'mama@test.si'), 'x', 1000, 1200) $$, 'drugi starš ne more kriti več od zneska');

-- ---------------------------------------------------------------------------
-- Skupni dogovor o razdelitvi
-- ---------------------------------------------------------------------------
select pg_temp.ok(public.valid_shares('{"default":60,"health":70}'), 'veljaven dogovor');
select pg_temp.ok(not public.valid_shares('{"health":70}'), 'dogovor brez privzetega deleža ni veljaven');
select pg_temp.ok(not public.valid_shares('{"default":120}'), 'delež nad 100 ni veljaven');
select pg_temp.ok(not public.valid_shares('{"default":50,"avto":10}'), 'neznana kategorija ni veljavna');
select pg_temp.login('mama@test.si'); set role authenticated;
insert into public.expense_agreements (family_id, shares) values (:'fam', '{"default":60,"health":70}');
select pg_temp.fails($$ select public.decide_agreement((select id from public.expense_agreements where status = 'pending'), true) $$, 'predlagatelj ne more sam potrditi dogovora');
reset role;
select pg_temp.ok((select count(*) = 1 from public.notifications where kind = 'agreement' and user_id = pg_temp.uid('oce@test.si')), 'drugi starš dobi predlog dogovora');
select pg_temp.login('oce@test.si'); set role authenticated;
select pg_temp.ok(public.decide_agreement((select id from public.expense_agreements where status = 'pending'), true) = 'accepted', 'drugi starš potrdi dogovor');
reset role;
select pg_temp.ok((select count(*) = 1 from public.notifications where kind = 'agreement' and user_id = pg_temp.uid('mama@test.si')), 'predlagatelj izve za potrditev');

-- ---------------------------------------------------------------------------
-- Opomnik za dogodke iz koledarja
-- ---------------------------------------------------------------------------
insert into public.events (family_id, title, category, starts_at, created_by)
  values (:'fam', 'Zobozdravnik', 'health', timestamptz '2030-01-15 15:30 Europe/Ljubljana', pg_temp.uid('mama@test.si')),
         (:'fam', 'Božični nastop', 'performance', timestamptz '2030-01-15 18:00 Europe/Ljubljana', pg_temp.uid('mama@test.si'));
select pg_temp.ok(public.generate_event_reminders(timestamptz '2030-01-14 12:00 Europe/Ljubljana') = 0, 'opomnik za dogodek ne pride pred 17. uro');
select pg_temp.ok(public.generate_event_reminders(timestamptz '2030-01-14 18:00 Europe/Ljubljana') = 3, 'zdravje staršu pri katerem je otrok, nastop obema');
select pg_temp.ok((select title = 'Jutri ob 15.30: zdravniški termin' from public.notifications where dedupe_key like 'event:%' and user_id = pg_temp.uid('mama@test.si') and body like 'Zobozdravnik%'), 'pri zdravju naslov brez podrobnosti');
select pg_temp.ok(public.generate_event_reminders(timestamptz '2030-01-14 19:00 Europe/Ljubljana') = 0, 'opomnik za dogodek se ne ponovi');

-- ---------------------------------------------------------------------------
-- Naročnina na koledar
-- ---------------------------------------------------------------------------
select pg_temp.login('mama@test.si'); set role authenticated;
select pg_temp.ok(length(public.calendar_feed_token(:'fam')) = 64, 'starš dobi skrivno povezavo do koledarja');
select pg_temp.ok(public.calendar_feed_token(:'fam') = public.calendar_feed_token(:'fam'), 'povezava ostane ista');
create temp table t_old as select public.calendar_feed_token(:'fam') t;
select pg_temp.ok(public.calendar_feed_token(:'fam', true) <> (select t from t_old), 'nova povezava zamenja staro');
select pg_temp.ok((select count(*) = 1 from public.calendar_feeds), 'starš vidi samo svojo povezavo');
reset role;
select pg_temp.ok((select count(*) = 3 from public.custody_days(:'fam', date '2030-01-20', date '2030-01-22')), 'dnevi bivanja za koledar');
select pg_temp.ok(has_function_privilege('service_role', 'public.generate_event_reminders(timestamptz)', 'execute'), 'strežnik sme klicati opomnik za dogodke');
select pg_temp.ok(has_function_privilege('service_role', 'public.custody_days(uuid, date, date)', 'execute'), 'strežnik sme brati dneve bivanja');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.custody_days(uuid, date, date)', 'execute'), 'uporabnik ne more brati dni bivanja tuje družine');

-- ---------------------------------------------------------------------------
-- Dejavnosti: urejanje in odpoved termina
-- ---------------------------------------------------------------------------
insert into public.recurring_activities (family_id, title, weekdays, start_time, start_date, created_by)
  values (:'fam', 'klavir', array[3]::smallint[], '16:00', current_date, pg_temp.uid('mama@test.si'));
select pg_temp.login('mama@test.si');
set role authenticated;
update public.recurring_activities set cancelled_days = array[current_date + 7] where title = 'klavir';
reset role;
select pg_temp.ok((select count(*) = 1 from public.notifications where title like 'Odpovedano: klavir%' and user_id = pg_temp.uid('oce@test.si')), 'oče izve za odpovedan termin');
select pg_temp.ok((select count(*) = 1 from public.notifications where title like 'Odpovedano: klavir%' and user_id = pg_temp.uid('babica@test.si')), 'babica izve za odpovedan termin');
select pg_temp.ok((select count(*) = 0 from public.notifications where title like 'Odpovedano: klavir%' and user_id = pg_temp.uid('mama@test.si')), 'kdor odpove, ne dobi obvestila');
select pg_temp.ok((select count(*) = 0 from public.notifications where title like 'Odpovedano: klavir%' and user_id = pg_temp.uid('coach@test.si')), 'strokovnjak ne dobi obvestila o dejavnosti');
select pg_temp.ok(public.activity_driver((select id from public.recurring_activities where title = 'klavir'), current_date + 7) is null, 'na odpovedan dan nihče ne pelje');
select pg_temp.login('mama@test.si');
set role authenticated;
update public.recurring_activities set start_time = '16:30' where title = 'klavir';
reset role;
select pg_temp.ok((select count(*) = 1 from public.notifications where title = 'Spremenjeno: klavir' and user_id = pg_temp.uid('oce@test.si')), 'oče izve za spremenjen čas');
select pg_temp.login('babica@test.si');
set role authenticated;
update public.recurring_activities set cancelled_days = '{}' where title = 'klavir';
reset role;
select pg_temp.ok((select cardinality(cancelled_days) = 1 from public.recurring_activities where title = 'klavir'), 'babica dejavnosti ne more spreminjati');

-- Stalni voznik pri dejavnosti
insert into public.recurring_activities (family_id, title, weekdays, start_time, start_date, created_by, default_driver)
  values (:'fam', 'plavanje', array[2]::smallint[], '18:00', date '2030-01-01', pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'));
select pg_temp.ok(public.activity_driver((select id from public.recurring_activities where title = 'plavanje'), date '2030-01-22') = pg_temp.uid('oce@test.si'), 'stalni voznik pelje, tudi ko je otrok pri mami');
insert into public.activity_drivers (activity_id, family_id, day, driver_id, set_by)
  values ((select id from public.recurring_activities where title = 'plavanje'), :'fam', date '2030-01-29', pg_temp.uid('mama@test.si'), pg_temp.uid('oce@test.si'));
select pg_temp.ok(public.activity_driver((select id from public.recurring_activities where title = 'plavanje'), date '2030-01-29') = pg_temp.uid('mama@test.si'), 'dogovor za posamezen termin ima prednost pred stalnim voznikom');

-- Izbris računa: nespremenljiv zapis ostane, razen ko strežnik izbriše družino brez drugih članov.
select pg_temp.fails($$delete from public.messages where family_id = (select id from public.families limit 1)$$, 'sporočil brez purge ni mogoče brisati');
select pg_temp.fails(format('select public.purge_family(%L::uuid, %L::uuid)', :'fam', pg_temp.uid('mama@test.si')), 'družine z drugimi člani ni mogoče izbrisati');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.purge_family(uuid, uuid)', 'execute'), 'prijavljen uporabnik ne more klicati purge_family');
select pg_temp.ok(current_setting('nestalong.purge', true) is distinct from 'on', 'zastavica purge ni vklopljena po testih');
