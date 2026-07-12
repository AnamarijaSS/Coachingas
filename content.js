/**
 * All visible site copy lives here, keyed by language.
 * To add English later: add an `en` key with the same shape and
 * wire up a language switcher that passes 'en' to renderSite() in script.js.
 */
const SITE_CONTENT = {
  sl: {
    meta: {
      lang: "sl"
    },
    calendlyUrl: "https://calendly.com/anamarija-skof-sabler/1-1-coaching",
    email: "anamarija.sabler@gmail.com",
    skipLinkLabel: "Preskoči na vsebino",
    logoLabel: "Anamarija Škof",
    navCtaLabel: "Rezervirajte Discovery Call",
    navToggleLabel: "Odpri meni",

    nav: [
      { href: "#za-koga", label: "Za koga" },
      { href: "#pristop", label: "Pristop" },
      { href: "#programi", label: "Programi" },
      { href: "#o-meni", label: "O meni" },
      { href: "#proces", label: "Proces" },
      { href: "#faq", label: "FAQ" },
      { href: "#kontakt", label: "Kontakt" }
    ],

    hero: {
      eyebrow: "Anamarija Škof, PMP® — Executive & Leadership Coach",
      titleLines: ["Vodenje,", "ki zdrži pritisk."],
      subtitle: "Več kot 10 let vodenja kompleksnih IT projektov. Coaching pristop, grajen na strukturi, ne na sloganih — za vodje in strokovnjake, ki nosijo odgovornost za ljudi, sisteme in rezultate.",
      ctaPrimary: "Rezervirajte Discovery Call",
      ctaSecondary: "Oglejte si programe",
      imgSrc: "assets/anamarija-portrait.jpg",
      imgAlt: "Anamarija Škof, Executive & Leadership Coach"
    },

    zaKoga: {
      eyebrow: "Za koga",
      heading: "Za posameznike, ki vodijo. In za podjetja, ki razvijajo vodje.",
      audiences: [
        {
          title: "Posamezniki",
          subtitle: "Senior vodje in strokovnjaki",
          points: [
            { label: "Odgovornost brez podpore", desc: "Vodite ljudi in projekte, a odločitve pogosto sprejemate sami. Coaching vam da prostor za premislek, ki ga v vsakdanjem tempu zmanjka." },
            { label: "Vodenje skozi spremembe", desc: "Reorganizacije, rast, negotovost — potrebujete jasnost, ne dodatnih teorij o spremembah." },
            { label: "Preobremenjenost sposobnih ljudi", desc: "Tisti, ki največ zmorejo, dobijo največ nalog. Naučite se voditi, ne da bi izgoreli." }
          ]
        },
        {
          title: "Podjetja",
          subtitle: "HR in vodje razvoja kadrov",
          points: [
            { label: "Razvoj vodij, ki se pozna", desc: "Ne še en seminar. Strukturiran program z merljivimi izidi za vodstveni kader." },
            { label: "Podpora med tranzicijami", desc: "Nov vodja, nova ekipa, nova strategija — coaching skrajša čas prilagajanja." },
            { label: "Team coaching za agilne ekipe", desc: "Izkušnje iz mednarodnega tehnološkega okolja — vodenih šest agilnih razvojnih ekip." }
          ]
        }
      ]
    },

    pristop: {
      eyebrow: "Pristop",
      heading: "Trije stebri, na katerih gradim sodelovanje.",
      pillars: [
        { num: "I", title: "Strateška jasnost", desc: "Več kot 10 let vodenja kompleksnih IT projektov (PMP®) pomeni, da razumem, kako se odločitve sprejemajo pod pritiskom rokov, virov in politike podjetja. Coaching gradim na tej realnosti, ne na teoriji." },
        { num: "II", title: "Vedenjska sprememba", desc: "Z orodji NLP Master Coach delam z vzorci vedenja — ne le z nasveti. Prepoznava, kaj vas dejansko zaustavlja, in to spremeniva, ne le poimenujeva." },
        { num: "III", title: "Merljiv napredek", desc: "Vsak cikel ima jasno opredeljen cilj, strukturo srečanj in zaključno evalvacijo. Napredek je viden — vam in vaši organizaciji." }
      ]
    },

    programi: {
      eyebrow: "Programi",
      heading: "Strukturirani cikli, ne posamezna srečanja brez smeri.",
      b2cHeading: "Za posameznike",
      founderNote: "Uvodna cena velja za celoten izbrani paket.",
      vatNote: "Cene vključujejo DDV.",
      forWhomLabel: "Za koga",
      includesLabel: "Vključuje",
      outcomeLabel: "Izid",
      regularPricePrefix: "redna cena",
      discountNote: "Uvodna cena ob zagonu prakse — za prvih 10 klientk",
      b2cPrograms: [
        {
          name: "Discovery Call",
          meta: "45 minut · brezplačno",
          price: "0 €",
          isFree: true,
          hasDiscount: false,
          forWhom: "Za vsakogar, ki razmišlja o coachingu, a še ni prepričan, ali je pravi korak.",
          includes: ["Pogovor o vaši situaciji in ciljih", "Ocena ujemanja in pristopa", "Brez obveznosti za nadaljevanje"],
          outcome: "Jasnost, ali in kako lahko sodelujeva naprej.",
          cta: "Rezervirajte termin"
        },
        {
          name: "Posamezno srečanje",
          meta: "60 minut",
          regularPrice: "140 €",
          price: "105 €",
          isFree: false,
          hasDiscount: true,
          forWhom: "Za konkreten izziv, ki ga želite obravnavati v enem poglobljenem srečanju.",
          includes: ["Eno 60-minutno srečanje", "Delo na enem konkretnem vprašanju", "Zapisan povzetek dogovorjenih korakov"],
          outcome: "Jasen naslednji korak pri aktualnem izzivu.",
          cta: "Rezervirajte termin"
        },
        {
          name: "Leadership Sprint",
          meta: "4 srečanja · 2 meseca",
          regularPrice: "520 €",
          price: "390 €",
          isFree: false,
          hasDiscount: true,
          forWhom: "Za vodje, ki potrebujejo fokusirano podporo pri konkretnem izzivu.",
          includes: ["4 individualna srečanja na 2 tedna", "Delo na enem jasno opredeljenem cilju", "Orodja za takojšnjo uporabo med srečanji"],
          outcome: "Konkretna sprememba pri enem ključnem izzivu vodenja.",
          cta: "Rezervirajte Discovery Call"
        },
        {
          name: "Leadership Transition",
          meta: "8 srečanj · 4 mesece",
          regularPrice: "990 €",
          price: "750 €",
          isFree: false,
          hasDiscount: true,
          forWhom: "Za vodje v prehodu — nova vloga, večja ekipa, nova odgovornost.",
          includes: ["8 srečanj v strukturiranem ciklu", "Delo na vedenjskih vzorcih in strateški jasnosti", "Vmesni pregled napredka"],
          outcome: "Samozavestno prevzeta nova vloga, z jasnim načinom vodenja.",
          cta: "Rezervirajte Discovery Call"
        }
      ],
      b2bHeading: "Za podjetja",
      b2bNote: "Korporativni programi in team coaching — obseg in cena po dogovoru glede na velikost in cilje organizacije.",
      b2bPriceLabel: "Cena po dogovoru",
      b2bCta: "Kontaktirajte me",
      b2bPrograms: [
        {
          name: "Individualni program za vodjo",
          meta: "3–6 mesecev · sponzorirano s strani podjetja",
          forWhom: "Za vodje, katerih razvoj podjetje financira kot del strateške investicije.",
          includes: ["Strukturiran cikel srečanj skozi 3–6 mesecev", "Delo na strateški jasnosti in vedenjskih vzorcih", "Dogovorjeno poročanje o napredku HR-ju"],
          outcome: "Vodja z jasnejšim, bolj vzdržnim načinom vodenja."
        },
        {
          name: "Team coaching / delavnica",
          meta: "enodnevna ali poldnevna",
          forWhom: "Za agilne ali vodstvene ekipe, ki potrebujejo skupni premik v načinu sodelovanja.",
          includes: ["Poldnevna ali enodnevna delavnica na lokaciji ali online", "Prilagojena tematika glede na izziv ekipe", "Konkretni dogovori za naprej"],
          outcome: "Ekipa z jasnejšimi dogovori o sodelovanju in vodenju."
        },
        {
          name: "Mesečno partnerstvo",
          meta: "retainer za leadership podporo",
          forWhom: "Za HR oddelke, ki gradijo dolgoročno podporo vodstvenemu kadru.",
          includes: ["Redna mesečna dostopnost za vodstveni kader", "Kombinacija individualnega in team coachinga", "Letni pregled razvoja vodij"],
          outcome: "Trajna, vgrajena podpora razvoju vodij v organizaciji."
        }
      ]
    },

    oMeni: {
      eyebrow: "O meni",
      heading: "Anamarija Škof",
      paragraphs: [
        "Anamarija Škof je izvršna in vodstvena coachinja s certifikatom PMP® in več kot 10 leti izkušenj pri vodenju kompleksnih IT projektov v srednji in vzhodni Evropi. Vodila je programe v okoljih, kjer roki, proračuni in pričakovanja niso bili predmet pogajanj.",
        "Kot agilna coachinja pri mednarodnem tehnološkem podjetju je vodila šest razvojnih ekip skozi spremembe načina dela, vodenja in sodelovanja. Njeno razumevanje organizacijskih sistemov je nadgrajeno z usposabljanjem NLP Master Coach, kar ji omogoča delo tako s strukturo podjetja kot z vzorci posameznika.",
        "Ta kombinacija — vodstvena izkušnja, agilni coaching in vedenjsko znanje — je redka. In je razlog, da njene stranke ne odnesejo le nasvetov, ampak spremembo, ki zdrži."
      ],
      imgSrc: "assets/anamarija-portrait.jpg",
      imgAlt: "Anamarija Škof pri delu",
      credentials: ["PMP®", "NLP Master Coach", "10+ let vodenja IT projektov", "Agilni coach — 6 vodenih ekip"]
    },

    proces: {
      eyebrow: "Kako poteka sodelovanje",
      heading: "Štirje koraki, jasna struktura.",
      steps: [
        { num: "01", title: "Discovery Call", desc: "Brezplačen 45-minutni pogovor o vaši situaciji in ciljih." },
        { num: "02", title: "Predlog programa", desc: "Na podlagi pogovora predlagam program, ki ustreza cilju in časovnici." },
        { num: "03", title: "Strukturiran cikel", desc: "Srečanja potekajo na 2 tedna, vsako z jasnim namenom in nalogami vmes." },
        { num: "04", title: "Zaključna evalvacija", desc: "Skupaj pregledava napredek in merljive izide sodelovanja." }
      ]
    },

    testimonials: {
      eyebrow: "Izkušnje",
      heading: "Kaj pravijo o sodelovanju.",
      items: [
        { quote: "Anamarija je bila gonilna sila sprememb — dosledno je izzivala ustaljene vzorce in nas spodbujala izven cone udobja, a vedno z jasnim, metodičnim in premišljenim pristopom.", role: "S. Š., vodja strateškega razvoja, tehnološko podjetje" },
        { quote: "Njeno predhodno znanje s področja vodenja projektov ji je omogočilo dragocene vpoglede v strukturiranje pobud in obvladovanje tveganj. Zato sem se pogosto obračal nanjo pri zahtevnih situacijah.", role: "M. P., vodja razvojne ekipe, mednarodno tehnološko podjetje" },
        { quote: "Anamarija hitro usvaja novo znanje, zna določati prioritete in predvsem — stvari pripelje do konca. Vodila je kompleksne projekte in vzpostavila procese, ki jih upoštevamo še danes.", role: "L. T., COO, mednarodno podjetje" }
      ]
    },

    faq: {
      eyebrow: "Pogosta vprašanja",
      heading: "Odgovori, preden se odločite.",
      items: [
        { q: "Kakšna je razlika med coachingom, mentorstvom in terapijo?", a: "Mentorstvo daje nasvete iz lastnih izkušenj. Terapija zdravi in raziskuje preteklost. Coaching je usmerjen v prihodnost — pomaga vam doseči konkreten cilj z lastnimi viri, ob strukturirani podpori." },
        { q: "Ali je vsebina najinih pogovorov zaupna?", a: "Da. Vsi pogovori so strogo zaupni. Pri korporativnih programih se z naročnikom (HR) deli le dogovorjen napredek, nikoli vsebina srečanj." },
        { q: "Ali sodelujeva v živo ali online?", a: "Oboje. Srečanja v živo potekajo v Mariboru, Celju oziroma po dogovoru. Online sodelovanje je enako učinkovito in pogosto praktičnejše za redna srečanja." },
        { q: "Kako podjetje naroči coaching za zaposlene?", a: "Kontaktirajte me prek e-pošte ali Discovery Calla. Skupaj opredeliva obseg — individualni coaching, team coaching ali retainer — in pripravim predlog s ceno po dogovoru." },
        { q: "Kaj, če po Discovery Callu ugotoviva, da ni ujemanja?", a: "Brez obveznosti. Discovery Call je namenjen prav temu vprašanju. Če ujemanja ni, vam po potrebi priporočim drugo smer ali strokovnjaka." }
      ]
    },

    kontakt: {
      heading: "Naslednji korak",
      subtitle: "Najboljši način, da ugotoviva, ali lahko sodelujeva, je 45-minutni pogovor brez obveznosti.",
      cta: "Rezervirajte Discovery Call",
      name: "Anamarija Škof",
      title: "Executive & Leadership Coach",
      linkedinUrl: "https://www.linkedin.com/in/anamarijaskof/",
      linkedinLabel: "LinkedIn",
      privacyNote: "Ta stran ne uporablja sledilnih piškotkov razen tistih, nujnih za delovanje strani.",
      copyright: "© 2026 Anamarija Škof. Vse pravice pridržane."
    }
  }
};
