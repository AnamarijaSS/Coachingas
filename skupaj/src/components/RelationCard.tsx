// Enkratno vprašanje za starša: kako bi opisal odnos. Odgovor je zaseben in nastavi privzete nastavitve.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, Check, ErrorText, H2, P } from '@/components/ui';
import { useApp, type Relation } from '@/lib/app-state';
import { errorText, supabase } from '@/lib/supabase';
import { colors, radius } from '@/lib/theme';

export const RELATIONS: { id: Relation; title: string; sub: string }[] = [
  { id: 'sodelujeva', title: 'Dobro se dogovarjava', sub: 'Potrebujeva predvsem red: koledar, stroški, šola.' },
  { id: 'tezko', title: 'Dogovarjanje je včasih težko', sub: 'Pomaga, da sporočila ostanejo kratka in o otrocih.' },
  { id: 'razhod', title: 'Sva sredi razhoda', sub: 'Potrebujem razdaljo, otroci pa naj ne izgubijo ničesar.' },
];

/** Nastavitve, ki jih izbira prinese. Manj stika vklopi samo, če starš to izrecno označi. */
export function relationPrefs(r: Relation, lowContact: boolean) {
  return {
    odnos: r,
    preveri_ton: r !== 'sodelujeva',
    ...(lowContact
      ? { manj_stika: true, messages_mode: 'dnevno', quiet_hours: true, quiet_start: 21, quiet_end: 7, teme_obvezne: true }
      : {}),
  };
}

export function RelationOptions({ value, onChange }: { value: Relation | null; onChange: (r: Relation) => void }) {
  return (
    <View style={{ gap: 8 }}>
      {RELATIONS.map((o) => {
        const on = value === o.id;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.id)}
            style={{
              borderWidth: on ? 2 : 1,
              borderColor: on ? colors.accent : colors.border,
              backgroundColor: on ? colors.accentSoft : colors.surface,
              borderRadius: radius.md,
              padding: 14,
              gap: 2,
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{o.title}</Text>
            <Text style={{ fontSize: 13, color: colors.muted, lineHeight: 18 }}>{o.sub}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function RelationCard() {
  const { userId, refresh } = useApp();
  const [choice, setChoice] = useState<Relation | null>(null);
  const [lowContact, setLowContact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!choice || !userId) return;
    setBusy(true);
    setError('');
    const { error: e } = await supabase
      .from('notification_prefs')
      .upsert({ user_id: userId, ...relationPrefs(choice, lowContact), updated_at: new Date().toISOString() });
    setBusy(false);
    if (e) return setError(errorText(e));
    await refresh();
  }

  return (
    <Card>
      <H2>Kako bi opisali vajin odnos zdaj?</H2>
      <P small muted>Odgovor vidite samo vi, drugi starš ga ne vidi. Aplikacijo prilagodimo, da ni več, kot potrebujete. Spremenite ga lahko v nastavitvah.</P>
      <RelationOptions value={choice} onChange={setChoice} />
      {choice === 'sodelujeva' && <P small>Opozorilo na oster ton pred pošiljanjem bo izklopljeno. Vse ostalo ostane preprosto.</P>}
      {choice === 'tezko' && (
        <>
          <P small>Pred pošiljanjem vas opozorimo, če bi sporočilo lahko zvenelo ostreje, kot želite.</P>
          <Check label="Vklopi Manj stika: sporočila enkrat na dan, ponoči tišina" checked={lowContact} onChange={setLowContact} />
        </>
      )}
      {choice === 'razhod' && (
        <>
          <P small>
            Razhod je težko obdobje. Ko potrebujete razdaljo, vam Manj stika pomaga: sporočila pridejo enkrat na dan, vsako ima temo o otrocih, ponoči je tišina. Otroci pri tem ne izgubijo ničesar, dogovori ostanejo zapisani.
          </P>
          <Check label="Vklopi Manj stika" checked={lowContact} onChange={setLowContact} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
      <Button title="Shrani" onPress={save} disabled={!choice} loading={busy} />
    </Card>
  );
}
