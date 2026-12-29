import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Chip, ErrorText, Field, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { CATEGORIES } from '@/lib/money';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { ShareKey } from '@/lib/types';

const parsePct = (v: string): number | null => {
  const t = v.replace('%', '').trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : NaN;
};

export default function Dogovor() {
  const { family, canWrite, otherParent, memberName } = useApp();
  const otherName = otherParent ? memberName(otherParent.user_id) : 'drugi starš';
  const [base, setBase] = useState('50');
  const [byCat, setByCat] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const baseN = parsePct(base);

  async function send() {
    setError('');
    if (!family) return;
    if (baseN === null || Number.isNaN(baseN)) return setError('Vaš delež vpišite kot celo število med 0 in 100, na primer 60.');
    const shares: Partial<Record<ShareKey, number>> & { default: number } = { default: baseN };
    for (const c of CATEGORIES) {
      const n = parsePct(byCat[c.id] ?? '');
      if (n === null) continue;
      if (Number.isNaN(n)) return setError(`Delež za »${c.label}« vpišite kot celo število med 0 in 100.`);
      if (n !== baseN) shares[c.id as ShareKey] = n;
    }
    setBusy(true);
    const { error: e } = await supabase.from('expense_agreements').insert({ family_id: family.id, shares, note: note.trim() });
    setBusy(false);
    if (e) return setError(e.message.includes('expense_agreements_one_pending') ? 'Predlog že čaka na odgovor. Počakajte ali ga umaknite.' : errorText(e));
    router.back();
  }

  if (!canWrite) return <Screen><P>Dogovor lahko predlaga starš z aktivno naročnino.</P></Screen>;

  return (
    <Screen>
      <P muted small>
        Predlagajte, kako si delita stroške. {otherName} predlog potrdi ali zavrne. Ko velja, se vsak nov strošek sam razdeli po dogovoru, pri posameznem strošku pa se lahko dogovorita drugače.
      </P>
      <Card>
        <H2>Vaš delež pri vseh stroških</H2>
        <Row>
          {['50', '60', '70', '40', '30'].map((n) => (
            <Chip key={n} label={`${n} %`} selected={base === n} onPress={() => setBase(n)} />
          ))}
        </Row>
        <Field label="Ali vpišite svoj odstotek" value={base} onChangeText={setBase} keyboardType="number-pad" placeholder="npr. 65" />
        {baseN !== null && !Number.isNaN(baseN) && (
          <Text style={{ fontSize: 15, color: colors.ink }}>
            Vi <Text style={{ fontWeight: '700' }}>{baseN} %</Text> · {otherName} <Text style={{ fontWeight: '700' }}>{100 - baseN} %</Text>
          </Text>
        )}
      </Card>
      <Card>
        <H2>Drugače za posamezne vrste (neobvezno)</H2>
        <P small muted>Na primer, če po sodni odločbi zdravje krijete drugače kot krožke. Prazno pomeni enako kot zgoraj.</P>
        {CATEGORIES.map((c) => {
          const n = parsePct(byCat[c.id] ?? '');
          return (
            <Row key={c.id} style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={c.label}
                  value={byCat[c.id] ?? ''}
                  onChangeText={(v) => setByCat((x) => ({ ...x, [c.id]: v }))}
                  keyboardType="number-pad"
                  placeholder={baseN !== null && !Number.isNaN(baseN) ? `${baseN} (vaš delež)` : 'vaš delež'}
                />
              </View>
              <Text style={{ width: 110, fontSize: 13, color: colors.muted, textAlign: 'right' }}>
                {n !== null && !Number.isNaN(n) ? `${otherName} ${100 - n} %` : ''}
              </Text>
            </Row>
          );
        })}
      </Card>
      <Field label="Pojasnilo (neobvezno)" value={note} onChangeText={setNote} multiline placeholder="npr. Kot sva se dogovorila na centru za socialno delo." />
      <ErrorText>{error}</ErrorText>
      <Button title="Pošlji predlog" onPress={send} loading={busy} />
    </Screen>
  );
}
