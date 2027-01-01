import { router } from 'expo-router';
import { Button, Card, H1, H2, P, Screen } from '@/components/ui';

// Javna stran za pomoč: naslov za podporo v App Store in navodila za izbris računa za Google Play.
export default function Pomoc() {
  return (
    <Screen>
      <H1>Pomoč za Nestalong</H1>
      <P muted>Nestalong je skupni koledar, sporočila z zapisom in stroški za starša, ki ne živita skupaj.</P>
      <Card>
        <H2>Kontakt</H2>
        <P small>Pišite na info@anamarijaskof.com. Odgovorimo v dveh delovnih dneh.</P>
        <P small muted>Anamarija Škof s.p., Jurovski Dol 160, 2223 Jurovski Dol, Slovenija</P>
      </Card>
      <Card>
        <H2>Kako izbrišem račun</H2>
        <P small>V aplikaciji odprite Več › Izbris računa, vpišite IZBRIŠI in potrdite. Račun se izbriše takoj, skupaj z e-naslovom, imenom, nastavitvami in napravami za obvestila. Plačana naročnina se prekliče.</P>
        <P small>Sporočila, stroški in spremembe, ki ste jih zapisali v skupno družino, ostanejo drugemu staršu, ker so del vajinega skupnega zapisa. Pri njih piše »Izbrisan račun«. Če ste v družini sami, se izbriše tudi cela družina.</P>
        <P small>Če aplikacije nimate več, pišite z e-naslova računa na info@anamarijaskof.com z zadevo »Izbris računa«. Račun izbrišemo v 30 dneh.</P>
      </Card>
      <Card>
        <H2>Pogosta vprašanja</H2>
        <P small>Kaj se zgodi po preizkusu? Zapise lahko še naprej berete in izvozite. Za pisanje potrebujete naročnino.</P>
        <P small>Kje so podatki? Na strežnikih v EU. Več v politiki zasebnosti.</P>
      </Card>
      <Button variant="secondary" title="Politika zasebnosti" onPress={() => router.push('/zasebnost')} />
    </Screen>
  );
}
