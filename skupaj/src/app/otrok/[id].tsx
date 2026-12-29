import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, Chip, ErrorText, Field, H1, H2, KeyValue, Notice, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatDateTime, formatUserDate, parseUserDate } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Child, ChildHealth, Medication, PackingItem } from '@/lib/types';

const EMPTY_HEALTH = { allergies: '', conditions: '', pediatrician: '', dentist: '', vaccinations: '', notes: '' };

export default function OtrokScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { children, family, canWrite, refresh, memberName } = useApp();
  const child = children.find((c) => c.id === id);
  const [health, setHealth] = useState<ChildHealth | null>(null);
  const [meds, setMeds] = useState<Medication[]>([]);
  const [packing, setPacking] = useState<PackingItem[]>([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Child> & { birth: string }>({ birth: '' });
  const [hForm, setHForm] = useState(EMPTY_HEALTH);
  const [medName, setMedName] = useState('');
  const [medDose, setMedDose] = useState('');
  const [medSchedule, setMedSchedule] = useState('');
  const [packLabel, setPackLabel] = useState('');
  const [addingMed, setAddingMed] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [h, m, p] = await Promise.all([
      supabase.from('child_health').select('*').eq('child_id', id).maybeSingle(),
      supabase.from('medications').select('*').eq('child_id', id).order('created_at'),
      supabase.from('packing_items').select('*').eq('child_id', id).order('created_at'),
    ]);
    setHealth((h.data as ChildHealth) ?? null);
    setMeds((m.data ?? []) as Medication[]);
    setPacking((p.data ?? []) as PackingItem[]);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!child || !family) {
    return (
      <Screen>
        <P>Otroka ni mogoče najti.</P>
      </Screen>
    );
  }

  function startEdit() {
    if (!child) return;
    setForm({ ...child, birth: formatUserDate(child.birth_date) });
    setHForm({
      allergies: health?.allergies ?? '',
      conditions: health?.conditions ?? '',
      pediatrician: health?.pediatrician ?? '',
      dentist: health?.dentist ?? '',
      vaccinations: health?.vaccinations ?? '',
      notes: health?.notes ?? '',
    });
    setSaved(false);
    setEditing(true);
  }

  async function save() {
    if (!child || !family) return;
    setError('');
    const birth = form.birth.trim() ? parseUserDate(form.birth) : null;
    if (form.birth.trim() && !birth) return setError('Datum rojstva vpišite kot 15. 3. 2018.');
    const { error: e1 } = await supabase
      .from('children')
      .update({
        name: form.name?.trim() || child.name,
        birth_date: birth,
        institution_type: form.institution_type,
        institution_name: form.institution_name ?? '',
        group_name: form.group_name ?? '',
        teacher: form.teacher ?? '',
        clothing_size: form.clothing_size ?? '',
        shoe_size: form.shoe_size ?? '',
        notes: form.notes ?? '',
      })
      .eq('id', child.id);
    if (e1) return setError(errorText(e1));
    const { error: e2 } = await supabase.from('child_health').upsert({ child_id: child.id, family_id: family.id, ...hForm });
    if (e2) return setError(errorText(e2));
    setEditing(false);
    setSaved(true);
    await refresh();
    load();
  }

  async function addMed() {
    if (!medName.trim() || !child || !family) return;
    const { error: e } = await supabase.from('medications').insert({
      child_id: child.id,
      family_id: family.id,
      name: medName.trim(),
      dose: medDose.trim(),
      schedule: medSchedule.trim(),
    });
    if (e) return setError(errorText(e));
    setMedName('');
    setMedDose('');
    setMedSchedule('');
    load();
  }

  async function toggleMed(m: Medication) {
    const { error: e } = await supabase.from('medications').update({ active: !m.active }).eq('id', m.id);
    if (e) setError(errorText(e));
    load();
  }

  async function addPack(text?: string) {
    const label = (text ?? packLabel).trim();
    if (!label || !child || !family) return;
    const { error: e } = await supabase.from('packing_items').insert({ child_id: child.id, family_id: family.id, label });
    if (e) return setError(errorText(e));
    setPackLabel('');
    load();
  }

  async function togglePack(p: PackingItem) {
    if (!canWrite) return;
    const { error: e } = await supabase.from('packing_items').update({ done: !p.done }).eq('id', p.id);
    if (e) setError(errorText(e));
    load();
  }

  async function resetPack() {
    const { error: e } = await supabase.from('packing_items').update({ done: false }).eq('child_id', child!.id);
    if (e) setError(errorText(e));
    load();
  }

  const set = (k: keyof Child) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setH = (k: keyof typeof EMPTY_HEALTH) => (v: string) => setHForm((f) => ({ ...f, [k]: v }));
  const instLabel = child.institution_type === 'school' ? 'Šola' : child.institution_type === 'kindergarten' ? 'Vrtec' : 'Šola ali vrtec';
  const done = packing.filter((p) => p.done).length;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 26, fontWeight: '600', color: colors.accentDark }}>{child.name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <H1>{child.name}</H1>
          {child.birth_date ? <P small muted>Rojstni dan: {formatUserDate(child.birth_date)}</P> : null}
        </View>
      </View>
      {health?.allergies ? <Notice><P small>Alergije: {health.allergies}</P></Notice> : null}
      <ErrorText>{error}</ErrorText>
      {saved && (
        <Notice tone="ok">
          <P small>Shranjeno. Drugi starš spremembo vidi takoj.</P>
        </Notice>
      )}

      {editing ? (
        <>
          <Card>
            <H2>Osnovno</H2>
            <Field label="Ime" value={form.name ?? ''} onChangeText={set('name')} />
            <Field label="Datum rojstva" value={form.birth} onChangeText={(v) => setForm((f) => ({ ...f, birth: v }))} placeholder="15. 3. 2018" />
            <Field label="Velikost oblačil" value={form.clothing_size ?? ''} onChangeText={set('clothing_size')} />
            <Field label="Velikost obutve" value={form.shoe_size ?? ''} onChangeText={set('shoe_size')} />
          </Card>
          <Card>
            <H2>Šola ali vrtec</H2>
            <Row>
              {(['none', 'kindergarten', 'school'] as const).map((t) => (
                <Chip
                  key={t}
                  label={t === 'none' ? 'Še ne hodi' : t === 'kindergarten' ? 'Vrtec' : 'Šola'}
                  selected={form.institution_type === t}
                  onPress={() => setForm((f) => ({ ...f, institution_type: t }))}
                />
              ))}
            </Row>
            <Field label="Ime ustanove" value={form.institution_name ?? ''} onChangeText={set('institution_name')} />
            <Field label="Razred ali skupina" value={form.group_name ?? ''} onChangeText={set('group_name')} />
            <Field label="Razrednik ali vzgojitelj" value={form.teacher ?? ''} onChangeText={set('teacher')} />
          </Card>
          <Card>
            <H2>Zdravje</H2>
            <Field label="Alergije" value={hForm.allergies} onChangeText={setH('allergies')} placeholder="npr. arašidi, penicilin" hint="Pokaže se na vrhu kartoteke, da je nihče ne spregleda." />
            <Field label="Kronične bolezni" value={hForm.conditions} onChangeText={setH('conditions')} />
            <Field label="Osebni pediater" value={hForm.pediatrician} onChangeText={setH('pediatrician')} />
            <Field label="Zobozdravnik" value={hForm.dentist} onChangeText={setH('dentist')} />
            <Field label="Cepljenja" value={hForm.vaccinations} onChangeText={setH('vaccinations')} multiline />
            <Field label="Opombe" value={hForm.notes} onChangeText={setH('notes')} multiline />
          </Card>
          <Row>
            <Button flex title="Shrani" onPress={save} />
            <Button flex variant="secondary" title="Prekliči" onPress={() => setEditing(false)} />
          </Row>
        </>
      ) : (
        <>
          <Card>
            <H2>Zdravje</H2>
            <KeyValue k="Alergije" v={health?.allergies ?? ''} />
            <KeyValue k="Kronične bolezni" v={health?.conditions ?? ''} />
            <KeyValue k="Pediater" v={health?.pediatrician ?? ''} />
            <KeyValue k="Zobozdravnik" v={health?.dentist ?? ''} />
            <KeyValue k="Cepljenja" v={health?.vaccinations ?? ''} />
            {health?.updated_by ? (
              <P small muted>
                Zadnja sprememba: {memberName(health.updated_by)}, {formatDateTime(health.updated_at)}
              </P>
            ) : null}
          </Card>
          <Card>
            <H2>{instLabel}</H2>
            <KeyValue k="Ustanova" v={child.institution_name} />
            <KeyValue k="Razred ali skupina" v={child.group_name} />
            <KeyValue k="Razrednik ali vzgojitelj" v={child.teacher} />
          </Card>
          <Card>
            <H2>Velikosti</H2>
            <KeyValue k="Oblačila" v={child.clothing_size} />
            <KeyValue k="Obutev" v={child.shoe_size} />
          </Card>
          {canWrite && <Button variant="secondary" title="Uredi kartoteko" onPress={startEdit} />}
        </>
      )}

      <Card>
        <H2>Zdravila</H2>
        {meds.length === 0 && <P small muted>Ni vpisanih zdravil. Ko otrok kaj jemlje, vpišite odmerek, da ga oba dasta enako.</P>}
        {meds.map((m) => (
          <Row key={m.id} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <View style={{ flexShrink: 1 }}>
              <P>{m.name}{m.active ? '' : ' (ne jemlje več)'}</P>
              <P small muted>{[m.dose, m.schedule].filter(Boolean).join(' · ')}</P>
            </View>
            {canWrite && <Button variant="link" title={m.active ? 'Ne jemlje več' : 'Spet jemlje'} onPress={() => toggleMed(m)} />}
          </Row>
        ))}
        {canWrite && !addingMed && <Button variant="secondary" title="Dodaj zdravilo" onPress={() => setAddingMed(true)} />}
        {canWrite && addingMed && (
          <View style={{ gap: 8 }}>
            <Field label="Zdravilo" value={medName} onChangeText={setMedName} placeholder="npr. Lekadol sirup" />
            <Field label="Odmerek" value={medDose} onChangeText={setMedDose} placeholder="npr. 5 ml" />
            <Field label="Kdaj" value={medSchedule} onChangeText={setMedSchedule} placeholder="npr. na 12 ur" />
            <Row>
              <Button
                flex
                title="Shrani zdravilo"
                onPress={async () => {
                  await addMed();
                  setAddingMed(false);
                }}
              />
              <Button flex variant="secondary" title="Prekliči" onPress={() => setAddingMed(false)} />
            </Row>
          </View>
        )}
      </Card>

      <Card>
        <H2>Kaj spakirati za predajo</H2>
        <P small muted>
          {packing.length ? `Pripravljeno ${done} od ${packing.length}. Seznam vidita oba.` : 'Stvari, ki gredo z otrokom iz enega doma v drugega. Seznam vidita oba.'}
        </P>
        {packing.length === 0 && canWrite && (
          <Row>
            {['Zdravila', 'Copati', 'Plišasta igračka', 'Šolska torba', 'Pižama'].map((x) => (
              <Chip key={x} label={`+ ${x}`} onPress={() => addPack(x)} />
            ))}
          </Row>
        )}
        {packing.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: p.done }}
            onPress={() => togglePack(p)}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.bgAlt }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 7,
                borderWidth: 1.5,
                borderColor: p.done ? colors.accent : colors.borderStrong,
                backgroundColor: p.done ? colors.accent : colors.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {p.done ? <Text style={{ color: colors.bg, fontWeight: '700' }}>✓</Text> : null}
            </View>
            <Text style={{ fontSize: 15, color: p.done ? colors.muted : colors.ink, textDecorationLine: p.done ? 'line-through' : 'none' }}>{p.label}</Text>
          </Pressable>
        ))}
        {canWrite && (
          <View style={{ gap: 8 }}>
            <Field label="Dodaj stvar" value={packLabel} onChangeText={setPackLabel} onSubmitEditing={() => addPack()} placeholder="npr. copati" />
            <Row>
              <Button flex variant="secondary" title="Dodaj" onPress={() => addPack()} />
              {done > 0 && <Button flex variant="link" title="Začni znova" onPress={resetPack} />}
            </Row>
          </View>
        )}
      </Card>
    </Screen>
  );
}
