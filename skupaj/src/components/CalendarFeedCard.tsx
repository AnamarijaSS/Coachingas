// Naročnina na koledar: urnik bivanja, dogodki in dejavnosti v Google, Apple ali Outlook koledarju.
import { useState } from 'react';
import { Linking, Platform, Text } from 'react-native';
import { Button, Card, ErrorText, H2, P, Row } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

const FN_URL = `${(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '')}/functions/v1/koledar`;

export default function CalendarFeedCard() {
  const { family } = useApp();
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load(fresh = false) {
    if (!family) return;
    setError('');
    setInfo('');
    setBusy(true);
    const { data, error: e } = await supabase.rpc('calendar_feed_token', { p_family: family.id, p_new: fresh });
    setBusy(false);
    if (e) return setError(errorText(e));
    setUrl(`${FN_URL}?t=${data as string}`);
    if (fresh) setInfo('Nova povezava je pripravljena. Stara ne deluje več, zato jo v koledarju zamenjajte.');
  }

  async function copy() {
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(url);
      setInfo('Povezava je kopirana. V Google koledarju: Drugi koledarji › + › Z naslova URL › prilepite.');
    } catch {
      setInfo('Povezave ni bilo mogoče kopirati. Označite jo zgoraj in jo kopirajte ročno.');
    }
  }

  return (
    <Card>
      <H2>Koledar v telefonu</H2>
      <P small muted>
        Dnevi, ko so otroci pri vas, predaje, dogodki in dejavnosti se sami prikažejo v vašem koledarju (Google, Apple, Outlook) in se osvežujejo
        nekajkrat na dan. Samo za branje; spremembe vpisujete v Nestalong.
      </P>
      {!url ? (
        <Button variant="secondary" title="Pripravi povezavo za koledar" onPress={() => load(false)} loading={busy} />
      ) : (
        <>
          <Text selectable style={{ fontSize: 12, color: colors.muted, backgroundColor: colors.bgAlt, padding: 10, borderRadius: 10 }}>
            {url}
          </Text>
          <Row>
            <Button flex title="Dodaj v koledar" onPress={() => Linking.openURL(url.replace(/^https:/, 'webcal:'))} />
            {Platform.OS === 'web' && <Button flex variant="secondary" title="Kopiraj" onPress={copy} />}
          </Row>
          <P small muted>
            Povezava je osebna: kdor jo ima, vidi vaš urnik. Ne delite je. Pri zdravniških terminih koledar pokaže samo »Zdravniški termin«.
          </P>
          <Button variant="link" title="Ustvari novo povezavo (stara preneha delovati)" onPress={() => load(true)} />
        </>
      )}
      {info ? <P small>{info}</P> : null}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
