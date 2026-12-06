import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Chip, ErrorText, Field, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { PATTERNS, buildCycle, type PatternId } from '@/lib/custody';
import { formatUserDate, nextMonday, parseUserDate, weekdayIndex } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';

export default function Urnik() {
  const { family, userId, otherParent, memberName, canWrite } = useApp();
  const [pattern, setPattern] = useState<PatternId>('week');
  const [start, setStart] = useState(formatUserDate(nextMonday()));
  const [firstIsMe, setFirstIsMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!family || !userId) return;
    if (!otherParent) return setError('Najprej povabite drugega starša (Več › Družina in povabila). Urnik potrebuje oba.');
    const iso = parseUserDate(start);
    if (!iso) return setError('Datum vpišite kot 7. 12. 2026.');
    if (weekdayIndex(iso) !== 0) return setError('Urnik naj se začne na ponedeljek.');
    const a = firstIsMe ? userId : otherParent.user_id;
    const b = firstIsMe ? otherParent.user_id : userId;
    setBusy(true);
    const { error: e } = await supabase.from('custody_schedules').insert({
      family_id: family.id,
      pattern,
      start_date: iso,
      cycle: buildCycle(pattern, a, b),
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    router.back();
  }

  if (!canWrite) {
    return (
      <Screen>
        <P>Urnik lahko nastavi starš z aktivno naročnino.</P>
      </Screen>
    );
  }

  return (
    <Screen>
      <P muted>Nov urnik velja od izbranega dne naprej. Prejšnji urnik ostane v dnevniku sprememb, sprejete zamenjave ostanejo veljavne.</P>
      <H2>Vzorec</H2>
      {PATTERNS.map((p) => (
        <Card key={p.id} style={pattern === p.id ? { borderColor: '#2B2622', borderWidth: 2 } : undefined}>
          <Chip label={p.name} selected={pattern === p.id} onPress={() => setPattern(p.id)} />
          <P small muted>{p.description}</P>
        </Card>
      ))}
      <Field label="Začetek (ponedeljek)" value={start} onChangeText={setStart} hint="Na primer 7. 12. 2026" />
      <H2>Kdo začne</H2>
      <Row>
        <Chip label="Jaz" selected={firstIsMe} onPress={() => setFirstIsMe(true)} />
        <Chip label={otherParent ? memberName(otherParent.user_id) : 'Drugi starš'} selected={!firstIsMe} onPress={() => setFirstIsMe(false)} />
      </Row>
      <ErrorText>{error}</ErrorText>
      <Button title="Shrani urnik" onPress={save} loading={busy} />
    </Screen>
  );
}
