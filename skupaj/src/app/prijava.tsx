import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Check, ErrorText, Eyebrow, Field, H1, Notice, P, Row, Screen } from '@/components/ui';
import { errorText, supabase } from '@/lib/supabase';
import { PRIVACY_VERSION } from '@/lib/zasebnost';

export default function Prijava() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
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
    if (!email.includes('@')) return setError('Vpišite veljaven e-naslov.');
    if (password.length < 8) return setError('Geslo mora imeti vsaj 8 znakov.');
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
      } else {
        if (!name.trim()) throw new Error('Vpišite ime.');
        if (!privacyOk) throw new Error('Za ustvarjanje računa potrebujemo vaše strinjanje s politiko zasebnosti.');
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
    else setInfo('Sporočilo smo poslali še enkrat.');
  }

  async function resetPassword() {
    setError('');
    if (!email.includes('@')) return setError('Najprej vpišite e-naslov.');
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (e) setError(errorText(e));
    else setInfo('Če račun obstaja, smo vam poslali povezavo za novo geslo.');
  }

  if (sentTo) {
    return (
      <Screen>
        <Eyebrow>Nestalong</Eyebrow>
        <H1>Preverite e-pošto</H1>
        <Card>
          <P>Na {sentTo} smo poslali sporočilo »Potrdite svoj e-naslov za Nestalong«. Kliknite povezavo v njem, nato se prijavite.</P>
          <P muted small>Če ga v nekaj minutah ne vidite, poglejte med vsiljeno pošto ali v zavihek Promocije.</P>
          <ErrorText>{error}</ErrorText>
          {info ? (
            <Notice tone="ok">
              <P small>{info}</P>
            </Notice>
          ) : null}
          <Button title="Pošlji ponovno" variant="secondary" onPress={resend} loading={busy} />
          <Button
            variant="link"
            title="Na prijavo"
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
      <H1>{mode === 'login' ? 'Prijava' : 'Nov račun'}</H1>
      <P muted>Skupni koledar, sporočila z zapisom, stroški in kartoteka otrok za starša, ki ne živita skupaj.</P>
      <Card>
        {mode === 'register' && (
          <Field label="Ime" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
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
          hint={mode === 'register' ? 'Vsaj 8 znakov.' : undefined}
          onSubmitEditing={submit}
        />
        {mode === 'register' && (
          <>
            <Check
              label="Strinjam se s politiko zasebnosti in dovoljujem obdelavo podatkov o zdravju otrok, ki jih vnesem."
              checked={privacyOk}
              onChange={setPrivacyOk}
            >
              <Button variant="link" title="Preberi politiko zasebnosti" onPress={() => router.push('/zasebnost')} />
            </Check>
            <Check label="Vklopi AI pomoč (neobvezno)." checked={aiOk} onChange={setAiOk}>
              <P small muted>
                Predlog mirnejšega sporočila, branje računov in obvestil vrtca. Ko jo uporabite, se besedilo obdela pri ponudniku Anthropic v ZDA, brez vašega imena in e-naslova, in se ne uporablja za učenje. Izklopite jo lahko kadar koli.
              </P>
            </Check>
          </>
        )}
        <ErrorText>{error}</ErrorText>
        {info ? (
          <Notice tone="ok">
            <P small>{info}</P>
          </Notice>
        ) : null}
        <Button title={mode === 'login' ? 'Prijava' : 'Ustvari račun'} onPress={submit} loading={busy} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Button
            variant="link"
            title={mode === 'login' ? 'Nimam računa' : 'Že imam račun'}
            onPress={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
              setInfo('');
            }}
          />
          {mode === 'login' && <Button variant="link" title="Pozabljeno geslo" onPress={resetPassword} />}
        </Row>
      </Card>
      {mode === 'register' && (
        <P small muted>
          Prvih 14 dni je brezplačnih. Brez naročnine lahko zapise še naprej berete in izvozite.
        </P>
      )}
    </Screen>
  );
}
