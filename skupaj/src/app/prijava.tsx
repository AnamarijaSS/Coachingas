import { useState } from 'react';
import { Button, Card, ErrorText, Eyebrow, Field, H1, Notice, P, Row, Screen } from '@/components/ui';
import { errorText, supabase } from '@/lib/supabase';

export default function Prijava() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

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
        const { data, error: e } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (e) throw e;
        if (!data.session) setInfo('Poslali smo vam e-pošto. Potrdite naslov in se nato prijavite.');
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setError('');
    if (!email.includes('@')) return setError('Najprej vpišite e-naslov.');
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (e) setError(errorText(e));
    else setInfo('Če račun obstaja, smo vam poslali povezavo za novo geslo.');
  }

  return (
    <Screen>
      <Eyebrow>Skupaj</Eyebrow>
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
          Prvih 14 dni je brezplačnih. Z ustvarjanjem računa se strinjate s pogoji uporabe in politiko zasebnosti.
        </P>
      )}
    </Screen>
  );
}
