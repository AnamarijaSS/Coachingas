# Nestalong v App Store in Google Play

Stanje 1. 1. 2027. Kar je označeno z »VI«, lahko naredite samo vi, ker zahteva vaš račun, plačilo ali podpis.

## 1. Kaj je že pripravljeno v kodi

| Področje | Stanje |
|---|---|
| Ikona, ikona za Android (prilagodljiva in enobarvna), zagonski zaslon | narejeno, `assets/` |
| Oznaka aplikacije | iOS in Android: `app.nestalong` (obratno od domene nestalong.app) |
| Dovoljenja | kamera in fotografije (za račune pri stroških), obvestila; mikrofon in shramba sta izrecno izklopljena |
| Izbris računa v aplikaciji | Več › Izbris računa (zahtevata obe trgovini) |
| Javna stran za pomoč in izbris | https://nestalong.app/pomoc |
| Politika zasebnosti | https://nestalong.app/zasebnost |
| Plačila | na telefonu ni cen, nakupa ne darilnih kod; kupuje se samo na nestalong.app (glej točko 2) |
| Gradnja | `eas.json`: profil `production` (AAB za Google, samodejna številka gradnje), `submit` za obe trgovini |
| Obvestila na Androidu | `app.config.js` doda datoteko Firebase, ko jo naložite v EAS |

## 2. Plačila: pomembna odločitev

Apple (pravilo 3.1.1) in Google (Payments policy) za digitalne naročnine, kupljene v aplikaciji, zahtevata njuno plačilo s 15 % provizije. Dovolita pa aplikacijo, v kateri se uporabnik prijavi z računom, ki ga je plačal drugje, če aplikacija ne vabi k nakupu zunaj trgovine.

Zato aplikacija na telefonu:
- ne kaže cen, paketov, gumba za plačilo, portala Stripe in darilnih kod,
- po preizkusu pove samo: »V tej aplikaciji naročnine ni mogoče kupiti. Zapise lahko še naprej berete in izvozite.«,
- e-pošta (opomnik pred koncem preizkusa) lahko še naprej vodi na nestalong.app, ker je zunaj aplikacije.

Tveganje: Apple lahko pri pregledu vseeno zahteva nakup v aplikaciji. Če se to zgodi, sta možnosti:
1. dodati Apple In-App Purchase (RevenueCat ali StoreKit) po isti ceni ali nekoliko višji, ker Apple vzame 15 % (program za male razvijalce),
2. v EU zaprositi za StoreKit External Purchase Link Entitlement, ki dovoli povezavo na nestalong.app, a z Applovo provizijo.

## 3. Računi, ki jih potrebujete (VI)

### 3.1 Apple Developer Program, 99 USD na leto
1. https://developer.apple.com/programs/enroll z Apple ID, ki ima vklopljeno dvostopenjsko preverjanje.
2. Kot samostojna podjetnica (s.p.) se vpišete kot **Individual**. V trgovini bo kot prodajalec pisalo vaše ime, Anamarija Škof.
   Če želite kot prodajalca ime podjetja, potrebujete številko D-U-N-S (brezplačno, nekaj dni do dveh tednov) in vpis kot Organization.
3. Potrditev traja od enega do dveh dni.
4. V App Store Connect › Business podpišite pogodbo **Free Apps Agreement** (za plačljive aplikacije v trgovini bi potrebovali Paid Apps, tu ni treba).
5. V EU je obvezna izjava o statusu trgovca (Digital Services Act): vpišete naslov, e-pošto in telefon. **Ti podatki so javni v trgovini.** Premislite, ali želite objaviti osebno telefonsko številko ali raje poslovno.

### 3.2 Google Play Console, 25 USD enkrat
1. https://play.google.com/console/signup
2. Izbira vrste računa:
   - **Osebni račun**: hitrejši, a pred objavo morate imeti zaprto testiranje z vsaj 12 testerji, ki aplikacijo uporabljajo 14 dni zapored.
   - **Račun organizacije**: potrebuje D-U-N-S, zato zaprto testiranje ni obvezno.
   Priporočam račun organizacije, če D-U-N-S dobite v dveh tednih. Sicer osebni račun in 12 testerjev iz pilotnih družin.
3. Potrdite identiteto z osebnim dokumentom in naslovom.
4. Tudi tu izjava o statusu trgovca z javnimi kontaktnimi podatki.

### 3.3 Expo (EAS), brezplačno za začetek
1. Ustvarite račun na https://expo.dev.
2. V mapi `skupaj` na svojem računalniku:
   ```bash
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest init        # ustvari projekt in v app.json doda projectId
   ```
3. V expo.dev › projekt › Environment variables za okolje **production** dodajte:
   - `EXPO_PUBLIC_SUPABASE_URL` = `https://ofddrzqnlcjmbealtdim.supabase.co`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` = ključ »anon« iz Supabase (javni ključ, ni skrivnost)
4. Brezplačni paket EAS ima omejeno število gradenj na mesec in čakalno vrsto. Za dve trgovini in nekaj popravkov zadošča.

### 3.4 Firebase za obvestila na Androidu
1. https://console.firebase.google.com › nov projekt »Nestalong« › dodaj Android aplikacijo s paketom `app.nestalong`.
2. Prenesite `google-services.json`. Ne dajajte je v git, v `.gitignore` je že izključena.
3. V expo.dev › Environment variables dodajte **datoteko** `GOOGLE_SERVICES_JSON` (vrsta File, vidnost Secret, okolje production).
4. Firebase › Project settings › Service accounts › ustvarite ključ JSON in ga naložite v expo.dev › Credentials › Android › FCM V1.

Obvestila na iPhonu: EAS ob prvi gradnji sam ustvari ključ APNs, ko se prijavite z Apple ID.

## 4. Gradnja in oddaja (VI, v terminalu)

```bash
cd skupaj
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest build --platform android --profile production
```
Gradnja poteka v oblaku EAS, približno 15 do 30 minut vsaka. Xcode in Android Studio nista potrebna.

Oddaja:
```bash
npx eas-cli@latest submit --platform ios --latest
npx eas-cli@latest submit --platform android --latest
```
- Za iOS vas EAS vpraša za Apple ID. V `eas.json` zamenjajte `ZAMENJAJ-Z-APPLE-ID-APLIKACIJE` (App Store Connect › aplikacija › App Information › Apple ID) in `ZAMENJAJ-Z-TEAM-ID` (developer.apple.com › Membership).
- Za Android mora biti aplikacija prvič ročno ustvarjena v Play Console in **prvi paket AAB naložen ročno** (Testing › Internal testing › Create release). Potem `eas submit` deluje s ključem storitvenega računa `google-play-kljuc.json` (Play Console › Setup › API access).

Pred gradnjo preizkusite na svojem telefonu:
```bash
npx eas-cli@latest build --platform android --profile preview   # APK za namestitev na Android
```

## 5. Besedila za trgovino

### Slovensko (glavni jezik)
- **Ime**: Nestalong
- **Podnaslov** (iOS, največ 30 znakov): Starša, ki ne živita skupaj
- **Kratek opis** (Google, največ 80 znakov): Skupni koledar, sporočila z zapisom in stroški za starša, ki ne živita skupaj.
- **Ključne besede** (iOS, največ 100 znakov): skrbništvo,razveza,ločitev,starši,koledar,otroci,stroški,preživnina,urnik,sostarševstvo
- **Opis**:

Nestalong je miren, skupen prostor za starša, ki ne živita skupaj, pa skupaj skrbita za otroke.

Vse, kar bi sicer iskali po WhatsAppu, e-pošti in listkih, je na enem mestu:
• Urnik bivanja: kdo ima otroke danes, predaje, obiski in zamenjave dni s potrditvijo.
• Sporočila z zapisom: nobenega ni mogoče urediti ali izbrisati, zato se lahko oba zaneseta na to, kar je bilo dogovorjeno.
• Stroški: vpis z računom, delitev po vajinem dogovoru, potrditev in pregled, kdo komu kaj dolguje.
• Otroci: alergije, zdravila, zdravnik, velikosti, kaj spakirati.
• Šola in dejavnosti: ocenjevanja, nastopi, tedenske dejavnosti in kdo pelje.
• Manj stika: način za obdobja, ko je pogovor težak. Drugi starš ne vidi, kdaj ste prebrali sporočilo.
• AI pomoč, ki jo lahko vklopite: predlaga mirnejše besede in prepiše račune ter obvestila šole.
• Izvoz v PDF s kontrolnimi vsotami, ko potrebujete zapis za mediatorja ali sodišče.

Drugi skrbniki, varuške in strokovnjaki, ki jih povabite, aplikacijo uporabljajo brezplačno. Podatki so shranjeni v EU.

Prvih 14 dni je brezplačnih. Po preizkusu zapise še naprej berete in izvozite, za pisanje potrebujete naročnino.

### English
- **Subtitle**: Co-parenting, calmly
- **Short description**: Shared calendar, recorded messages and expenses for parents who live apart.
- **Keywords**: co-parenting,custody,divorce,separation,parents,calendar,kids,expenses,schedule,child support
- **Description**:

Nestalong is a calm shared space for parents who live apart but raise their children together.

• Custody schedule: who has the kids today, handovers, visits and day swaps with approval.
• Recorded messages: nothing can be edited or deleted, so both of you can rely on what was agreed.
• Expenses: add with a receipt, split by your agreement, approve and see who owes what.
• Children: allergies, medication, doctor, sizes, packing lists.
• School and activities: assessments, performances, weekly activities and who drives.
• Less contact mode for the times when talking is hard: the other parent does not see when you read a message.
• Optional AI help that suggests calmer wording and reads receipts and school notes.
• PDF export with checksums for a mediator or court.

Caregivers, babysitters and professionals you invite use it free. Data is stored in the EU.

The first 14 days are free. After the trial you can still read and export everything; writing needs a subscription.

### Ostali podatki
| Polje | Vrednost |
|---|---|
| Kategorija | iOS: Lifestyle, druga: Productivity. Google: Parenting |
| Podpora (Support URL) | https://nestalong.app/pomoc |
| Politika zasebnosti | https://nestalong.app/zasebnost |
| Spletna stran za izbris računa (Google) | https://nestalong.app/pomoc |
| Cena v trgovini | brezplačno |
| Države | začnite s Slovenijo; EU, ko bo angleški prevod aplikacije |

## 6. Zasebnost v trgovini

### Apple: App Privacy
Sledenje (tracking): **ne**. Vse spodaj je »povezano z uporabnikom« in »za delovanje aplikacije«.
- Contact Info: Name, Email Address
- Health & Fitness: Health (zdravstveni podatki otrok, ki jih vpiše starš)
- User Content: Photos (računi), Other User Content (sporočila, dogodki, stroški)
- Identifiers: User ID, Device ID (žeton za obvestila)
- Purchases: Purchase History (naročnina, kupljena na spletu)
Diagnostike in analitike aplikacija ne zbira.

### Google: Data safety
- Podatki se zbirajo: da. Delijo s tretjimi osebami: ne (obdelovalci, kot so Supabase, Anthropic, Brevo, Stripe, se ne štejejo za deljenje).
- Šifrirano med prenosom: da. Uporabnik lahko zahteva izbris: da (v aplikaciji in na https://nestalong.app/pomoc).
- Vrste: osebni podatki (ime, e-naslov, ID), zdravje, fotografije, sporočila v aplikaciji, drugo, kar vnese uporabnik, zgodovina nakupov, ID naprave.

## 7. Za pregled (App Review in Google)

Za prijavo uporabite demo račun demo mame. Geslo je v zasebni datoteki, ki jo hranite sami. Ne objavljajte ga.

Besedilo za »Notes for reviewer«:

> Nestalong is a co-parenting app for separated parents. Demo account (parent with active access): mama.demo@nestalong.app, password in the field above. The demo family already has a second parent, children, schedule, messages and expenses.
> Messages are only exchanged between members a parent has invited into the same family. There is no public content and no contact with strangers.
> The app offers no purchases. Subscriptions can only be bought on our website; the app does not link to it or mention prices. Users who subscribed on the web can sign in and use the same account.
> Account deletion: More (Več) › Izbris računa.

Starostna ocena: vprašalnik izpolnite po resnici (sporočanje med uporabniki: da, brez neomejenega brskanja po spletu). Aplikacija je za odrasle, zato višja ocena ni težava.

## 8. Posnetki zaslona

V mapi `docs/posnetki/`:
- `ios-6.9/`: 1320 × 2868 (iPhone 6,9"), zahtevano za App Store
- `android/`: 1080 × 2400, za Google Play (najmanj 2, največ 8)
- `google-grafika.png`: 1024 × 500, grafika za Google Play

Posnetki so narejeni v spletni različici z demo družino in so enaki kot v aplikaciji. Ko bo aplikacija na telefonu, jih lahko zamenjate s pravimi.

## 9. Po objavi
- Vsaka nova različica: v `app.json` povečajte `version` (na primer 1.0.1), gradite in oddajte znova. Številko gradnje EAS poveča sam.
- Popravki samo v besedilih in zaslonih gredo lahko brez nove oddaje prek `eas update`, a to še ni nastavljeno.
