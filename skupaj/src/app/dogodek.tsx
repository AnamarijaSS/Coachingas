import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Button, Chip, ErrorText, Field, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatUserDate, fromIso, parseUserDate, todayIso } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import type { EventRow } from '@/lib/types';

const CATS: { id: EventRow['category']; label: string }[] = [
  { id: 'handover', label: 'Predaja' },
  { id: 'health', label: 'Zdravje' },
  { id: 'school', label: 'Šola, vrtec' },
  { id: 'activity', label: 'Krožek' },
  { id: 'other', label: 'Drugo' },
];

export default function Dogodek() {
  const params = useLocalSearchParams<{ day?: string }>();
  const { family, userId, otherParent, children, memberName, canWrite } = useApp();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventRow['category']>('other');
  const [date, setDate] = useState(formatUserDate(params.day ?? todayIso()));
  const [time, setTime] = useState('16.00');
  const [childId, setChildId] = useState<string | null>(null);
  const [responsible, setResponsible] = useState<string | null>(userId);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!family) return;
    if (!title.trim()) return setError('Vpišite naslov dogodka.');
    const iso = parseUserDate(date);
    if (!iso) return setError('Datum vpišite kot 9. 12. 2026.');
    const m = time.trim().match(/^(\d{1,2})[.:](\d{2})$/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return setError('Uro vpišite kot 16.00.');
    const at = fromIso(iso);
    at.setHours(Number(m[1]), Number(m[2]));
    setBusy(true);
    const { error: e } = await supabase.from('events').insert({
      family_id: family.id,
      title: title.trim(),
      category,
      starts_at: at.toISOString(),
      child_id: childId,
      responsible_id: responsible,
      location: location.trim(),
      notes: notes.trim(),
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    router.back();
  }

  if (!canWrite) return <Screen><P>Dogodek lahko doda starš z aktivno naročnino.</P></Screen>;

  return (
    <Screen>
      <Field label="Naslov" value={title} onChangeText={setTitle} placeholder="npr. Pediater, Tim" />
      <Row>
        {CATS.map((c) => (
          <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </Row>
      <Field label="Datum" value={date} onChangeText={setDate} hint="Na primer 9. 12. 2026" />
      <Field label="Ura" value={time} onChangeText={setTime} hint="Na primer 16.00" />
      <P small>Otrok</P>
      <Row>
        <Chip label="Oba / vsi" selected={childId === null} onPress={() => setChildId(null)} />
        {children.map((c) => (
          <Chip key={c.id} label={c.name} selected={childId === c.id} onPress={() => setChildId(c.id)} />
        ))}
      </Row>
      <P small>Kdo pelje ali je odgovoren</P>
      <Row>
        <Chip label="Jaz" selected={responsible === userId} onPress={() => setResponsible(userId)} />
        {otherParent && (
          <Chip
            label={memberName(otherParent.user_id)}
            selected={responsible === otherParent.user_id}
            onPress={() => setResponsible(otherParent.user_id)}
          />
        )}
        <Chip label="Oba" selected={responsible === null} onPress={() => setResponsible(null)} />
      </Row>
      <Field label="Kraj" value={location} onChangeText={setLocation} />
      <Field label="Opombe" value={notes} onChangeText={setNotes} multiline />
      <ErrorText>{error}</ErrorText>
      <Button title="Shrani dogodek" onPress={save} loading={busy} />
    </Screen>
  );
}
