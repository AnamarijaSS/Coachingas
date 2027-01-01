import { useState } from 'react';
import { Button, Card, ErrorText, Field, H2, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { unregisterPush } from '@/lib/push';
import { errorText, supabase } from '@/lib/supabase';

// Izbris računa: zahtevata App Store in Google Play, pravica do izbrisa po GDPR.
export default function Izbris() {
  const { session, subscription } = useApp();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const paid = subscription?.source === 'stripe' && ['active', 'past_due', 'trialing'].includes(subscription.status);

  async function remove() {
    setError('');
    if (confirm.trim().toUpperCase() !== 'IZBRIŠI') return setError('Za potrditev vpišite IZBRIŠI.');
    setBusy(true);
    const { data, error: e } = await supabase.functions.invoke('izbris-racuna', { body: { potrdi: 'IZBRIŠI' } });
    if (e || data?.error) {
      setBusy(false);
      return setError(data?.error ?? errorText(e));
    }
    await unregisterPush().catch(() => {});
    await supabase.auth.signOut();
  }

  return (
    <Screen>
      <P>Račun {session?.user.email} bo izbrisan takoj. Tega ni mogoče razveljaviti.</P>
      <Card>
        <H2>Kaj se izbriše</H2>
        <P small>Vaš e-naslov, ime, prijava, nastavitve obvestil, naprave za obvestila in povezava za koledar. Če ste v družini sami, se izbriše tudi cela družina z vsemi podatki.</P>
        {paid && <P small>Vaša naročnina se prekliče takoj. Nove bremenitve ne bo, že plačano obdobje pa se ne vrne.</P>}
      </Card>
      <Card>
        <H2>Kaj ostane drugemu staršu</H2>
        <P small>Sporočila, stroški in spremembe, ki ste jih zapisali v skupno družino, ostanejo v zapisu drugega starša, ker so del vajinega skupnega dogovora. Pri njih bo pisalo »Izbrisan račun«. Pred izbrisom si lahko zapis shranite v Več › Izvoz sporočil.</P>
      </Card>
      <Field label="Za potrditev vpišite IZBRIŠI" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
      <ErrorText>{error}</ErrorText>
      <Button title="Trajno izbriši račun" onPress={remove} loading={busy} />
      <P small muted>Težave? Pišite na info@anamarijaskof.com in račun izbrišemo v 30 dneh.</P>
    </Screen>
  );
}
