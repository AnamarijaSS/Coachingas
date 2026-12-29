import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, Card, Eyebrow, H1, H2, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { cleanCode, rememberInvite } from '@/lib/povabilo';

// Odpre se iz povezave v povabilu: https://nestalong.app/povabilo?koda=...
export default function Povabilo() {
  const { koda } = useLocalSearchParams<{ koda?: string }>();
  const { session, family } = useApp();
  const code = cleanCode(typeof koda === 'string' ? koda : '');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    rememberInvite(code).finally(() => setReady(true));
  }, [code]);

  return (
    <Screen>
      <Eyebrow>Nestalong</Eyebrow>
      <H1>Povabljeni ste</H1>
      <P muted>
        Nekdo iz vaše družine vas je povabil v Nestalong. Tu na enem mestu urejate urnik, dogovore in pomembne podatke o otrocih.
      </P>
      <Card>
        {code ? (
          <>
            <H2>Vaša koda: {code}</H2>
            <P small muted>Zapomnili smo si jo, zato vam je ne bo treba prepisovati.</P>
          </>
        ) : (
          <P>V povezavi manjka koda. Vpišete jo lahko po prijavi, najdete pa jo v sporočilu s povabilom.</P>
        )}
        {family ? (
          <>
            <P>Že ste člani družine {family.name}. Vsak račun je lahko v eni družini.</P>
            <Button title="Odpri Nestalong" onPress={() => router.replace('/pregled')} />
          </>
        ) : session ? (
          <Button title="Pridruži se družini" disabled={!ready} onPress={() => router.replace('/zacetek')} />
        ) : (
          <>
            <P small>Najprej ustvarite svoj račun. Traja minuto in je brezplačen.</P>
            <Button title="Ustvari račun" disabled={!ready} onPress={() => router.replace('/prijava?nov=1')} />
            <Button variant="link" title="Že imate račun? Prijavite se" disabled={!ready} onPress={() => router.replace('/prijava')} />
          </>
        )}
      </Card>
    </Screen>
  );
}
