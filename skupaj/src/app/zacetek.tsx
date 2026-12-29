import { useEffect, useState } from 'react';
import { Button, Card, Chip, ErrorText, Eyebrow, Field, H1, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { cleanCode, forgetInvite, pendingInvite } from '@/lib/povabilo';
import { errorText, supabase } from '@/lib/supabase';

export default function Zacetek() {
  const { refresh } = useApp();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [familyName, setFamilyName] = useState('');
  const [label, setLabel] = useState('Mama');
  const [code, setCode] = useState('');
  const [fromLink, setFromLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Koda iz povezave povabila je že vpisana.
  useEffect(() => {
    pendingInvite().then((c) => {
      if (!c) return;
      setCode(c);
      setMode('join');
      setFromLink(true);
    });
  }, []);

  async function create() {
    setError('');
    if (!familyName.trim()) return setError('Vpišite ime družine. Najpogosteje je to priimek otrok.');
    setBusy(true);
    const { error: e } = await supabase.rpc('create_family', { p_name: familyName.trim(), p_label: label.trim() });
    setBusy(false);
    if (e) return setError(errorText(e));
    await refresh();
  }

  async function join() {
    setError('');
    const c = cleanCode(code);
    if (c.length < 6) return setError('Vpišite kodo iz povabila. Najdete jo v sporočilu, ki ste ga prejeli.');
    setBusy(true);
    const { error: e } = await supabase.rpc('accept_invitation', { p_code: c });
    setBusy(false);
    if (e) return setError(errorText(e));
    await forgetInvite();
    await refresh();
  }

  return (
    <Screen>
      <Eyebrow>Dobrodošli</Eyebrow>
      <H1>{mode === 'join' && fromLink ? 'Še zadnji klik' : 'Prvi korak'}</H1>
      <P muted>
        {mode === 'join' && fromLink
          ? 'Vaše povabilo je pripravljeno. Ko se pridružite, boste videli vse, kar je družina že vpisala.'
          : 'Pripravite prostor za svojo družino ali se pridružite tistemu, ki ga je že ustvaril drugi starš.'}
      </P>
      <Row>
        <Chip label="Ustvarim družino" selected={mode === 'create'} onPress={() => setMode('create')} />
        <Chip label="Imam povabilo" selected={mode === 'join'} onPress={() => setMode('join')} />
      </Row>
      {mode === 'create' ? (
        <Card>
          <H2>Nova družina</H2>
          <P muted small>Vsak starš ima svoj račun. Drugega starša povabite takoj zatem, s povezavo, ki mu jo pošljete.</P>
          <Field
            label="Ime družine"
            value={familyName}
            onChangeText={setFamilyName}
            placeholder="npr. Novak"
            hint="Najpogosteje priimek otrok. Vidijo ga vsi v družini."
          />
          <Field label="Kako vas kličejo otroci" value={label} onChangeText={setLabel} />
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
          <H2>Pridružite se družini</H2>
          <P muted small>
            {fromLink ? 'Kodo smo vpisali iz povezave, ki ste jo odprli.' : 'Kodo vam je poslal drugi starš. Najdete jo v sporočilu s povabilom.'}
          </P>
          <Field label="Koda povabila" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} />
          <ErrorText>{error}</ErrorText>
          <Button title="Pridruži se" onPress={join} loading={busy} />
        </Card>
      )}
      <Button variant="link" title="Odjava" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
