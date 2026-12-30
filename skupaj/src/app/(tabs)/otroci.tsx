import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { Badge, Button, Card, ErrorText, Eyebrow, Field, H1, H2, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { ageYears, formatDateTime, parseUserDate } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Activity, ChildHealth } from '@/lib/types';

const TABLE_LABEL: Record<string, string> = {
  children: 'podatki otroka',
  child_health: 'zdravstveni podatki',
  medications: 'zdravila',
  custody_schedules: 'urnik',
  swap_requests: 'zamenjava',
  expenses: 'strošek',
  events: 'dogodek',
};

/** 1 leto, 2 leti, 3 leta, 5 let */
function years(n: number): string {
  const m = n % 100;
  return `${n} ${m === 1 ? 'leto' : m === 2 ? 'leti' : m === 3 || m === 4 ? 'leta' : 'let'}`;
}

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
      {children.length === 0 && (
        <Card>
          <P>Tukaj bodo podatki o otrocih, ki jih potrebujeta oba.</P>
          <P small muted>Alergije, zdravila, zdravnik, vrtec ali šola, velikosti oblačil in seznam stvari za predajo. Kar vpiše en starš, vidi tudi drugi.</P>
        </Card>
      )}
      {children.map((c) => {
        const h = health.find((x) => x.child_id === c.id);
        const age = ageYears(c.birth_date);
        const inst = c.institution_type === 'school' ? 'Šola' : c.institution_type === 'kindergarten' ? 'Vrtec' : '';
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/otrok/[id]', params: { id: c.id } })}
            style={({ pressed }) => (pressed ? { opacity: 0.85, transform: [{ scale: 0.99 }] } : null)}
          >
            <Card>
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 22, fontWeight: '600', color: colors.accentDark }}>{c.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <H2>{c.name}</H2>
                  <P small muted>
                    {[age !== null ? years(age) : '', inst && `${inst}${c.institution_name ? ` ${c.institution_name}` : ''}`, c.group_name].filter(Boolean).join(' · ') ||
                      'Vrtec ali šola še nista vpisana'}
                  </P>
                </View>
                <Text style={{ color: colors.accentDark, fontSize: 22 }}>›</Text>
              </View>
              {h?.allergies ? <Badge label={`Alergije: ${h.allergies}`} tone="warn" /> : null}
            </Card>
          </Pressable>
        );
      })}

      {children.length > 0 && (
        <Button variant="secondary" title="Šola in dejavnosti: ocenjevanja, nastopi, tedenske dejavnosti" onPress={() => router.push('/sola')} />
      )}

      {canWrite &&
        (adding ? (
          <Card>
            <H2>Nov otrok</H2>
            <Field label="Ime" value={name} onChangeText={setName} placeholder="npr. Lana" />
            <Field label="Datum rojstva (neobvezno)" value={birth} onChangeText={setBirth} placeholder="15. 3. 2018" />
            <ErrorText>{error}</ErrorText>
            <Button title="Dodaj otroka" onPress={addChild} />
            <Button variant="link" title="Prekliči" onPress={() => setAdding(false)} />
          </Card>
        ) : (
          <Button variant="secondary" title="Dodaj otroka" onPress={() => setAdding(true)} />
        ))}

      {activity.length > 0 && <H2>Zadnje spremembe</H2>}
      {activity.map((a) => (
        <P key={a.id} small muted>
          {formatDateTime(a.created_at)} · {a.actor_id ? memberName(a.actor_id) : 'Nestalong'} ·{' '}
          {a.action === 'insert' ? 'dodano' : a.action === 'delete' ? 'izbrisano' : 'spremenjeno'}: {TABLE_LABEL[a.table_name] ?? a.table_name}
        </P>
      ))}
    </Screen>
  );
}
