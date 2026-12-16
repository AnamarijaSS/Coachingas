import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, ErrorText, Field, Notice, P, Screen } from '@/components/ui';
import { AI_LABEL, preberiObvestilo, type NajdenDogodek } from '@/lib/ai';
import { useApp } from '@/lib/app-state';
import { formatDay, fromIso } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

// Obvestilo vrtca ali šole (iz e-pošte, eAsistenta, Viber skupine) postane predlog dogodkov.
// Starš izbere, kaj gre v skupni koledar; tako oba vesta za isti izlet, roditeljski sestanek ali plačilo.
export default function Obvestilo() {
  const { family, children, canWrite, aiAvailable: aiOn, can } = useApp();
  const aiAvailable = aiOn && can('premium');
  const [text, setText] = useState('');
  const [found, setFound] = useState<(NajdenDogodek & { izbran: boolean })[] | null>(null);
  const [busy, setBusy] = useState<'read' | 'save' | null>(null);
  const [error, setError] = useState('');

  async function read() {
    setError('');
    if (text.trim().length < 20) return setError('Prilepite besedilo obvestila.');
    setBusy('read');
    try {
      const { rezultat } = await preberiObvestilo(text, children.map((c) => c.name));
      const valid = rezultat.dogodki.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.datum));
      setFound(valid.map((d) => ({ ...d, izbran: true })));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!family || !found) return;
    const chosen = found.filter((d) => d.izbran);
    if (!chosen.length) return setError('Izberite vsaj en dogodek.');
    setBusy('save');
    setError('');
    const rows = chosen.map((d) => {
      const at = fromIso(d.datum);
      const m = d.ura.match(/^(\d{1,2})[.:](\d{2})$/);
      if (m) at.setHours(Number(m[1]), Number(m[2]));
      else at.setHours(8, 0);
      const child = children.find((c) => d.otrok && c.name.toLowerCase() === d.otrok.toLowerCase());
      return {
        family_id: family.id,
        title: d.naslov.slice(0, 120),
        category: d.kategorija,
        starts_at: at.toISOString(),
        child_id: child?.id ?? null,
        responsible_id: null,
        location: '',
        notes: [d.opomba, m ? '' : 'Ura ni navedena v obvestilu.'].filter(Boolean).join(' '),
      };
    });
    const { error: e } = await supabase.from('events').insert(rows);
    setBusy(null);
    if (e) return setError(errorText(e));
    if (router.canGoBack()) router.back();
    else router.replace('/koledar');
  }

  if (!canWrite) return <Screen><P>Dogodke lahko doda starš z aktivno naročnino.</P></Screen>;
  if (!aiAvailable)
    return (
      <Screen>
        <P>{aiOn ? 'Branje obvestil vrtca in šole je vključeno v paket Premium. Paket zamenjate v Naročnini.' : 'AI pomoč je izklopljena.'} Dogodek lahko dodate ročno v koledarju.</P>
      </Screen>
    );

  return (
    <Screen>
      <P muted>
        Prilepite obvestilo vrtca ali šole. Poiščem datume, vi izberete, kaj gre v skupni koledar. Oba starša tako vidita isto.
      </P>
      <Field
        label="Besedilo obvestila"
        value={text}
        onChangeText={(t) => {
          setText(t);
          setFound(null);
        }}
        multiline
        placeholder="npr. Spoštovani starši, v petek 16. 1. gremo na izlet v Postojno. Odhod ob 8.00 …"
      />
      {!found && <Button title="Poišči datume" onPress={read} loading={busy === 'read'} />}
      <ErrorText>{error}</ErrorText>

      {found && found.length === 0 && (
        <Notice>
          <P small>V obvestilu nisem našel datumov. Dogodek lahko dodate ročno v koledarju.</P>
        </Notice>
      )}
      {found && found.length > 0 && (
        <>
          <P small muted>{AI_LABEL}</P>
          {found.map((d, i) => (
            <Pressable
              key={`${d.datum}-${i}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: d.izbran }}
              onPress={() => setFound(found.map((x, j) => (j === i ? { ...x, izbran: !x.izbran } : x)))}
            >
              <Card style={d.izbran ? { borderColor: colors.accent, borderWidth: 2 } : { opacity: 0.6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink, flex: 1 }}>{d.naslov}</Text>
                  <Text style={{ fontSize: 13, color: d.izbran ? colors.accentDark : colors.faint }}>{d.izbran ? 'dodam ✓' : 'izpustim'}</Text>
                </View>
                <P small>
                  {formatDay(d.datum)}
                  {d.ura ? ` ob ${d.ura}` : ''}
                  {d.otrok ? ` · ${d.otrok}` : ''}
                </P>
                {d.opomba ? <P small muted>{d.opomba}</P> : null}
              </Card>
            </Pressable>
          ))}
          <Button title={`Dodaj v koledar (${found.filter((d) => d.izbran).length})`} onPress={save} loading={busy === 'save'} />
        </>
      )}
    </Screen>
  );
}
