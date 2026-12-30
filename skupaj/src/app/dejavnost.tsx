import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, ErrorText, Field, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { errorText, supabase } from '@/lib/supabase';
import { WEEKDAYS_CHIP } from '@/lib/sola';

/** »17«, »17.00«, »17:30« → »17:00« / »17:30« */
function parseTime(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})(?:[.:](\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export default function Dejavnost() {
  const { family, children, canWrite, userId, otherParent, memberName } = useApp();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [title, setTitle] = useState('');
  const [childId, setChildId] = useState<string | null>(children.length === 1 ? children[0].id : null);
  const [days, setDays] = useState<number[]>([]);
  const [from, setFrom] = useState('17.00');
  const [to, setTo] = useState('');
  const [location, setLocation] = useState('');
  const [driver, setDriver] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    supabase.from('recurring_activities').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      if (!data) return setError('Dejavnosti ni bilo mogoče najti.');
      setTitle(data.title);
      setChildId(data.child_id);
      setDays(data.weekdays);
      setFrom(data.start_time.replace(':', '.'));
      setTo((data.end_time ?? '').replace(':', '.'));
      setLocation(data.location ?? '');
      setDriver(data.default_driver ?? null);
    });
  }, [id]);

  const toggleDay = (d: number) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()));

  async function save() {
    setError('');
    if (!family) return;
    if (!title.trim()) return setError('Vpišite, kaj je to, na primer nogomet ali glasbena šola.');
    if (days.length === 0) return setError('Izberite vsaj en dan v tednu.');
    const start = parseTime(from);
    if (!start) return setError('Začetek vpišite kot 17.00.');
    const end = to.trim() ? parseTime(to) : '';
    if (end === null) return setError('Konec vpišite kot 18.30 ali pustite prazno.');
    if (end && end <= start) return setError('Konec mora biti po začetku.');
    setBusy(true);
    const row = { child_id: childId, title: title.trim(), weekdays: days, start_time: start, end_time: end, location: location.trim(), default_driver: driver };
    const { error: e } = id
      ? await supabase.from('recurring_activities').update(row).eq('id', id)
      : await supabase.from('recurring_activities').insert({ ...row, family_id: family.id });
    setBusy(false);
    if (e) return setError(errorText(e));
    router.back();
  }

  if (!canWrite) return <Screen><P>Dejavnost lahko doda starš z aktivno naročnino.</P></Screen>;

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? 'Uredi dejavnost' : 'Nova dejavnost' }} />
      {!id && <P muted small>
        Za vse, kar se ponavlja vsak teden: šport, glasbena šola, krožek, inštrukcije. Vpišete enkrat, pokaže se vsak teden. Spodaj izberete, kdo pelje.
      </P>}
      <Field label="Kaj" value={title} onChangeText={setTitle} placeholder="npr. Nogomet, klavir, pevski zbor" />
      <P small>Otrok</P>
      <Row>
        <Chip label="Vsi" selected={childId === null} onPress={() => setChildId(null)} />
        {children.map((c) => (
          <Chip key={c.id} label={c.name} selected={childId === c.id} onPress={() => setChildId(c.id)} />
        ))}
      </Row>
      <P small>Kateri dnevi</P>
      <Row>
        {WEEKDAYS_CHIP.map((w, i) => (
          <Chip key={w} label={w} selected={days.includes(i + 1)} onPress={() => toggleDay(i + 1)} />
        ))}
      </Row>
      <Row style={{ flexWrap: 'nowrap' }}>
        <View style={{ flex: 1 }}>
          <Field label="Od" value={from} onChangeText={setFrom} placeholder="17.00" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Do (neobvezno)" value={to} onChangeText={setTo} placeholder="18.30" />
        </View>
      </Row>
      <Field label="Kraj (neobvezno)" value={location} onChangeText={setLocation} placeholder="npr. Športna dvorana Tabor" />
      <P small>Kdo pelje</P>
      <Row>
        <Chip label="Kdor ima otroke ta dan" selected={driver === null} onPress={() => setDriver(null)} />
        {userId && <Chip label="Vedno jaz" selected={driver === userId} onPress={() => setDriver(userId)} />}
        {otherParent && <Chip label={`Vedno ${memberName(otherParent.user_id)}`} selected={driver === otherParent.user_id} onPress={() => setDriver(otherParent.user_id)} />}
      </Row>
      <P small muted>
        {driver ? 'Za posamezen termin lahko vseeno prosite za zamenjavo v Šola in dejavnosti.' : 'Prevoz samodejno prevzame starš, pri katerem je otrok tisti dan.'}
      </P>
      <ErrorText>{error}</ErrorText>
      <Button title={id ? 'Shrani spremembe' : 'Shrani dejavnost'} onPress={save} loading={busy} />
      {id ? <P small muted>Sprememba velja za vse prihodnje termine. Drugi starš dobi obvestilo.</P> : null}
    </Screen>
  );
}
