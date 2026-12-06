import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';
import { Button, Chip, ErrorText, Field, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatUserDate, parseUserDate, todayIso } from '@/lib/dates';
import { CATEGORIES, parseEur } from '@/lib/money';
import { errorText, supabase } from '@/lib/supabase';
import type { Expense } from '@/lib/types';

export default function Strosek() {
  const { family, children, canWrite } = useApp();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('other');
  const [childId, setChildId] = useState<string | null>(null);
  const [share, setShare] = useState(50);
  const [date, setDate] = useState(formatUserDate(todayIso()));
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pickPhoto(camera: boolean) {
    setError('');
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Za fotografiranje računa dovolite dostop do kamere.');
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0]);
  }

  async function save() {
    setError('');
    if (!family) return;
    if (!description.trim()) return setError('Vpišite, za kaj je strošek.');
    const cents = parseEur(amount);
    if (!cents) return setError('Znesek vpišite kot 24,90.');
    const iso = parseUserDate(date);
    if (!iso) return setError('Datum vpišite kot 6. 12. 2026.');
    setBusy(true);
    try {
      let receiptPath: string | null = null;
      if (photo) {
        const ext = photo.mimeType === 'image/png' ? 'png' : 'jpg';
        receiptPath = `${family.id}/${Crypto.randomUUID()}.${ext}`;
        const bytes = await (await fetch(photo.uri)).arrayBuffer();
        const { error: upErr } = await supabase.storage
          .from('receipts')
          .upload(receiptPath, bytes, { contentType: photo.mimeType ?? 'image/jpeg' });
        if (upErr) throw upErr;
      }
      const { error: e } = await supabase.from('expenses').insert({
        family_id: family.id,
        description: description.trim(),
        amount_cents: cents,
        category,
        child_id: childId,
        payer_share_pct: share,
        expense_date: iso,
        receipt_path: receiptPath,
      });
      if (e) throw e;
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!canWrite) return <Screen><P>Strošek lahko vnese starš z aktivno naročnino.</P></Screen>;

  return (
    <Screen>
      <P muted>Strošek dobi status »čaka na potrditev«. Ko ga drugi starš potrdi, se upošteva v stanju.</P>
      <Field label="Opis" value={description} onChangeText={setDescription} placeholder="npr. Zimska bunda, Lana" />
      <Field label="Znesek v €" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="89,90" />
      <Field label="Datum" value={date} onChangeText={setDate} />
      <P small>Kategorija</P>
      <Row>
        {CATEGORIES.map((c) => (
          <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </Row>
      <P small>Otrok</P>
      <Row>
        <Chip label="Vsi" selected={childId === null} onPress={() => setChildId(null)} />
        {children.map((c) => (
          <Chip key={c.id} label={c.name} selected={childId === c.id} onPress={() => setChildId(c.id)} />
        ))}
      </Row>
      <P small>Moj delež</P>
      <Row>
        {[50, 60, 40, 100].map((n) => (
          <Chip key={n} label={`${n} %`} selected={share === n} onPress={() => setShare(n)} />
        ))}
      </Row>
      <P small muted>
        {share === 100 ? 'Strošek krijem sam(a); samo zabeležen.' : `Drugi starš krije ${100 - share} %.`}
      </P>
      <Row>
        <Button flex variant="secondary" title="Fotografiraj račun" onPress={() => pickPhoto(true)} />
        <Button flex variant="secondary" title="Izberi sliko" onPress={() => pickPhoto(false)} />
      </Row>
      {photo && <Image source={{ uri: photo.uri }} style={{ width: 120, height: 160, borderRadius: 6 }} accessibilityLabel="Fotografija računa" />}
      <ErrorText>{error}</ErrorText>
      <Button title="Pošlji v potrditev" onPress={save} loading={busy} />
    </Screen>
  );
}
