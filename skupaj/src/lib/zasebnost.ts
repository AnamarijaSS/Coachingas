// Politika zasebnosti, kot jo prikaže aplikacija (zaslon /zasebnost).
// Ob spremembi popravite tudi docs/politika-zasebnosti.md in zvišajte privacy_version v app_settings.

export const PRIVACY_VERSION = '2026-12';

/** Dokler je true, aplikacija označi politiko kot osnutek. Po pregledu pravnika in vpisu podatkov podjetja nastavite na false. */
export const PRIVACY_DRAFT = true;

export const PRIVACY_SECTIONS: { title: string; items: string[] }[] = [
  {
    "title": "Kdo upravlja vaše podatke",
    "items": [
      "Upravljavec podatkov v aplikaciji Nestalong je Anamarija Škof s.p., Jurovski Dol 160, 2223 Jurovski Dol, Slovenija, matična številka [MATIČNA ŠTEVILKA]. Za vprašanja o zasebnosti in uveljavljanje pravic pišite na info@anamarijaskof.com."
    ]
  },
  {
    "title": "Katere podatke obdelujemo",
    "items": [
      "Račun: ime, e-naslov, šifrirano geslo, čas sprejema te politike in čas soglasja za AI pomoč.",
      "Družina: ime družine, člani in njihove vloge (starš, skrbnik, strokovnjak), povabila.",
      "Koledar: urnik bivanja, prošnje za zamenjavo dni in odgovori nanje, dogodki.",
      "Sporočila: besedilo, čas pošiljanja in branja. Sporočil ni mogoče urediti ali izbrisati, ker so zapis, na katerega se lahko starša zaneseta.",
      "Stroški: opis, znesek, datum, delitev, fotografije računov in potrditve drugega starša.",
      "Kartoteka otrok: ime, datum rojstva, šola ali vrtec, velikosti, kontakti in podatki o zdravju (alergije, zdravila, zdravnik). Podatki o zdravju so posebna vrsta osebnih podatkov.",
      "Naročnina: stanje naročnine in oznaka stranke pri ponudniku plačil. Podatkov o plačilni kartici ne vidimo in ne hranimo.",
      "Obvestila: žeton naprave za obvestila na telefon in vaše nastavitve obvestil.",
      "AI pomoč: število uporab na mesec in povzetki prejetih sporočil, ki ste jih zahtevali.",
      "Dnevnik sprememb: kdo je kdaj spremenil kartoteko, koledar ali stroške."
    ]
  },
  {
    "title": "Zakaj in na kateri pravni podlagi",
    "items": [
      "Delovanje aplikacije in naročnina: pogodba z vami (6. člen GDPR, točka b prvega odstavka).",
      "Podatki o zdravju otrok: vaša izrecna privolitev kot zakonitega zastopnika otroka (9. člen GDPR, točka a drugega odstavka). Privolitev daste ob ustvarjanju računa in jo lahko kadar koli prekličete tako, da te podatke izbrišete iz kartoteke.",
      "AI pomoč: vaša izrecna privolitev, ločena od ostalih (6. člen, točka a, in 9. člen, točka a, GDPR). Brez nje aplikacija deluje v celoti, le brez AI pomoči.",
      "Računi in knjigovodstvo: zakonska obveznost (6. člen, točka c).",
      "Varnost, preprečevanje zlorab in obvestila o delovanju storitve: zakoniti interes (6. člen, točka f).",
      "Podatkov ne prodajamo, ne uporabljamo za oglaševanje in z njimi ne profiliramo staršev."
    ]
  },
  {
    "title": "AI pomoč",
    "items": [
      "AI pomoč je neobvezna. Vklopite jo ob ustvarjanju računa ali kadar koli v Več › Obvestila in AI pomoč, in jo tam tudi izklopite.",
      "AI samo predlaga. Sporočila pošlje, strošek shrani in dogodek doda vedno starš. AI nikoli ne spremeni ali skrije prejetega sporočila; izvirnik ostane viden.",
      "Ko uporabite AI pomoč, ponudniku Anthropic PBC (ZDA) pošljemo samo besedilo, ki se obdeluje: vaš osnutek in po potrebi sporočilo, na katerega odgovarjate, prejeto sporočilo, besedilo obvestila vrtca ali šole z imeni otrok ali fotografijo računa. Imen staršev in e-naslovov ne pošljemo.",
      "Bistvo prejetega sporočila je na voljo samo, če sta AI pomoč vklopila oba starša, saj gre za besedilo pošiljatelja.",
      "Anthropic po pogodbi podatkov ne uporablja za učenje modelov in jih izbriše v 30 dneh. Daljša hramba, do dveh let, je mogoča le, če njihov sistem vsebino označi zaradi kršitve pravil uporabe.",
      "Vsak starš vidi, ali drugi starš uporablja AI pomoč."
    ]
  },
  {
    "title": "Kdo obdeluje podatke za nas",
    "items": [
      "Supabase Inc.: baza podatkov, prijava in shranjevanje datotek. Podatki so na strežnikih na Irskem (EU).",
      "Stripe Payments Europe Ltd. (Irska): plačila in računi.",
      "Anthropic PBC (ZDA): AI pomoč, samo če ste jo vklopili.",
      "650 Industries Inc. (Expo, ZDA) ter Apple in Google: dostava obvestil na telefon. Obvestila ne vsebujejo besedila sporočil.",
      "Sendinblue SAS (Brevo, Francija): e-pošta za potrditev računa, novo geslo in obvestila po e-pošti (samo naslov novosti, nikoli besedilo sporočil).",
      "Vercel Inc. (ZDA): objava spletne različice aplikacije.",
      "Z vsemi imamo pogodbo o obdelavi osebnih podatkov. Smejo jih obdelovati samo po naših navodilih."
    ]
  },
  {
    "title": "Prenos podatkov izven EU",
    "items": [
      "Podatki se hranijo v EU. V ZDA se prenesejo besedila za AI pomoč (Anthropic), podatki za dostavo obvestil (Expo, Apple, Google) in v omejenem obsegu podatki za plačila (Stripe) ter tehnična podpora ponudnikov.",
      "Prenos temelji na standardnih pogodbenih klavzulah Evropske komisije ali na okviru EU-ZDA za zasebnost podatkov, kadar je ponudnik vanj vključen. Za AI pomoč so podlaga standardne pogodbene klavzule v pogodbi o obdelavi s ponudnikom Anthropic.",
      "Kopijo zaščitnih ukrepov dobite na zahtevo na info@anamarijaskof.com."
    ]
  },
  {
    "title": "Kdo vidi vaše podatke v aplikaciji",
    "items": [
      "Drugi starš vidi vse skupne podatke družine: koledar, sporočila, stroške in kartoteko otrok.",
      "Drug skrbnik, na primer varuška ali sorodnik, vidi samo koledar in kartoteko otrok. Sporočil in stroškov ne vidi.",
      "Strokovnjak, na primer coach ali mediator, ki ga povabi starš, lahko vse samo bere.",
      "Naši sodelavci do vsebine dostopajo samo, kadar je to nujno za podporo, ki jo zahtevate, ali za varnost storitve."
    ]
  },
  {
    "title": "Koliko časa hranimo podatke",
    "items": [
      "Podatke hranimo, dokler imate račun. Brez naročnine jih lahko še naprej berete in izvozite.",
      "Ko izbrišete račun, izbrišemo vaše osebne podatke. Sporočila, ki ste jih poslali, in skupni zapisi družine ostanejo drugemu staršu na voljo, saj so del njegovega zapisa; vaše ime pri njih ostane.",
      "Račune za plačilo hranimo 10 let, kot zahteva zakon o davku na dodano vrednost.",
      "Žeton naprave izbrišemo, ko se odjavite ali odstranite aplikacijo."
    ]
  },
  {
    "title": "Vaše pravice",
    "items": [
      "Pravica do dostopa, popravka, izbrisa, omejitve obdelave, prenosljivosti in ugovora. Sporočila lahko kadar koli izvozite v PDF.",
      "Račun izbrišete sami v aplikaciji: Več › Izbris računa. Izbriše se takoj, skupaj z e-naslovom, imenom, nastavitvami in napravami za obvestila, plačana naročnina pa se prekliče. Če ste v družini sami, se izbriše tudi cela družina. Lahko pa pišete na info@anamarijaskof.com in račun izbrišemo v 30 dneh.",
      "Privolitev za AI pomoč ali za podatke o zdravju lahko kadar koli prekličete. Preklic ne vpliva na obdelavo pred njim.",
      "Izbrisa sporočil ne moremo izvesti, ker bi s tem posegli v zapis drugega starša. Kadar zahteva izbrisa velja tudi zanje, se odločimo za vsak primer posebej.",
      "Na zahtevo odgovorimo v enem mesecu. Pišite na info@anamarijaskof.com.",
      "Pritožbo lahko vložite pri Informacijskem pooblaščencu, Dunajska cesta 22, 1000 Ljubljana, gp.ip@ip-rs.si, www.ip-rs.si."
    ]
  },
  {
    "title": "Otroci",
    "items": [
      "Aplikacijo uporabljajo odrasli. Podatke o otrocih vnašajo starši, ki so njihovi zakoniti zastopniki."
    ]
  },
  {
    "title": "Varnost",
    "items": [
      "Povezave so šifrirane. Pravila dostopa so zapisana v bazi, zato jih aplikacija ne more obiti. Vsako sporočilo je povezano s prejšnjim s kontrolno vsoto, zato se vidi, če bi kdo poskušal spremeniti zapis."
    ]
  },
  {
    "title": "Spremembe te politike",
    "items": [
      "Ob bistveni spremembi vas obvestimo v aplikaciji in vas prosimo, da novo različico sprejmete. Trenutna različica: 2026-12."
    ]
  }
];
