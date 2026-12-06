import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { Button, Card, ErrorText, Eyebrow, Field, H1, H2, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { ageYears, formatDateTime, parseUserDate } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Activity, ChildHealth } from '@/lib/types';

const TABLE_LABEL: Record<string, string> = {
  children: 'podatke otroka',
  child_health: 'zdravstvene podatke',
  medications: 'zdravila',
  custody_schedules: 'urnik',
  swap_requests: 'zamenjavo',
  expenses: 'strošek',
  events: 'dogodek',
};

export default function Otroci() {
  const { family, children, canWrite, refresh, memberName } = useApp();
  const [health, setHealth] = useState<ChildHealth[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [birth, setBirth] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!family) return;
    const [h, a] = await Promise.all([
      supabase.from('child_health').select('*').eq('family_id', family.id),
      supabase.from('activity_log').select('id, family_id, actor_id, table_name, row_id, action, created_at').eq('family_id', family.id).order('created_at', { ascending: false }).limit(8),
    ]);
    setHealth((h.data ?? []) as ChildHealth[]);
    setActivity((a.data ?? []) as Activity[]);
  }, [family]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function addChild() {
    setError('');
    if (!family) return;
    if (!name.trim()) return setError('Vpišite ime.');
    const iso = birth.trim() ? parseUserDate(birth) : null;
    if (birth.trim() && !iso) return setError('Datum rojstva vpišite kot 15. 3. 2018.');
    const { data, error: e } = await supabase.from('children').insert({ family_id: family.id, name: name.trim(), birth_date: iso }).select('id').single();
    if (e) return setError(errorText(e));
    await supabase.from('child_health').insert({ child_id: data.id, family_id: family.id });
    setName('');
    setBirth('');
    setAdding(false);
    await refresh();
    load();
  }

  return (
    <Screen>
      <Eyebrow>Kartoteka</Eyebrow>
      <H1>Otroci</H1>
      <AccessBanner />
      {children.length === 0 && <P muted>Dodajte otroke, da lahko vodite zdravje, šolo, vrtec in sezname za menjavo.</P>}
      {children.map((c) => {
        const h = health.find((x) => x.child_id === c.id);
        const age = ageYears(c.birth_date);
        const inst = c.institution_type === 'school' ? 'Šola' : c.institution_type === 'kindergarten' ? 'Vrtec' : '';
        return (
          <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/otrok/[id]', params: { id: c.id } })}>
            <Card>
              <H2>
                {c.name}
                {age !== null ? `, ${age} let` : ''}
              </H2>
              <P small muted>
                {[inst && `${inst}: ${c.institution_name || '—'}`, c.group_name].filter(Boolean).join(' · ') || 'Šola ali vrtec še nista vpisana'}
              </P>
              {h?.allergies ? <P small>Alergije: {h.allergies}</P> : null}
              <Text style={{ color: colors.accentDark, fontWeight: '600', fontSize: 14 }}>Odpri kartoteko ›</Text>
            </Card>
          </Pressable>
        );
      })}

      {canWrite &&
        (adding ? (
          <Card>
            <H2>Nov otrok</H2>
            <Field label="Ime" value={name} onChangeText={setName} />
            <Field label="Datum rojstva (neobvezno)" value={birth} onChangeText={setBirth} placeholder="15. 3. 2018" />
            <ErrorText>{error}</ErrorText>
            <Button title="Dodaj" onPress={addChild} />
            <Button variant="link" title="Prekliči" onPress={() => setAdding(false)} />
          </Card>
        ) : (
          <Button variant="secondary" title="Dodaj otroka" onPress={() => setAdding(true)} />
        ))}

      {activity.length > 0 && <H2>Zadnje spremembe</H2>}
      {activity.map((a) => (
        <P key={a.id} small muted>
          {formatDateTime(a.created_at)} · {memberName(a.actor_id) || 'Sistem'} je{' '}
          {a.action === 'insert' ? 'dodal(a)' : a.action === 'delete' ? 'izbrisal(a)' : 'spremenil(a)'} {TABLE_LABEL[a.table_name] ?? a.table_name}
        </P>
      ))}
    </Screen>
  );
}
