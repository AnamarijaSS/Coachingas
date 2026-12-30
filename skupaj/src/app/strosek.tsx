import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text } from 'react-native';
import { Button, Check, Chip, ErrorText, Field, Notice, P, Row, Screen, styles as ui } from '@/components/ui';
import { preberiRacun } from '@/lib/ai';
import { useApp } from '@/lib/app-state';
import { formatUserDate, parseUserDate, todayIso } from '@/lib/dates';
import { CATEGORIES, agreedPayerPct, currentAgreements, formatEur, parseEur } from '@/lib/money';
import { errorText, supabase } from '@/lib/supabase';
import type { Expense, ExpenseAgreement } from '@/lib/types';

export default function Strosek() {
  const { family, children, canWrite, aiAvailable: aiOn, can, userId, otherParent, memberName, myRole } = useApp();
  const aiAvailable = aiOn && can('premium');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<Expense['category']>('other');
  const [childId, setChildId] = useState<string | null>(null);
  // Razdelitev: odstotek, ki ga plača plačnik, ali točen znesek, ki ga krije drugi starš.
  const [splitMode, setSplitMode] = useState<'pct' | 'eur'>('pct');
  const [share, setShare] = useState(50);
  const [customPct, setCustomPct] = useState('');
  const [otherEur, setOtherEur] = useState('');
  const [agreed, setAgreed] = useState(50);
  const [remember, setRemember] = useState(false);
  const [agreement, setAgreement] = useState<ExpenseAgreement | null>(null);
  const [touched, setTouched] = useState(false);

  // Skupni dogovor ima prednost pred zapomnjenim lastnim deležem.
  useEffect(() => {
    if (!family) return;
    supabase
      .from('expense_agreements')
      .select('*')
      .eq('family_id', family.id)
      .in('status', ['accepted'])
      .then(({ data }) => setAgreement(currentAgreements((data ?? []) as ExpenseAgreement[]).active));
  }, [family]);

  const byAgreement = userId ? agreedPayerPct(agreement, userId, category) : null;
  useEffect(() => {
    if (byAgreement === null || touched) return;
    setSplitMode('pct');
    setShare(byAgreement);
    setCustomPct(String(byAgreement));
  }, [byAgreement, touched]);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from('notification_prefs')
      .select('moj_delez')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        const d = (data as { moj_delez?: number } | null)?.moj_delez;
        if (typeof d === 'number') {
          setAgreed(d);
          setShare(d);
          if (![50, 100, 0].includes(d)) setCustomPct(String(d));
        }
      });
  }, [userId]);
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

  const otherName = otherParent ? memberName(otherParent.user_id) : 'drugi starš';
  const previewCents = parseEur(amount);
  const presets = [50, 100, 0, agreed, ...(byAgreement !== null ? [byAgreement] : [])];
  const effectivePct = splitMode === 'pct' ? (share === -1 || !presets.includes(share) ? Number(customPct) : share) : null;
  const otherPreview =
    previewCents == null
      ? null
      : splitMode === 'eur'
        ? (otherEur.trim() === '0' ? 0 : parseEur(otherEur))
        : effectivePct != null && Number.isFinite(effectivePct) && effectivePct >= 0 && effectivePct <= 100
          ? Math.round((previewCents * (100 - effectivePct)) / 100)
          : null;
  const splitPreview =
    effectivePct === 100
      ? 'Strošek krijete v celoti vi. Zabeležen je za pregled, drugi starš ga ne vrača.'
      : otherPreview == null
        ? 'Vpišite znesek in delež, da vidite, koliko krije vsak.'
        : `${otherName} krije ${formatEur(otherPreview)}, vi ${formatEur((previewCents ?? 0) - otherPreview)}. Delež potrdi drugi starš skupaj s stroškom.`;

  async function save() {
    setError('');
    if (!family) return;
    if (!description.trim()) return setError('Vpišite, za kaj je strošek.');
    const cents = parseEur(amount);
    if (!cents) return setError('Znesek vpišite kot 24,90.');
    const iso = parseUserDate(date);
    if (!iso) return setError('Datum vpišite kot 6. 12. 2026.');
    let pct = share;
    let otherCents: number | null = null;
    if (splitMode === 'pct' && (share === -1 || !presets.includes(share))) {
      const n = Number(customPct.replace(',', '.').replace('%', '').trim());
      if (!Number.isInteger(n) || n < 0 || n > 100) return setError('Vaš delež vpišite kot celo število med 0 in 100, na primer 70.');
      pct = n;
    }
    if (splitMode === 'eur') {
      const c = otherEur.trim() === '0' ? 0 : parseEur(otherEur);
      if (c === null) return setError('Znesek drugega starša vpišite kot 30,00.');
      if (c > cents) return setError('Drugi starš ne more kriti več, kot je strošek.');
      otherCents = c;
      pct = Math.round(((cents - c) / cents) * 100);
    }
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
        payer_share_pct: pct,
        other_share_cents: otherCents,
        expense_date: iso,
        receipt_path: receiptPath,
      });
      if (e) throw e;
      if (remember && splitMode === 'pct' && userId) {
        await supabase.from('notification_prefs').upsert({ user_id: userId, moj_delez: pct, updated_at: new Date().toISOString() });
      }
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!canWrite) return <Screen><P>{myRole === 'parent' ? 'Strošek lahko vnese starš z aktivno naročnino. Vse vnesene stroške še naprej vidite.' : 'Stroške vpisujeta starša.'}</P></Screen>;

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
      <Text style={ui.label}>Kako si ga razdelita</Text>
      <Row>
        {byAgreement !== null && (
          <Chip label={`Po dogovoru ${byAgreement} : ${100 - byAgreement}`} selected={splitMode === 'pct' && share === byAgreement} onPress={() => { setSplitMode('pct'); setShare(byAgreement); setCustomPct(String(byAgreement)); }} />
        )}
        <Chip label="Pol-pol" selected={splitMode === 'pct' && share === 50} onPress={() => { setTouched(true); setSplitMode('pct'); setShare(50); }} />
        {byAgreement === null && ![50, 100, 0].includes(agreed) && (
          <Chip label={`Najin dogovor ${agreed} : ${100 - agreed}`} selected={splitMode === 'pct' && share === agreed} onPress={() => { setSplitMode('pct'); setShare(agreed); setCustomPct(String(agreed)); }} />
        )}
        <Chip label="Drug odstotek" selected={splitMode === 'pct' && (share === -1 || !presets.includes(share))} onPress={() => { setTouched(true); setSplitMode('pct'); setShare(-1); setCustomPct(''); }} />
        <Chip label="Točen znesek" selected={splitMode === 'eur'} onPress={() => { setTouched(true); setSplitMode('eur'); }} />
        <Chip label="Plačam v celoti jaz" selected={splitMode === 'pct' && share === 100} onPress={() => { setTouched(true); setSplitMode('pct'); setShare(100); }} />
        <Chip label={`V celoti krije ${otherName}`} selected={splitMode === 'pct' && share === 0} onPress={() => { setTouched(true); setSplitMode('pct'); setShare(0); }} />
      </Row>
      {splitMode === 'pct' && (share === -1 || !presets.includes(share)) && (
        <Field
          label="Koliko odstotkov plačate vi"
          value={customPct}
          onChangeText={(v) => setCustomPct(v)}
          keyboardType="number-pad"
          placeholder="npr. 70"
          hint="Ostalo krije drugi starš."
        />
      )}
      {splitMode === 'eur' && (
        <Field label={`Koliko krije ${otherName}`} value={otherEur} onChangeText={setOtherEur} keyboardType="decimal-pad" placeholder="npr. 30,00" />
      )}
      <P small muted>{splitPreview}</P>
      {byAgreement === null && splitMode === 'pct' && share !== agreed && share !== 0 && share !== 100 && (
        <Check label="Zapomni si to kot najin dogovor za naslednje stroške" checked={remember} onChange={setRemember} />
      )}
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
