# Nestalong

Aplikacija za sostarševstvo za iOS, Android in splet. Ena koda (Expo, React Native), zaledje Supabase v EU, plačila prek Stripa.

Funkcije:

- **Koledar bivanja**: vzorci urnikov (teden/teden, 2-2-3, 2-2-5-5, vsak drugi vikend), slovenski prazniki, prošnje za zamenjavo dni, ki jih drugi starš sprejme ali zavrne, dogodki.
- **Sporočila z zapisom**: sporočil ni mogoče urediti ali izbrisati, tudi administrator jih ne more neopazno spremeniti (veriga kontrolnih vsot SHA-256), čas branja, opozorilo na ton, izvoz v PDF.
- **Stroški**: vnos s fotografijo računa, delitev po odstotkih, potrjevanje drugega starša, stanje in poravnave.
- **Kartoteka otrok**: zdravje, zdravila, šola ali vrtec, velikosti, seznam za menjavo, dnevnik sprememb.
- **Vloge**: starš (piše, plača), drug skrbnik (varuška, sorodnik: vidi koledar in otroke), strokovnjak (coach, mediator: vse samo bere).
- **Danes**: kdo ima otroke danes, naslednja predaja, kaj čaka na vas, obvestila, prvi koraki za nove družine in pregled skupnega zapisa.
- **AI pomoč** (vključena v naročnino, neobvezna, samo s soglasjem): mirnejša različica osnutka po metodi BIFF, bistvo prejetega sporočila (izvirnik ostane viden), branje računa s fotografije, obvestilo vrtca ali šole v koledar. AI samo predlaga; pošlje, shrani ali doda vedno starš.
- **Obvestila**: nova sporočila, prošnje, stroški, predaja jutri, odprte zadeve po 3 oz. 7 dneh, konec preizkusa, podaljšanje naročnine 7 dni prej. Tihi čas, sporočila enkrat na dan, besedila brez vsebine sporočil.
- **Paketi** (na starša, z DDV): Osnovni 79 € na leto, Standard 119 € (AI pomoč pri tonu, bistvo prejetih sporočil, čas branja), Premium 169 € (branje računov in obvestil vrtca). Za dve leti 8 % ceneje. En starš lahko plača za oba. 14 dni preizkusa s paketom Premium, darilne kode za brezplačne račune. Brez naročnine ostane dostop za branje in izvoz.
- **Način Manj stika** (v vseh paketih): en gumb za čas po razhodu. Obvestila enkrat na dan, tihi čas, drugi starš vidi samo »prebrano« brez časa in mora vsakemu sporočilu izbrati temo o otrocih. Čas branja se skrije samo v tem načinu, zato ostane zanesljiv del paketa Standard. Obvezne teme lahko vsak starš vklopi tudi posebej.
- **Izvoz z overjeno verigo kontrolnih vsot** je v vseh paketih. **Shramba** nima omejitve po paketih (edine datoteke so fotografije računov); ena datoteka je omejena na 5 MB.

Ozadje odločitev (potrebe staršev v hudem konfliktu, trg, stroški in marža): [docs/ai-in-zadrzevanje.md](docs/ai-in-zadrzevanje.md).

## Zgradba

```
src/app/              zasloni (Expo Router)
src/lib/              povezava z bazo, datumi, urniki, prazniki, ton, denar
src/components/       gradniki vmesnika
supabase/migrations/  shema baze in pravila dostopa (RLS)
supabase/functions/   Stripe (create-checkout, billing-portal, stripe-webhook), ai, obvestila
supabase/tests/       testi baze (Docker + PostgreSQL)
```

Vsa pravila (kdo kaj vidi, kdo sme pisati, nespremenljivost zapisov, naročnina) so v bazi. Aplikacija jih ne more obiti.

## 1. Supabase

1. Na [supabase.com](https://supabase.com) ustvarite projekt v regiji **Central EU (Frankfurt)**.
2. Namestite CLI in povežite projekt:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-projekta>
   npx supabase db push
   ```
3. V nadzorni plošči: **Authentication › Sign In / Providers › Email**: vklopljeno. Potrditev e-naslova priporočamo vklopljeno.
4. **Authentication › URL Configuration**: Site URL nastavite na spletni naslov aplikacije (npr. `https://app.nestalong.com`).
5. Za e-pošto v slovenščini prevedite predloge v **Authentication › Email Templates** in nastavite lasten SMTP.

## 2. Stripe

1. V Stripe ustvarite tri izdelke, **Nestalong Osnovni**, **Nestalong Standard** in **Nestalong Premium**, vsak z dvema ponavljajočima cenama:

   | Izdelek | Cena na 1 leto | Cena na 2 leti (Billing period: every 2 years) |
   |---|---|---|
   | Osnovni | 79 EUR | 145 EUR |
   | Standard | 119 EUR | 219 EUR |
   | Premium | 169 EUR | 311 EUR |

   Ali je cena z DDV ali brez, določite pri ceni (Tax behavior) in z računovodjo.
   Plačilo za oba starša je ista cena s količino 2, zato dodatne cene ne potrebujete.
2. Skrivnosti za funkcije:
   ```bash
   npx supabase secrets set \
     STRIPE_SECRET_KEY=sk_live_... \
     STRIPE_PRICES='{"osnovni_1":"price_...","osnovni_2":"price_...","standard_1":"price_...","standard_2":"price_...","premium_1":"price_...","premium_2":"price_..."}' \
     STRIPE_WEBHOOK_SECRET=whsec_... \
     APP_URL=https://nestalong.app \
     STRIPE_AUTOMATIC_TAX=false
   npx supabase functions deploy create-checkout
   npx supabase functions deploy billing-portal
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   ```
3. V Stripe › Developers › Webhooks dodajte naslov
   `https://<ref-projekta>.supabase.co/functions/v1/stripe-webhook` z dogodki
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
4. V Stripe › Settings › Billing › Customer portal vklopite preklic naročnine, prenos računov in **zamenjavo paketa**
   (Subscriptions › Customers can switch plans; dodajte vse tri izdelke). Zamenjavo količine pustite izklopljeno:
   plačilo za drugega starša se začne samo v aplikaciji, ker mora aplikacija vedeti, za koga plačujete.

## 3. AI pomoč, obvestila in pravni del

Vsak korak zahteva vaš račun pri ponudniku, zato ga naredite vi. Po vrsti traja okoli ene ure, brez čakanja na Apple.

### 3.1 Ključ za Claude API in omejitev porabe

1. Na [platform.claude.com](https://platform.claude.com) ustvarite **organizacijo za podjetje** (ne osebne). S tem sprejmete Commercial Terms,
   ki vključujejo pogodbo o obdelavi podatkov (DPA). Shranite si PDF različice, ki ste jo sprejeli.
2. **Billing**: dodajte kartico, kupite začetni kredit (npr. 10 $) in pustite samodejno polnjenje izklopljeno, dokler ne vidite prave porabe.
3. **Limits**: nastavite mesečno omejitev porabe, npr. **20 $**. Pri modelu Haiku 5.5 je najslabši primer okoli 0,75 € na starša na leto,
   zato 20 $ na mesec zadošča za več sto staršev. Mirneje uporablja Sonnet 5.5 (manj spremenjenega pomena, okoli 1,20 € na starša na leto), ostale AI pomoči Haiku 5.5. Model zamenjate z nastavitvama `ai_model_predlog` in `ai_model` v tabeli app_settings. Omejitev je varovalka, če bi kdo zlorabil ključ. Aplikacija ima še svojo: 150 AI pomoči na starša na mesec.
4. **API keys**: ustvarite ključ z imenom `nestalong-produkcija` in ga takoj vpišite (konzola ga pokaže samo enkrat):
   ```bash
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   npx supabase functions deploy ai
   ```
5. Preizkus: v aplikaciji vklopite AI pomoč, napišite osnutek in pritisnite **Mirneje**. V konzoli se poraba pokaže v nekaj minutah.

### 3.2 Obvestila (načrtovano opravilo)

Migracija sama vklopi `pg_cron` in `pg_net` ter nastavi zagon vsaki 2 minuti. Skrivnost ustvari baza in jo hrani v Supabase Vault,
zato je ni treba nikamor kopirati.

1. ```bash
   npx supabase db push
   npx supabase functions deploy obvestila --no-verify-jwt
   ```
2. V **SQL Editor** enkrat zaženite (z naslovom vašega projekta):
   ```sql
   select setup_obvestila('https://<ref-projekta>.supabase.co');
   ```
3. Preverite po dveh minutah:
   ```sql
   select status, start_time from cron.job_run_details order by start_time desc limit 3;   -- succeeded
   select status_code, content from net._http_response order by created desc limit 3;      -- 200
   ```
   Če `db push` javi, da razširitve ni mogoče ustvariti, ju vklopite v **Database › Extensions** (`pg_cron`, `pg_net`) in ponovite `db push`.

### 3.3 Obvestila na telefon (EAS)

Obvestila ne delujejo v Expo Go, potrebna je razvojna ali prava različica aplikacije. `eas.json` je že pripravljen.

1. Račun na [expo.dev](https://expo.dev), nato:
   ```bash
   npx eas-cli login
   npx eas-cli init                      # v app.json zapiše extra.eas.projectId
   npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref-projekta>.supabase.co \
     --environment production --environment preview --environment development --visibility plaintext
   npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon-ključ> \
     --environment production --environment preview --environment development --visibility plaintext
   ```
2. **Android** (Firebase je brezplačen):
   1. V [Firebase konzoli](https://console.firebase.google.com) ustvarite projekt in dodajte Android aplikacijo s paketom `com.nestalong.app`.
   2. Prenesite `google-services.json` v mapo `skupaj/` in v `app.json` pod `android` dodajte `"googleServicesFile": "./google-services.json"`.
   3. **Project settings › Service accounts › Generate new private key** prenese ključ JSON. Ta ključ je skrivnost: ne shranjujte ga v git.
   4. `npx eas-cli credentials -p android` › production › **Google Service Account** › FCM V1 › naložite ključ JSON.
3. **iOS** (potreben Apple Developer, 99 $ na leto): ob prvi gradnji EAS vpraša za prijavo v Apple in ponudi ustvarjanje ključa
   za obvestila (APNs). Odgovorite z da.
4. Gradnja in preizkus na telefonu:
   ```bash
   npx eas-cli build -p android --profile development   # ali -p ios
   npx expo start --dev-client
   ```
   V aplikaciji: **Več › Obvestila in AI pomoč › Vklopi obvestila na tem telefonu**. V tabeli `push_tokens` se pojavi žeton.
   Drugi starš naj pošlje sporočilo; obvestilo pride v največ 2 minutah.
5. Neobvezno: na expo.dev vklopite **Enhanced security for push notifications**, ustvarite dostopni žeton in ga vpišite:
   `npx supabase secrets set EXPO_ACCESS_TOKEN=...`. Brez tega lahko obvestila pošlje vsak, ki pozna žeton naprave.

### 3.4 Stripe: e-pošta pred podaljšanjem

V Stripe **Settings › Billing › Subscriptions and emails** (ime menija se včasih spremeni; poiščite »upcoming renewals«):

1. Vklopite **Send emails about upcoming renewals**. Pod **Prevent failed payments › Upcoming renewal events** nastavite **30 dni**.
   Pri letni naročnini je to pošteno opozorilo; aplikacija sama opomni še 7 dni prej.
   Stripe pošlje opomnik samo naročninam, ki ga imajo v oknu vsaj toliko dni pred podaljšanjem, zato ga vklopite takoj.
2. Vklopite e-pošto ob **neuspelem plačilu** in ob **poteku kartice** ter **Smart Retries**.
3. **Settings › Business › Customer emails**: vklopite potrdila o plačilu in povračilu.
4. **Settings › Business › Public details**: e-naslov za podporo in opis na izpisku (npr. `SKUPAJ`), da starš prepozna bremenitev.
5. Pošljite si preizkusni e-mail iz Stripa in preverite jezik. Če slovenščina ni na voljo, je e-pošta v angleščini.

### 3.5 Pravni del

1. Politika zasebnosti: [docs/politika-zasebnosti.md](docs/politika-zasebnosti.md) (osnutek, Anthropic je naveden kot obdelovalec).
   Dopolnite podatke v oglatih oklepajih v `src/lib/zasebnost.ts` in v dokumentu, po pregledu pravnika pa nastavite `PRIVACY_DRAFT = false`.
2. Prenos v ZDA, obdelovalci in vprašanja za pravnika: [docs/pravni-del.md](docs/pravni-del.md).
3. Ob vsaki bistveni spremembi politike: `update app_settings set value = '"2027-03"' where key = 'privacy_version';`
   Vsi uporabniki jo morajo sprejeti ob naslednjem odprtju aplikacije.

Nastavitve brez ponovne objave:
```sql
update app_settings set value = '"claude-haiku-5-5"' where key = 'ai_model';     -- model
update app_settings set value = '150' where key = 'ai_monthly_limit';            -- AI pomoči na starša na mesec
update app_settings set value = 'false' where key = 'ai_enabled';                -- zasilni izklop
select task, count(*), sum(input_tokens), sum(output_tokens)                     -- poraba ta mesec
  from ai_usage where created_at >= date_trunc('month', now()) group by task;
```

## 4. Aplikacija

```bash
cp .env.example .env      # vpišite URL in anon ključ projekta
npm install
npm run web               # splet
npm run ios               # iOS (potrebna razvojna različica, glej spodaj)
npm run android
```

Spletna različica: `vercel.json` je pripravljen. Na Vercelu uvozite repozitorij, kot korensko mapo izberite `skupaj`
in dodajte spremenljivki `EXPO_PUBLIC_SUPABASE_URL` in `EXPO_PUBLIC_SUPABASE_ANON_KEY` (obe sta javni in pristaneta v brskalniku).
Lokalno: `npm run build:web` ustvari mapo `dist/`.

Mobilni različici: `npx eas-cli build -p ios` in `-p android`, nato `npx eas-cli submit`.

## Brezplačni računi

Darilna koda (npr. za pilotne družine ali stranke coachinga), v SQL urejevalniku Supabase:

```sql
-- 20 brezplačnih računov za vedno
insert into promo_codes (code, note, max_uses) values ('PILOT2027', 'pilotne družine', 20);   -- paket Premium

-- koda za določen paket
insert into promo_codes (code, note, max_uses, plan) values ('MEDIATOR10', 'paket za mediatorja', 20, 'standard');

-- ena koda, brezplačno leto
insert into promo_codes (code, note, max_uses, duration_days) values ('DARILO-ANA', 'stranka', 1, 365);
```

Uporabnik kodo vpiše v **Več › Naročnina › Darilna koda**.

Neposredna dodelitev obstoječemu uporabniku:

```sql
select grant_comp('ime@primer.si');                     -- za vedno
select grant_comp('ime@primer.si', 365, 'stranka');     -- za eno leto
select grant_comp('ime@primer.si', null, 'stranka', 'standard');  -- za vedno, paket Standard (privzeto Premium)
```

Cena in preizkusno obdobje:

```sql
-- cene in opisi paketov, kot jih vidi starš (cena_1 = 1 leto, cena_2 = 2 leti, v EUR z DDV)
select value from app_settings where key = 'plans';
update app_settings set value = jsonb_set(value, '{1,cena_1}', '129') where key = 'plans';  -- Standard na 129 €
update app_settings set value = '30' where key = 'trial_days';                -- novi uporabniki
```
Znesek, ki se dejansko zaračuna, spremenite v Stripu (nova cena in nov ID v `STRIPE_PRICES`). Besedilo v aplikaciji in cena v Stripu morata biti enaka.

## Testi

```bash
npm run typecheck   # TypeScript
npm run test:db     # 120 testov pravil dostopa, nespremenljivosti, obvestil, AI porabe, soglasij, paketov in načina Manj stika (potreben Docker)
```

## Kaj še manjka pred javnim zagonom

- **Nakup v aplikaciji za iOS**: Apple za digitalne naročnine zahteva svoj sistem plačil. Na iPhonu je zdaj gumb za plačilo skrit;
  naročnina, kupljena na spletu, velja tudi tam. Pred oddajo v App Store dodajte nakup v aplikaciji (npr. RevenueCat).
- **Pravni del**: pregled politike zasebnosti, pogoji uporabe, ocena učinka (DPIA) in pogodbe o obdelavi. Glej [docs/pravni-del.md](docs/pravni-del.md).
- **Izbris računa** v aplikaciji (zahtevata GDPR in Apple). Zdaj ga izvede administrator.
- Pisave Newsreader in Work Sans na telefonu (na spletu se že naložijo).
- Izvoz koledarja (iCal) in strokovni portal za coache in mediatorje.
