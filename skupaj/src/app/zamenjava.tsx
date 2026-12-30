import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Chip, ErrorText, Field, H2, P, Row, Screen } from '@/components/ui';
import { cap, pri } from '@/lib/sklon';
import { useApp } from '@/lib/app-state';
import { addDays, formatDay, formatUserDate, parseUserDate, todayIso } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';

function range(startIso: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(startIso, i));
}

export default function Zamenjava() {
  const params = useLocalSearchParams<{ day?: string }>();
  const { family, userId, otherParent, memberName, canWrite } = useApp();
  const [from, setFrom] = useState(formatUserDate(params.day ?? todayIso()));
  const [count, setCount] = useState(1);
  const [toMe, setToMe] = useState(true);
  const [returnFrom, setReturnFrom] = useState('');
  const [returnCount, setReturnCount] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fromIso = parseUserDate(from);
  const returnIso = returnFrom.trim() ? parseUserDate(returnFrom) : null;
  const days = fromIso ? range(fromIso, count) : [];
  const returnDays = returnIso ? range(returnIso, returnCount) : [];

  async function send() {
    setError('');
    if (!family || !userId) return;
    if (!otherParent) return setError('V družini še ni drugega starša.');
    if (!fromIso) return setError('Datum vpišite kot 19. 12. 2026.');
    if (returnFrom.trim() && !returnIso) return setError('Datum zamenjave vpišite kot 27. 12. 2026.');
    if (fromIso < todayIso()) return setError('Za pretekle dni zamenjave ni mogoče predlagati.');
    setBusy(true);
    const { error: e } = await supabase.from('swap_requests').insert({
      family_id: family.id,
      days,
      to_parent: toMe ? userId : otherParent.user_id,
      return_days: returnDays,
      note: note.trim(),
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    router.back();
  }

  if (!canWrite) return <Screen><P>Prošnjo lahko pošlje starš z aktivno naročnino.</P></Screen>;

  return (
    <Screen>
      <P muted>Drugi starš prošnjo sprejme ali zavrne. Sprejeta zamenjava se zapiše v koledar, vse prošnje ostanejo v zgodovini.</P>
      <Card>
        <H2>Kateri dnevi</H2>
        <Field label="Od" value={from} onChangeText={setFrom} hint="Na primer 19. 12. 2026" />
        <P small>Število dni</P>
        <Row>
          {[1, 2, 3, 4, 7].map((n) => (
            <Chip key={n} label={String(n)} selected={count === n} onPress={() => setCount(n)} />
          ))}
        </Row>
        <P small>Pri kom naj bodo otroci te dni?</P>
        <Row>
          <Chip label="Pri meni" selected={toMe} onPress={() => setToMe(true)} />
          <Chip label={otherParent ? cap(pri(memberName(otherParent.user_id))) : 'Pri drugem staršu'} selected={!toMe} onPress={() => setToMe(false)} />
        </Row>
        {days.length > 0 && <P small muted>{days.map(formatDay).join(', ')}</P>}
      </Card>
      <Card>
        <H2>V zameno (neobvezno)</H2>
        <Field label="Od" value={returnFrom} onChangeText={setReturnFrom} placeholder="npr. 27. 12. 2026" />
        <Row>
          {[1, 2, 3, 4, 7].map((n) => (
            <Chip key={n} label={String(n)} selected={returnCount === n} onPress={() => setReturnCount(n)} />
          ))}
        </Row>
        {returnDays.length > 0 && <P small muted>Te dni bodo otroci pri drugem staršu: {returnDays.map(formatDay).join(', ')}</P>}
      </Card>
      <Field label="Pojasnilo" value={note} onChangeText={setNote} multiline placeholder="npr. družinsko praznovanje" />
      <ErrorText>{error}</ErrorText>
      <Button title="Pošlji prošnjo" onPress={send} loading={busy} />
    </Screen>
  );
}
