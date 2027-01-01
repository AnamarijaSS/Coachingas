import { router, useLocalSearchParams } from 'expo-router';
import { PAYMENTS_IN_APP } from '@/lib/payments';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, Check, ErrorText, Eyebrow, Field, H1, Notice, P, Row, Screen } from '@/components/ui';
import { errorText, supabase } from '@/lib/supabase';
import { pendingInvite } from '@/lib/povabilo';
import { PRIVACY_VERSION } from '@/lib/zasebnost';

export default function Prijava() {
  const { nov } = useLocalSearchParams<{ nov?: string }>();
  const [mode, setMode] = useState<'login' | 'register'>(nov ? 'register' : 'login');
  const [invited, setInvited] = useState(false);
  useEffect(() => {
    pendingInvite().then((c) => setInvited(!!c));
  }, []);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [privacyOk, setPrivacyOk] = useState(false);
  const [aiOk, setAiOk] = useState(false);
  const [sentTo, setSentTo] = useState('');

  async function submit() {
    setError('');
    setInfo('');
    if (!email.includes('@')) return setError('Preverite e-naslov, nekaj manjka.');
    if (password.length < 8) return setError('Geslo naj ima vsaj 8 znakov.');
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
      } else {
        if (!name.trim()) throw new Error('Kako vam je ime? Vpišite ga, da vas bo drugi starš prepoznal.');
        if (!privacyOk) throw new Error('Preden nadaljujete, potrdite strinjanje s politiko zasebnosti.');
        const { data, error: e } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim(), privacy_version: PRIVACY_VERSION, ai_consent: aiOk } },
        });
        if (e) throw e;
        if (!data.session) setSentTo(email.trim());
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError('');
    setInfo('');
    setBusy(true);
    const { error: e } = await supabase.auth.resend({ type: 'signup', email: sentTo });
    setBusy(false);
    if (e) setError(errorText(e));
    else setInfo('Poslali smo ga še enkrat.');
  }

  async function resetPassword() {
    setError('');
    if (!email.includes('@')) return setError('Vpišite e-naslov zgoraj, pa vam pošljemo povezavo za novo geslo.');
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (e) setError(errorText(e));
    else setInfo('Če imate pri nas račun s tem e-naslovom, vam je povezava za novo geslo že na poti.');
  }

  if (sentTo) {
    return (
      <Screen>
        <Eyebrow>Nestalong</Eyebrow>
        <H1>Še en korak</H1>
        <Card>
          <P>Na {sentTo} smo vam poslali sporočilo. Kliknite povezavo v njem in vaš račun bo pripravljen.</P>
          <P muted small>Ga ne vidite? Včasih pride v nekaj minutah. Poglejte tudi med vsiljeno pošto in v zavihek Promocije.</P>
          <ErrorText>{error}</ErrorText>
          {info ? (
            <Notice tone="ok">
              <P small>{info}</P>
            </Notice>
          ) : null}
          <Button title="Pošlji še enkrat" variant="secondary" onPress={resend} loading={busy} />
          <Button
            variant="link"
            title="Nazaj na prijavo"
            onPress={() => {
              setSentTo('');
              setMode('login');
              setPassword('');
              setError('');
              setInfo('');
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Eyebrow>Nestalong</Eyebrow>
      <H1>{mode === 'login' ? 'Dobrodošli nazaj' : 'Lepo, da ste tu'}</H1>
      <P muted>
        {mode === 'login'
          ? 'Vse o otrocih na enem mestu, za oba doma.'
          : 'Urnik, dogovori, stroški in pomembni podatki o otrocih na enem mestu. Manj usklajevanja, več miru za vse.'}
      </P>
      {invited && (
        <Notice tone="ok">
          <P small>Imate povabilo v družino. Ko se prijavite, se ji pridružite z enim klikom.</P>
        </Notice>
      )}
      <Card>
        {mode === 'register' && (
          <Field label="Vaše ime" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        )}
        <Field
          label="E-naslov"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <Field
          label="Geslo"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          hint={mode === 'register' ? 'Vsaj 8 znakov. Izberite takšno, ki ga ne uporabljate drugje.' : undefined}
          onSubmitEditing={submit}
        />
        {mode === 'register' && (
          <>
            <Check
              label="Strinjam se s politiko zasebnosti. Dovolim, da se shranijo tudi podatki o zdravju otrok, ki jih vpišem, na primer alergije."
              checked={privacyOk}
              onChange={setPrivacyOk}
            >
              <Button variant="link" title="Preberite politiko zasebnosti" onPress={() => router.push('/zasebnost')} />
            </Check>
            <Check label="Vklopi AI pomoč pri pisanju (neobvezno)." checked={aiOk} onChange={setAiOk}>
              <P small muted>
                Pomaga, ko je težko najti prave besede, in prepiše račune ter obvestila šole in vrtca. Besedilo obdela ponudnik Anthropic v ZDA, brez vašega imena in e-naslova, in ga ne uporablja za učenje. Izklopite jo lahko kadar koli.
              </P>
            </Check>
          </>
        )}
        {mode === 'register' && (
          <Notice>
            <P small>
              <Text style={{ fontWeight: '600' }}>Kako deluje plačilo. </Text>
              {PAYMENTS_IN_APP
                ? 'Prvih 14 dni je brezplačnih, kartice ne potrebujete. Nato izberete letni paket za enega starša: Osnovni 79 €, Standard 119 € ali Premium 169 €.'
                : 'Prvih 14 dni je brezplačnih, kartice ne potrebujete. Za pisanje po preizkusu potrebujete letno naročnino, ki je v tej aplikaciji ni mogoče kupiti.'}
            </P>
            <P small>
              Če se ne odločite, vam ne zaračunamo ničesar in aplikacija ne izgine. Vse zapise še naprej vidite in izvozite, novih pa ne morete dodajati. Pred koncem preizkusa vas opomnimo.
            </P>
            <P small muted>Drugi skrbniki, varuške in strokovnjaki, ki jih povabi starš, Nestalong uporabljajo brezplačno.</P>
          </Notice>
        )}
        <ErrorText>{error}</ErrorText>
        {info ? (
          <Notice tone="ok">
            <P small>{info}</P>
          </Notice>
        ) : null}
        <Button title={mode === 'login' ? 'Prijavite se' : 'Ustvari račun'} onPress={submit} loading={busy} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Button
            variant="link"
            title={mode === 'login' ? 'Še nimate računa? Ustvarite ga' : 'Že imate račun? Prijavite se'}
            onPress={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
              setInfo('');
            }}
          />
          {mode === 'login' && <Button variant="link" title="Ste pozabili geslo?" onPress={resetPassword} />}
        </Row>
      </Card>
    </Screen>
  );
}
