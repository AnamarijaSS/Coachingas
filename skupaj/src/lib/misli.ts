// Misel dneva: kratka, preprosta, brez nasvetov z dvignjenim prstom.
// Napisane za Nestalong, ne citati. Brez oblik v preteklem času, da ne določajo spola.
export const MISLI: string[] = [
  'Otroci si ne zapomnijo popolnih dni. Zapomnijo si, kdo jih je poslušal.',
  'Danes je dovolj, da naredite eno stvar dobro.',
  'Kratko sporočilo je pogosto najbolj prijazno sporočilo.',
  'Mir doma se začne z enim mirnim stavkom.',
  'Ni treba, da se strinjata o vsem. Dovolj je, da se strinjata o otrocih.',
  'Dober dan ni dan brez skrbi. Je dan, ko skrb ni sama.',
  'Otrok ne potrebuje dveh enakih domov. Potrebuje dva varna.',
  'Če ne veste, kaj odgovoriti, je »Hvala, preverim« čisto dober odgovor.',
  'Tudi vi potrebujete odmor. Utrujen starš je še vedno dober starš.',
  'Majhni dogovori, držani vsak teden, zgradijo veliko zaupanja.',
  'Danes poskusite poslušati malo dlje, preden odgovorite.',
  'Otroci rastejo v tišini med prepiri in v smehu med obroki. Izberite smeh, kadar lahko.',
  'Ni vam treba biti popolni. Dovolj je, da ste prisotni.',
  'Dobro pripravljena torba je ljubezen, ki je nihče ne opazi. Otrok jo vseeno čuti.',
  'Vsak dan, ko otrok ve, kje bo spal, je dober dan.',
  'Sočutje do sebe ni sebičnost. Je gorivo za vse, kar daste drugim.',
  'Včasih je najboljša odločitev ta, da odločitev počaka do jutri.',
  'Otrok ne posluša, kaj rečemo o drugem staršu. Posluša, kako to rečemo.',
  'Spremembe so težke tudi za odrasle. Bodite nežni z vsemi, tudi s seboj.',
  'Dovolj je en globok vdih pred pošiljanjem.',
  'Red v koledarju pomeni manj vprašanj v glavi.',
  'Ko otroku rečete »mama in oče te imata rada«, mu podarite tla pod nogami.',
  'Ni vsak dan za velike pogovore. Nekateri so samo za skupno večerjo.',
  'Hvaležnost za majhne stvari naredi velike stvari lažje.',
  'Ni vam treba zmagati v pogovoru. Pomembno je, da otroci ne izgubijo.',
  'Danes vprašajte otroka, kaj ga je nasmejalo.',
  'Mirnost ni šibkost. Je odločitev, ki jo sprejmete vsak dan znova.',
  'Kar je zapisano, ni treba več nositi v glavi.',
  'Počasi je tudi hitrost. Posebej, ko gre za ljudi.',
  'Otroci se učijo popravljati napake, ko vidijo, da jih popravljamo tudi mi.',
  'Ne pozabite piti vode in se včasih usesti.',
  'Dober dogovor je tisti, ki ga lahko držita oba.',
  'Prehodi med domovoma so za otroka veliki. Lep pozdrav jih naredi manjše.',
  'Vsak starš ima svoj način. Otroci zmorejo oba.',
  'Danes je dovolj dobro, kar je dovolj dobro.',
  'Prijaznost do drugega starša je pogosto največje darilo otroku.',
  'Ko je težko, se spomnite, zakaj to počnete.',
  'Tudi drobni napredek je napredek.',
  'Otrok, ki sme imeti rad oba starša, ima eno skrb manj.',
  'Pred odgovorom se vprašajte: bo to čez en teden še pomembno?',
  'Nekatere dneve je uspeh že to, da so vsi siti in na toplem.',
  'Meje niso zidovi. So ograje, ki varujejo vrt.',
  'Kar danes ne gre, bo morda šlo jutri.',
  'Otrok potrebuje vašo pozornost bolj kot vaše načrte.',
  'Smeh ob zajtrku je dober začetek za vse.',
  'Zaupanje se gradi iz besed, ki jih držimo.',
  'Vzemite si pet minut zase. Družina bo počakala.',
  'Ni vam treba vsega rešiti danes.',
  'Otroci potrebujejo starša, ki se ne borita. Tudi kadar se ne strinjata.',
  'Lepa beseda ne stane nič, otroku pa veliko pomeni.',
  'Dva doma sta lahko eno ljubeče okolje.',
  'Danes otroku povejte nekaj, kar dobro zna.',
  'Ko ste utrujeni, je dovolj, da ste prijazni.',
  'Jasen dogovor je prijaznejši od nejasne obljube.',
  'Tudi vi rastete, ne samo otroci.',
  'Mir je včasih tišina, ki si jo podarite sami.',
  'Otroci ne štejejo ur, ki jih preživijo z vami. Čutijo jih.',
  'Danes je nov dan in nov začetek.',
  'Pohvalite se za nekaj, kar vam je danes uspelo.',
  'Skupaj za otroke, tudi ko nista več skupaj.',
];

/** Dodatne misli glede na to, kako starš sam opiše odnos (zasebna izbira). */
export const MISLI_ODNOS: Record<'sodelujeva' | 'tezko' | 'razhod', string[]> = {
  sodelujeva: [
    'Dober dogovor danes je lepa zgodba, ki jo bodo otroci nekoč pripovedovali.',
    'Pohvalite drugega starša za nekaj, kar dobro naredi. Otroci to slišijo.',
    'Skupen rojstni dan ali nastop je darilo, ki ga otrok nosi dolgo.',
    'Ko gre dobro, je to vredno opaziti. Tudi to je del dogovora.',
    'Danes je dober dan, da vprašate: kaj bi nama naslednji teden olajšalo?',
    'Skupna pravila v obeh domovih otrokom dajo občutek, da je svet en.',
    'Dobro sodelovanje ni samoumevno. Je nekaj, kar gradita oba.',
    'Kratek »hvala« drugemu staršu odpre vrata za lažje pogovore.',
    'Otroci, ki vidijo starša, da se dogovarjata, se naučijo, kako se dogovarja.',
    'Včasih je najlepše, da se dogovorita kar o majhni stvari, na primer o sladoledu po dejavnosti.',
    'Ko si zaupata pri drobnih stvareh, so velike lažje.',
    'Danes delite z drugim staršem eno lepo stvar, ki jo je otrok rekel.',
  ],
  tezko: [
    'Na težko sporočilo ni treba odgovoriti takoj. Odgovorite, ko ste mirni.',
    'Držite se dejstev in otrok. Ostalo lahko počaka.',
    'Ne morete nadzorovati drugega starša. Lahko pa izberete svoj odgovor.',
    'En miren odgovor ne reši vsega. Ne doda pa novega ognja.',
    'Ni vam treba braniti vsake besede. Otroci potrebujejo mir, ne zmago.',
    'Meja je lahko prijazna in trdna hkrati.',
    'Preden pošljete, preberite sporočilo, kot bi ga čez leta bral vaš otrok.',
    'Danes je dovolj, da se dogovorita o eni stvari.',
    'Tudi če pogovor ni lahek, je lahko kratek in vljuden.',
    'Kar ste zapisali mirno, vam bo čez čas v ponos.',
    'Ko čutite jezo, je to znak, da vam je mar. Usmerite jo v dobro za otroke.',
    'Ne vsak dan, a vedno znova: otroci najprej.',
  ],
  razhod: [
    'Žalost po razhodu ni napaka. Je del poti.',
    'Danes poskrbite zase vsaj toliko, kot poskrbite za druge.',
    'Razdalja do nekdanjega partnerja je lahko skrb za otroke, ne beg od njih.',
    'Ni vam treba čutiti miru, da bi ravnali mirno.',
    'Pokličite nekoga, ki vas ima rad. Ni vam treba biti sam ali sama.',
    'Dnevi so različni. Nekateri so samo za to, da jih preživimo.',
    'Ko otroci niso pri vas, smete počivati brez slabe vesti.',
    'Kar je bilo med vama, ni treba rešiti danes. Danes je dovolj dogovor o otrocih.',
    'Sporočila lahko berete enkrat na dan. Mir je tudi del starševstva.',
    'Novo poglavje ni izbris prejšnjega. Je nov začetek za vse.',
    'Bodite nežni s seboj. Zmorete več, kot čutite ta trenutek.',
    'Otroci ne potrebujejo, da ste močni ves čas. Potrebujejo, da ste tukaj.',
  ],
};

/**
 * Ista misel ves dan, naslednji dan nova. Brez izbire odnosa iz splošnega seznama;
 * z izbiro so misli za ta odnos v izboru dvakrat, zato se pokažejo pogosteje.
 */
export function mislDneva(odnos?: 'sodelujeva' | 'tezko' | 'razhod' | null, d = new Date()): string {
  const extra = odnos ? MISLI_ODNOS[odnos] : [];
  const pool = [...MISLI, ...extra, ...extra];
  const start = new Date(d.getFullYear(), 0, 0);
  const day = Math.floor((d.getTime() - start.getTime()) / 86400000);
  // Korak 11 (tuje število dolžinama 60 in 84) gre čez vse misli, zaporedni dnevi pa si niso podobni.
  return pool[(day * 11 + d.getFullYear()) % pool.length];
}
