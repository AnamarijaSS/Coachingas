import { useState } from 'react';
import Politika from '@/components/Politika';
import { Button, Card, Check, ErrorText, Eyebrow, H1, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { unregisterPush } from '@/lib/push';
import { errorText, supabase } from '@/lib/supabase';

// Prikaže se, ko uporabnik še ni sprejel trenutne različice politike zasebnosti.
export default function Soglasje() {
  const { refresh } = useApp();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function accept() {
    setError('');
    setBusy(true);
    const { error: e } = await supabase.rpc('accept_privacy');
    setBusy(false);
    if (e) return setError(errorText(e));
    await refresh();
  }

  return (
    <Screen>
      <Eyebrow>Nestalong</Eyebrow>
      <H1>Politika zasebnosti</H1>
      <P muted>Preden nadaljujete, preberite, kako ravnamo s podatki vaše družine.</P>
      <Politika />
      <Card>
        <Check
          label="Strinjam se s politiko zasebnosti in dovoljujem obdelavo podatkov o zdravju otrok, ki jih vnesem."
          checked={ok}
          onChange={setOk}
        />
        <ErrorText>{error}</ErrorText>
        <Button title="Nadaljuj" onPress={accept} loading={busy} disabled={!ok} />
        <Button
          variant="link"
          title="Odjava"
          onPress={async () => {
            await unregisterPush();
            await supabase.auth.signOut();
          }}
        />
      </Card>
    </Screen>
  );
}
