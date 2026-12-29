# Pravni del: obdelovalci, prenos izven EU in odprta vprašanja

Gradivo za pravnika in za vas. Ni pravni nasvet. Oznake: **[Gotovo]** preverjeno v kodi ali viru, **[Verjetno]** iz več virov, **[Ugibam]** treba preveriti.
Besedilo politike zasebnosti: [politika-zasebnosti.md](politika-zasebnosti.md) (enako v aplikaciji, `src/lib/zasebnost.ts`).

## Kaj je že urejeno v aplikaciji

| Zahteva | Kako | Kje |
|---|---|---|
| Sprejem politike zasebnosti z dokazom | Obvezno potrditveno polje ob registraciji; baza zapiše različico in čas, uporabnik ju ne more ponarediti | `profiles.privacy_version`, `privacy_accepted_at` |
| Nova različica politike | Zvišate `privacy_version` v `app_settings`; vsak uporabnik jo mora sprejeti, preden nadaljuje | zaslon `soglasje` |
| Izrecna privolitev za podatke o zdravju otrok (9. člen GDPR) | V istem potrditvenem polju, izrecno imenovana | `prijava.tsx`, `soglasje.tsx` |
| AI samo s privolitvijo, ločeno od ostalega | Neobvezno polje ob registraciji ali stikalo v nastavitvah; privzeto izklopljeno; čas privolitve zapiše baza, izklop jo prekliče | `notification_prefs.ai_consent_at` |
| Besedilo drugega starša | »Bistvo« prejetega sporočila deluje samo, če je AI vklopil tudi pošiljatelj | funkcija `ai` |
| Preglednost med staršema | Vsak vidi, ali drugi uporablja AI | `ai_members()` |
| Najmanj podatkov | Ponudniku AI ne pošljemo imen staršev in e-naslovov; obvestila na telefon ne vsebujejo besedila sporočil | funkciji `ai`, `obvestila` |
| Oznaka AI (preglednost po aktu o UI) | »Predlog pripravi AI. Pošlje se samo, kar potrdite vi.« | `src/lib/ai.ts` |

## Obdelovalci

| Ponudnik | Namen | Kje so podatki | Podlaga za prenos | Kaj morate narediti |
|---|---|---|---|---|
| Supabase Inc. | baza, prijava, datoteke | Irska, eu-west-1 (projekt ofddrzqnlcjmbealtdim) | podporni dostop iz ZDA: SCC v njihovi pogodbi o obdelavi [Verjetno] | Podpišite DPA v nadzorni plošči ali na supabase.com/legal/dpa [Verjetno] |
| Stripe Payments Europe Ltd. | plačila | Irska, deloma ZDA | Stripe je vključen v DPF, ima tudi SCC [Verjetno] | DPA je del pogodbe s Stripom, potrdite ga ob aktivaciji računa [Verjetno] |
| Anthropic PBC | AI pomoč | ZDA | SCC (modula 2 in 3) v DPA, ki je del Commercial Terms [Verjetno] | Ob odprtju organizacije v konzoli sprejmete Commercial Terms; shranite PDF različice DPA |
| 650 Industries (Expo) | dostava obvestil | ZDA | [Ugibam] preverite, ali Expo ponuja DPA | Če ga ne ponuja, je alternativa neposredno pošiljanje prek Apple APNs in Google FCM |
| Vercel Inc. | gostovanje spletne različice, domena nestalong.app | ZDA, globalno omrežje | Vercel je vključen v DPF, ima tudi SCC [Verjetno] | DPA je del Vercelovih pogojev; pred objavo preverite vercel.com/legal/dpa [Verjetno] |
| Sendinblue SAS (Brevo) | pošiljanje e-pošte za potrditev računa in ponastavitev gesla | Francija (EU) | prenos ni potreben [Verjetno] | DPA je del pogojev Breva; shranite PDF iz nastavitev računa [Verjetno] |
| Apple, Google | dostava obvestil na telefon | ZDA | DPF [Verjetno] | Nič posebnega; obvestila ne vsebujejo vsebine |
| ponudnik e-pošte (SMTP) | potrditev računa, novo geslo | izberite EU ponudnika | | Vpišite v politiko |

## Prenos v ZDA za AI pomoč (ocena učinka prenosa)

**Dejstva**

- [Verjetno] Anthropic **ni** na seznamu okvira EU-ZDA za zasebnost podatkov (DPF). Preverjeno pri dveh neodvisnih virih (sonomos.ai, 18. 11. 2026; odvetniška pisarna Heuking). En imenik trdi nasprotno, zato pred objavo preverite na [dataprivacyframework.gov](https://www.dataprivacyframework.gov/list).
- [Verjetno] Zato je podlaga standardne pogodbene klavzule (SCC) v pogodbi o obdelavi, ki je del Commercial Terms.
- [Verjetno] Neposredni Claude API obdeluje v ZDA. Obdelava v EU je mogoča le prek AWS Bedrock ali Google Vertex v regiji EU.
- [Verjetno] Commercial Terms prepovedujejo učenje na podatkih strank. Podatki API se izbrišejo v 30 dneh, razen če jih sistem označi zaradi kršitve pravil uporabe (do 2 leti) ali če imate dogovor o ničelni hrambi (ZDR).

**Katera besedila gredo v ZDA**: osnutek sporočila, sporočilo, na katerega starš odgovarja, prejeto sporočilo (samo ob soglasju obeh), obvestilo vrtca z imeni otrok, fotografija računa. Ta besedila lahko posredno vsebujejo podatke o zdravju (na primer »Lana ima vročino«).

**Dodatni ukrepi, ki že veljajo**: privolitev, ločena od ostalih; brez imen staršev in e-naslovov; šifrirana povezava; kratka hramba; uporabnik vidi, kdaj uporablja AI.

**Možnosti, če pravnik oceni, da SCC ne zadošča**

1. **Claude prek AWS Bedrock v Frankfurtu (eu-central-1).** Podatki ostanejo v EU, AWS je v DPF. Cena je drugačna kot pri Anthropicu; spremeni se samo odjemalec v funkciji `ai`. [Verjetno]
2. **Dogovor o ničelni hrambi (ZDR) z Anthropicom.** Za manjše stranke ga je težje dobiti. [Ugibam]
3. **AI za sporočila izklopiti**, obdržati samo branje računov in obvestil vrtca, kjer je manj občutljivih podatkov. Nastavitev v kodi.

## Odprta vprašanja za pravnika

1. Ali zadošča privolitev **enega** starša za vnos podatkov o zdravju otroka, kadar imata starša skupno starševsko skrb?
2. Ali je soglasje obeh staršev za »Bistvo« prava rešitev za besedilo drugega starša ali zadošča zakoniti interes prejemnika?
3. Hramba sporočil po izbrisu računa: ostanejo drugemu staršu kot del zapisa. Ali to zdrži pri zahtevi za izbris (17. člen, izjema za uveljavljanje pravnih zahtevkov)?
4. Ali sta SCC in ocena prenosa dovolj za AI, ali naj uporabimo Bedrock v EU?
5. Pogoji uporabe (jih še ni): odgovornost, AI predlogi niso pravni ali psihološki nasvet, uporaba zapisa na sodišču.
6. Ocena učinka (DPIA) je po našem mnenju obvezna: posebne vrste podatkov, otroci, nova tehnologija (AI). Preverite seznam Informacijskega pooblaščenca.
7. Ali je aplikacija »storitev informacijske družbe« za otroke (8. člen)? Uporabljajo jo odrasli, zato po našem mnenju ne. [Ugibam]

## Česa aplikacija še nima

- **Izbris računa v aplikaciji.** Zdaj ga na zahtevo izvede administrator. Apple ga zahteva za objavo v App Store.
- **Pogoji uporabe.**
- **Evidenca dejavnosti obdelave** (30. člen GDPR): tabela obdelovalcev zgoraj je dober začetek.

## Viri

- [Anthropic: Data Processing Addendum](https://www.anthropic.com/legal/data-processing-addendum)
- [Sonomos: status DPF za Anthropic, OpenAI in Google](https://sonomos.ai/blog/anthropic-openai-google-dpf-sccs-2026/)
- [Heuking: Anthropic Claude v podjetju, varstvo podatkov](https://www.heuking.de/en/news-events/newsletter-articles/detail/anthropic-claude-in-the-enterprise-data-protection-and-compliance-requirements-for-the-use-of-generative-ai.html)
- [Janus Compliance: Claude API in GDPR glede na lokacijo](https://www.januscompliance.co.uk/blog/is-the-claude-api-gdpr-compliant-2026)
- [Aurum Consulting: Claude, DPA, učenje in obdelava v EU](https://aurum-consulting.de/en/2026/claude-gdpr/)
- [formation-claude-ia: hramba podatkov pri Anthropicu za podjetja v EU](https://formation-claude-ia.fr/en/blog/anthropic-data-retention-business/)
- [Companyscope: Anthropic (nasprotna trditev o DPF)](https://companyscope.io/vendors/anthropic)
- [Sklep Komisije o okviru EU-ZDA (EU) 2023/1795](https://eur-lex.europa.eu/eli/dec_impl/2023/1795)
- [IAPP: vprašanja poslancev EP o Anthropicu](https://iapp.org/news/a/meps-question-anthropic-s-eu-standing-discuss-digital-sovereignty)
