# Skupaj

Aplikacija za sostarševstvo za iOS, Android in splet. Ena koda (Expo, React Native), zaledje Supabase v EU, plačila prek Stripa.

Funkcije:

- **Koledar bivanja**: vzorci urnikov (teden/teden, 2-2-3, 2-2-5-5, vsak drugi vikend), slovenski prazniki, prošnje za zamenjavo dni, ki jih drugi starš sprejme ali zavrne, dogodki.
- **Sporočila z zapisom**: sporočil ni mogoče urediti ali izbrisati, tudi administrator jih ne more neopazno spremeniti (veriga kontrolnih vsot SHA-256), čas branja, opozorilo na ton, izvoz v PDF.
- **Stroški**: vnos s fotografijo računa, delitev po odstotkih, potrjevanje drugega starša, stanje in poravnave.
- **Kartoteka otrok**: zdravje, zdravila, šola ali vrtec, velikosti, seznam za menjavo, dnevnik sprememb.
- **Vloge**: starš (piše, plača), skrbnik (babica, varuška: vidi koledar in otroke), strokovnjak (coach, mediator: vse samo bere).
- **Danes**: kdo ima otroke danes, naslednja predaja, kaj čaka na vas, obvestila, prvi koraki za nove družine in pregled skupnega zapisa.
- **AI pomoč** (vključena v naročnino): mirnejša različica osnutka po metodi BIFF, bistvo prejetega sporočila (izvirnik ostane viden), branje računa s fotografije, obvestilo vrtca ali šole v koledar. AI samo predlaga; pošlje, shrani ali doda vedno starš.
- **Obvestila**: nova sporočila, prošnje, stroški, predaja jutri, odprte zadeve po 3 oz. 7 dneh, konec preizkusa, podaljšanje naročnine 7 dni prej. Tihi čas, sporočila enkrat na dan, besedila brez vsebine sporočil.
- **Naročnina**: 150 € na leto za vsakega starša, 14 dni preizkusa, darilne kode za brezplačne račune. Brez naročnine ostane dostop za branje in izvoz.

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
4. **Authentication › URL Configuration**: Site URL nastavite na spletni naslov aplikacije (npr. `https://app.skupaj.si`).
5. Za e-pošto v slovenščini prevedite predloge v **Authentication › Email Templates** in nastavite lasten SMTP.

## 2. Stripe

1. V Stripe ustvarite izdelek **Skupaj, letna naročnina** s ponavljajočo ceno **150 EUR na leto**.
   Ali je cena z DDV ali brez, določite pri ceni (Tax behavior) in z računovodjo.
2. Skrivnosti za funkcije:
   ```bash
   npx supabase secrets set \
     STRIPE_SECRET_KEY=sk_live_... \
     STRIPE_PRICE_ID=price_... \
     STRIPE_WEBHOOK_SECRET=whsec_... \
     APP_URL=https://app.skupaj.si \
     STRIPE_AUTOMATIC_TAX=false
   npx supabase functions deploy create-checkout
   npx supabase functions deploy billing-portal
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   ```
3. V Stripe › Developers › Webhooks dodajte naslov
   `https://<ref-projekta>.supabase.co/functions/v1/stripe-webhook` z dogodki
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`.
4. V Stripe › Settings › Billing › Customer portal vklopite preklic naročnine in prenos računov.

## 3. AI pomoč in obvestila

1. Ključ za Claude API ustvarite na [platform.claude.com](https://platform.claude.com) (organizacija podjetja, ne osebni račun).
   Nastavite mesečno omejitev porabe v konzoli kot varovalko.
2. Skrivnosti in funkcije:
   ```bash
   npx supabase secrets set \
     ANTHROPIC_API_KEY=sk-ant-... \
     CRON_SECRET=$(openssl rand -hex 24) \
     EXPO_ACCESS_TOKEN=...            # neobvezno, priporočeno
   npx supabase functions deploy ai
   npx supabase functions deploy obvestila --no-verify-jwt
   ```
3. Obvestila vsake 2 minuti (v SQL urejevalniku, z razširitvama `pg_cron` in `pg_net`):
   ```sql
   select cron.schedule('skupaj-obvestila', '*/2 * * * *', $$
     select net.http_post(
       url := 'https://<ref-projekta>.supabase.co/functions/v1/obvestila',
       headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>')
     ) $$);
   ```
4. Za obvestila na telefon povežite aplikacijo z EAS (`npx eas-cli init`), da dobi `extra.eas.projectId` v `app.json`.
5. V Stripe › Settings › Billing › Subscriptions and emails vklopite e-pošto o prihajajočem podaljšanju in neuspelem plačilu.
   To je brezplačno in zmanjša pritožbe zaradi samodejnega podaljšanja.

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

Spletna različica: `npm run build:web` ustvari mapo `dist/`, ki jo objavite na Vercelu, Netlifyju ali drugem statičnem gostovanju
(vse poti preusmerite na `index.html`).

Mobilni različici: `npx eas-cli build -p ios` in `-p android`, nato `npx eas-cli submit`.

## Brezplačni računi

Darilna koda (npr. za pilotne družine ali stranke coachinga), v SQL urejevalniku Supabase:

```sql
-- 20 brezplačnih računov za vedno
insert into promo_codes (code, note, max_uses) values ('PILOT2027', 'pilotne družine', 20);

-- ena koda, brezplačno leto
insert into promo_codes (code, note, max_uses, duration_days) values ('DARILO-ANA', 'stranka', 1, 365);
```

Uporabnik kodo vpiše v **Več › Naročnina › Darilna koda**.

Neposredna dodelitev obstoječemu uporabniku:

```sql
select grant_comp('ime@primer.si');                     -- za vedno
select grant_comp('ime@primer.si', 365, 'stranka');     -- za eno leto
```

Cena in preizkusno obdobje:

```sql
update app_settings set value = '"120 € na leto"' where key = 'price_label';  -- besedilo v aplikaciji
update app_settings set value = '30' where key = 'trial_days';                -- novi uporabniki
```
Znesek, ki se dejansko zaračuna, spremenite v Stripu (nova cena in nov `STRIPE_PRICE_ID`).

## Testi

```bash
npm run typecheck   # TypeScript
npm run test:db     # 67 testov pravil dostopa, nespremenljivosti, obvestil in AI porabe (potreben Docker)
```

## Kaj še manjka pred javnim zagonom

- **Nakup v aplikaciji za iOS**: Apple za digitalne naročnine zahteva svoj sistem plačil. Na iPhonu je zdaj gumb za plačilo skrit;
  naročnina, kupljena na spletu, velja tudi tam. Pred oddajo v App Store dodajte nakup v aplikaciji (npr. RevenueCat).
- **Pravni del**: ocena učinka na varstvo podatkov (DPIA), pogoji uporabe, politika zasebnosti, pogodba o obdelavi s Supabase in Stripe.
- **Izbris računa** v aplikaciji (zahtevata GDPR in Apple). Zdaj ga izvede administrator.
- **AI in zasebnost**: v politiki zasebnosti navedite Anthropic kot obdelovalca, preverite pogodbo o obdelavi in prenos podatkov izven EU
  (ali uporabite Claude prek ponudnika z obdelavo v EU). Za AI pomoč se pošlje samo besedilo, ki se obdeluje, brez imen staršev in e-naslovov.
- Pisave Newsreader in Work Sans na telefonu (na spletu se že naložijo).
- Izvoz koledarja (iCal) in strokovni portal za coache in mediatorje.
