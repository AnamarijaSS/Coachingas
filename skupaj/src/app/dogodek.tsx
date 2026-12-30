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
  { id: 'test', label: 'Ocenjevanje' },
  { id: 'performance', label: 'Nastop, tekma' },
  { id: 'activity', label: 'Dejavnost' },
  { id: 'school', label: 'Drugo za šolo, vrtec' },
  { id: 'other', label: 'Drugo' },
];

export default function Dogodek() {
  const params = useLocalSearchParams<{ day?: string; kind?: string }>();
  const initialKind = (['test', 'performance', 'school'].includes(params.kind ?? '') ? params.kind : 'other') as EventRow['category'];
  const { family, userId, otherParent, children, memberName, canWrite } = useApp();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventRow['category']>(initialKind);
  const [subject, setSubject] = useState('');
  const [prepDays, setPrepDays] = useState(3);
  const [date, setDate] = useState(formatUserDate(params.day ?? todayIso()));
  const [time, setTime] = useState(initialKind === 'test' ? '08.00' : '16.00');
  const [childId, setChildId] = useState<string | null>(null);
  const [responsible, setResponsible] = useState<string | null>(userId);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!family) return;
    const isTest = category === 'test';
    const finalTitle = title.trim() || (isTest && subject.trim() ? `Ocenjevanje: ${subject.trim()}` : '');
    if (!finalTitle) return setError(isTest ? 'Vpišite predmet, na primer matematika.' : 'Vpišite naslov dogodka.');
    const iso = parseUserDate(date);
    if (!iso) return setError('Datum vpišite kot 9. 12. 2026.');
    const m = time.trim().match(/^(\d{1,2})[.:](\d{2})$/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return setError('Uro vpišite kot 16.00.');
    const at = fromIso(iso);
    at.setHours(Number(m[1]), Number(m[2]));
    setBusy(true);
    const { error: e } = await supabase.from('events').insert({
      family_id: family.id,
      title: finalTitle,
      category,
      subject: isTest ? subject.trim() : '',
      prep_days: isTest ? prepDays : 0,
      starts_at: at.toISOString(),
      child_id: childId,
      responsible_id: isTest ? null : responsible,
      location: location.trim(),
      notes: notes.trim(),
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    router.back();
  }

  if (!canWrite) return <Screen><P>Dogodke dodajata starša. Vse jih vidite v koledarju.</P></Screen>;

  return (
    <Screen>
      <Row>
        {CATS.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            selected={category === c.id}
            onPress={() => {
              setCategory(c.id);
              if (c.id === 'test' && time === '16.00') setTime('08.00');
            }}
          />
        ))}
      </Row>
      {category === 'test' ? (
        <>
          <Field label="Predmet" value={subject} onChangeText={setSubject} placeholder="npr. matematika" />
          <Field label="Kaj bo zajeto (neobvezno)" value={title} onChangeText={setTitle} placeholder="npr. ulomki, pisno" />
          <P small>Koliko dni prej naj se začne priprava?</P>
          <Row>
            {[0, 1, 2, 3, 5, 7].map((n) => (
              <Chip key={n} label={n === 0 ? 'brez' : n === 1 ? '1 dan' : n === 2 ? '2 dni' : `${n} dni`} selected={prepDays === n} onPress={() => setPrepDays(n)} />
            ))}
          </Row>
          <P small muted>Staršu, pri katerem je otrok na prvi dan priprave, pošljemo opomnik. Večer pred ocenjevanjem še enega.</P>
        </>
      ) : (
        <Field
          label="Naslov"
          value={title}
          onChangeText={setTitle}
          placeholder={category === 'performance' ? 'npr. Božični nastop, tekma' : category === 'school' ? 'npr. Roditeljski sestanek, ekskurzija, plačilo' : 'npr. Pediater, Tim'}
        />
      )}
      <Field label="Datum" value={date} onChangeText={setDate} hint="Na primer 9. 12. 2026" />
      <Field label="Ura" value={time} onChangeText={setTime} hint="Na primer 16.00" />
      <P small>Otrok</P>
      <Row>
        <Chip label="Oba / vsi" selected={childId === null} onPress={() => setChildId(null)} />
        {children.map((c) => (
          <Chip key={c.id} label={c.name} selected={childId === c.id} onPress={() => setChildId(c.id)} />
        ))}
      </Row>
      {category !== 'test' && <P small>{category === 'performance' ? 'Kdo pelje' : 'Kdo pelje ali je odgovoren'}</P>}
      {category !== 'test' && <Row>
        <Chip label="Jaz" selected={responsible === userId} onPress={() => setResponsible(userId)} />
        {otherParent && (
          <Chip
            label={memberName(otherParent.user_id)}
            selected={responsible === otherParent.user_id}
            onPress={() => setResponsible(otherParent.user_id)}
          />
        )}
        <Chip label="Oba" selected={responsible === null} onPress={() => setResponsible(null)} />
      </Row>}
      <Field label="Kraj" value={location} onChangeText={setLocation} />
      <Field label="Opombe" value={notes} onChangeText={setNotes} multiline />
      <ErrorText>{error}</ErrorText>
      <Button title="Shrani dogodek" onPress={save} loading={busy} />
    </Screen>
  );
}
