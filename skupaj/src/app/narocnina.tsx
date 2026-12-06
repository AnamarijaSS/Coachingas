import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Button, Card, ErrorText, Field, H2, Notice, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { subscriptionText } from '@/lib/subscription-text';
import { errorText, supabase } from '@/lib/supabase';

// Apple zahteva nakup v aplikaciji za digitalne naročnine. Dokler ga ne dodamo,
// na iPhonu plačilo ni ponujeno; naročnina, kupljena na spletu, velja tudi tam.
const PAYMENTS_IN_APP = Platform.OS !== 'ios';

async function openUrl(url: string) {
  if (Platform.OS === 'web') window.location.href = url;
  else await WebBrowser.openBrowserAsync(url);
}

export default function Narocnina() {
  const params = useLocalSearchParams<{ placilo?: string }>();
  const { subscription, hasAccess, priceLabel, refresh } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'pay' | 'portal' | 'code' | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(params.placilo === 'uspesno' ? 'Hvala! Plačilo smo prejeli. Naročnina se aktivira v nekaj sekundah.' : '');

  // Po vrnitvi s plačila Stripe nekaj sekund počaka na potrditev.
  useEffect(() => {
    if (params.placilo !== 'uspesno') return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      refresh();
      if (n >= 5) clearInterval(t);
    }, 2000);
    return () => clearInterval(t);
  }, [params.placilo, refresh]);

  async function invoke(fn: 'create-checkout' | 'billing-portal', kind: 'pay' | 'portal') {
    setError('');
    setBusy(kind);
    try {
      const { data, error: e } = await supabase.functions.invoke(fn, { body: {} });
      if (e) {
        const ctx = (e as { context?: Response }).context;
        const detail = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
        throw new Error(detail?.error ?? e.message);
      }
      if (data?.error) throw new Error(data.error);
      if (data?.url) await openUrl(data.url);
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function redeem() {
    setError('');
    setInfo('');
    if (code.trim().length < 6) return setError('Vpišite darilno kodo.');
    setBusy('code');
    const { error: e } = await supabase.rpc('redeem_code', { p_code: code.trim() });
    setBusy(null);
    if (e) return setError(errorText(e));
    setCode('');
    setInfo('Koda je unovčena. Vaš račun je brezplačen.');
    await refresh();
  }

  const isStripe = subscription?.source === 'stripe' && !!subscription.stripe_customer_id;
  const isComp = subscription?.status === 'comp' && hasAccess;
  const isPaidActive = subscription?.status === 'active' && hasAccess;

  return (
    <Screen>
      <Card>
        <H2>Stanje</H2>
        <P>{subscriptionText(subscription)}</P>
        {!hasAccess && <P small muted>Brez naročnine lahko vse zapise berete in izvozite, ne morete pa dodajati novih.</P>}
      </Card>
      {info ? (
        <Notice tone="ok">
          <P small>{info}</P>
        </Notice>
      ) : null}
      <ErrorText>{error}</ErrorText>

      {!isComp && !isPaidActive && (
        <Card>
          <H2>Letna naročnina</H2>
          <P>{priceLabel} za vsakega starša. Vključuje koledar, sporočila z zapisom, stroške, kartoteko otrok in izvoz.</P>
          <P small muted>Vsak starš plača svojo naročnino, zato nihče ni odvisen od plačila drugega. Preklic je mogoč kadar koli.</P>
          {PAYMENTS_IN_APP ? (
            <Button title="Plačaj s kartico" onPress={() => invoke('create-checkout', 'pay')} loading={busy === 'pay'} />
          ) : (
            <P small>Naročnino uredite v spletni različici aplikacije. Ko je plačana, velja tudi na tem telefonu.</P>
          )}
        </Card>
      )}

      {isStripe && PAYMENTS_IN_APP && (
        <Button
          variant="secondary"
          title="Računi, kartica in preklic"
          onPress={() => invoke('billing-portal', 'portal')}
          loading={busy === 'portal'}
        />
      )}

      {!isComp && (
        <Card>
          <H2>Darilna koda</H2>
          <P small muted>Če ste kodo prejeli od svetovalke, mediatorja ali v pilotnem programu, jo vpišite tukaj.</P>
          <Field label="Koda" value={code} onChangeText={setCode} autoCapitalize="characters" />
          <Button variant="secondary" title="Unovči kodo" onPress={redeem} loading={busy === 'code'} />
        </Card>
      )}
    </Screen>
  );
}
