import { useState } from 'react';
import { Button, Card, Chip, ErrorText, Eyebrow, Field, H1, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { errorText, supabase } from '@/lib/supabase';

export default function Zacetek() {
  const { refresh } = useApp();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [familyName, setFamilyName] = useState('');
  const [label, setLabel] = useState('Mama');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setError('');
    if (!familyName.trim()) return setError('Vpišite ime družine, na primer priimek otrok.');
    setBusy(true);
    const { error: e } = await supabase.rpc('create_family', { p_name: familyName.trim(), p_label: label.trim() });
    setBusy(false);
    if (e) return setError(errorText(e));
    await refresh();
  }

  async function join() {
    setError('');
    if (code.trim().length < 6) return setError('Vpišite kodo povabila.');
    setBusy(true);
    const { error: e } = await supabase.rpc('accept_invitation', { p_code: code.trim() });
    setBusy(false);
    if (e) return setError(errorText(e));
    await refresh();
  }

  return (
    <Screen>
      <Eyebrow>Dobrodošli</Eyebrow>
      <H1>Začnimo</H1>
      <Row>
        <Chip label="Ustvarim družino" selected={mode === 'create'} onPress={() => setMode('create')} />
        <Chip label="Imam kodo povabila" selected={mode === 'join'} onPress={() => setMode('join')} />
      </Row>
      {mode === 'create' ? (
        <Card>
          <H2>Nova družina</H2>
          <P muted small>Drugega starša povabite v naslednjem koraku. Vsak starš ima svoj račun.</P>
          <Field label="Ime družine" value={familyName} onChangeText={setFamilyName} placeholder="npr. Novak" />
          <Field label="Kako vas imenujejo otroci" value={label} onChangeText={setLabel} />
          <Row>
            {['Mama', 'Oče'].map((l) => (
              <Chip key={l} label={l} selected={label === l} onPress={() => setLabel(l)} />
            ))}
          </Row>
          <ErrorText>{error}</ErrorText>
          <Button title="Ustvari družino" onPress={create} loading={busy} />
        </Card>
      ) : (
        <Card>
          <H2>Pridružitev družini</H2>
          <P muted small>Kodo vam pošlje drugi starš iz aplikacije (Več › Družina in povabila).</P>
          <Field label="Koda povabila" value={code} onChangeText={setCode} autoCapitalize="characters" />
          <ErrorText>{error}</ErrorText>
          <Button title="Pridruži se" onPress={join} loading={busy} />
        </Card>
      )}
      <Button variant="link" title="Odjava" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
