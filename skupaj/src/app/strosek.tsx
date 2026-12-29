import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Text } from 'react-native';
import { Button, Chip, ErrorText, Field, Notice, P, Row, Screen, styles as ui } from '@/components/ui';
import { preberiRacun } from '@/lib/ai';
import { useApp } from '@/lib/app-state';
import { formatUserDate, parseUserDate, todayIso } from '@/lib/dates';
import { CATEGORIES, parseEur } from '@/lib/money';
import { errorText, supabase } from '@/lib/supabase';
import type { Expense } from '@/lib/types';

export default function Strosek() {
  const { family, children, canWrite, aiAvailable: aiOn, can } = useApp();
  const aiAvailable = aiOn && can('premium');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('other');
  const [childId, setChildId] = useState<string | null>(null);
  const [share, setShare] = useState(50);
  const [date, setDate] = useState(formatUserDate(todayIso()));
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [readInfo, setReadInfo] = useState('');

  async function pickPhoto(camera: boolean) {
    setError('');
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Za fotografiranje računa dovolite dostop do kamere.');
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, base64: aiAvailable };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) {
      setPhoto(res.assets[0]);
      if (aiAvailable) readReceipt(res.assets[0]);
    }
  }

  // Račun prebere AI in izpolni samo prazna polja; starš vse preveri pred pošiljanjem.
  async function readReceipt(asset: ImagePicker.ImagePickerAsset) {
    const b64 = asset.base64 ?? (asset.uri.startsWith('data:') ? asset.uri.split(',')[1] : null);
    if (!b64) return;
    const mime = asset.mimeType ?? (asset.uri.match(/^data:([^;]+);/)?.[1] || 'image/jpeg');
    setReading(true);
    setReadInfo('');
    try {
      const { rezultat: r } = await preberiRacun(b64, mime);
      setDescription((d) => d || r.opis);
      setAmount((a) => a || r.znesek);
      if (/^\d{4}-\d{2}-\d{2}$/.test(r.datum)) setDate(formatUserDate(r.datum));
      setCategory((c) => (c === 'other' ? r.kategorija : c));
      setReadInfo('Podatke z računa je prebral AI. Preverite jih pred pošiljanjem.');
    } catch (e) {
      setReadInfo(`Računa ni bilo mogoče prebrati: ${errorText(e)} Podatke vpišite ročno.`);
    } finally {
      setReading(false);
    }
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

  if (!canWrite) return <Screen><P>Strošek lahko vnese starš z aktivno naročnino. Vse vnesene stroške še naprej vidite.</P></Screen>;

  return (
    <Screen>
      <P muted>Drugi starš dobi obvestilo in strošek potrdi. Šele potem se upošteva v stanju med vama.</P>
      {aiAvailable && <P small muted>Namig: najprej fotografirajte račun. Opis, znesek in datum se izpolnijo sami, preverite jih pred pošiljanjem.</P>}
      <Field label="Opis" value={description} onChangeText={setDescription} placeholder="npr. Zimska bunda, Lana" />
      <Field label="Znesek v €" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="89,90" />
      <Field label="Datum" value={date} onChangeText={setDate} />
      <Text style={ui.label}>Kategorija</Text>
      <Row>
        {CATEGORIES.map((c) => (
          <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </Row>
      <Text style={ui.label}>Za katerega otroka</Text>
      <Row>
        <Chip label="Za vse" selected={childId === null} onPress={() => setChildId(null)} />
        {children.map((c) => (
          <Chip key={c.id} label={c.name} selected={childId === c.id} onPress={() => setChildId(c.id)} />
        ))}
      </Row>
      <Text style={ui.label}>Koliko plačate vi</Text>
      <Row>
        {[50, 60, 40, 100].map((n) => (
          <Chip key={n} label={`${n} %`} selected={share === n} onPress={() => setShare(n)} />
        ))}
      </Row>
      <P small muted>
        {share === 100 ? 'Strošek krijete v celoti vi. Zabeležen je samo za pregled.' : `Drugi starš krije ${100 - share} %.`}
      </P>
      <Row>
        <Button flex variant="secondary" title="Fotografiraj račun" onPress={() => pickPhoto(true)} />
        <Button flex variant="secondary" title="Izberi sliko" onPress={() => pickPhoto(false)} />
      </Row>
      {reading && <P small muted>Berem račun …</P>}
      {readInfo ? (
        <Notice tone={readInfo.startsWith('Podatke') ? 'ok' : 'warn'}>
          <P small>{readInfo}</P>
        </Notice>
      ) : null}
      {photo && <Image source={{ uri: photo.uri }} style={{ width: 120, height: 160, borderRadius: 6 }} accessibilityLabel="Fotografija računa" />}
      <ErrorText>{error}</ErrorText>
      <Button title="Pošlji v potrditev" onPress={save} loading={busy} />
    </Screen>
  );
}
