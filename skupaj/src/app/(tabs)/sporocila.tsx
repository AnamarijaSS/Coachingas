import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AccessBanner from '@/components/AccessBanner';
import { LockIcon } from '@/components/icons';
import { Button, Chip, ErrorText, Eyebrow, H1, Notice, P, Row, styles as ui } from '@/components/ui';
import { AI_LABEL, bistvo as fetchBistvo, predlagaj, type Bistvo, type Predlog } from '@/lib/ai';
import { useApp } from '@/lib/app-state';
import { addDays, formatDateTime, formatDay, formatTime, todayIso, toIso } from '@/lib/dates';
import { markSeen } from '@/lib/seen';
import { errorText, supabase } from '@/lib/supabase';
import { colors, radius } from '@/lib/theme';
import { checkTone } from '@/lib/tone';
import { TOPICS, topicLabel } from '@/lib/topics';
import type { Message, MessageRead, Topic } from '@/lib/types';


export default function Sporocila() {
  const { family, userId, canWrite, memberName, aiAvailable, peerAi, can, lowContact, topicRequired, toneCheck } = useApp();
  // Če drugi starš skriva čas branja, baza vrne samo »prebrano«, brez časa.
  const showReads = can('standard');
  const [messages, setMessages] = useState<Message[]>([]);
  const [reads, setReads] = useState<MessageRead[]>([]);
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const needsTopic = topicRequired && (topic === 'all' || topic === 'general');
  const [draft, setDraft] = useState('');
  const [warning, setWarning] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [suggestion, setSuggestion] = useState<Predlog | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [insights, setInsights] = useState<Record<string, Bistvo | 'nalaga' | { napaka: string }>>({});
  const scroller = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    if (!family) return;
    const { data, error: e } = await supabase
      .from('messages')
      .select('*')
      .eq('family_id', family.id)
      .order('seq', { ascending: true })
      .limit(1000);
    if (e) return setError(errorText(e));
    const list = (data ?? []) as Message[];
    setMessages(list);
    const { data: r } = await supabase.rpc('read_status', { p_ids: list.map((m) => m.id) });
    const readList = (r ?? []) as MessageRead[];
    setReads(readList);
    // Že pripravljena bistva so shranjena in se ne zaračunajo znova.
    const { data: ins } = await supabase.from('message_insights').select('message_id, data').in('message_id', list.map((m) => m.id));
    if (ins?.length) setInsights((prev) => ({ ...Object.fromEntries(ins.map((x) => [x.message_id, x.data as Bistvo])), ...prev }));
    const unread = list.filter((m) => m.sender_id !== userId && !readList.some((x) => x.message_id === m.id && x.user_id === userId));
    if (unread.length) await supabase.rpc('mark_read', { p_ids: unread.map((m) => m.id) });
    markSeen(['message']);
  }, [family, userId]);

  // Ob odprtju zaslona naloži in nato vsakih 15 s osveži, če povezava v živo zataji.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 15000);
      return () => clearInterval(t);
    }, [load]),
  );

  // Nova sporočila v živo.
  useEffect(() => {
    if (!family) return;
    const channel = supabase
      .channel(`messages-${family.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `family_id=eq.${family.id}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [family, load]);

  async function send(text: string, skipCheck = false) {
    setError('');
    const body = text.trim();
    if (!body || !family) return;
    if (!skipCheck && toneCheck) {
      const tone = checkTone(body);
      if (!tone.ok) return setWarning(tone.reasons);
    }
    setBusy(true);
    const { error: e } = await supabase
      .from('messages')
      .insert({ family_id: family.id, topic: topic === 'all' ? 'general' : topic, body });
    setBusy(false);
    if (e) return setError(errorText(e));
    setDraft('');
    setWarning(null);
    setSuggestion(null);
    setReplyTo(null);
    await load();
    setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
  }

  async function suggest() {
    setError('');
    if (!draft.trim()) return;
    setAiBusy(true);
    try {
      const { rezultat } = await predlagaj(draft, replyTo?.body);
      setSuggestion(rezultat);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setAiBusy(false);
    }
  }

  async function showBistvo(m: Message) {
    if (insights[m.id] && insights[m.id] !== 'nalaga' && !('napaka' in (insights[m.id] as object))) return;
    setInsights((p) => ({ ...p, [m.id]: 'nalaga' }));
    try {
      const { rezultat } = await fetchBistvo(m.id);
      setInsights((p) => ({ ...p, [m.id]: rezultat }));
    } catch (e) {
      setInsights((p) => ({ ...p, [m.id]: { napaka: errorText(e) } }));
    }
  }

  const shown = topic === 'all' ? messages : messages.filter((m) => m.topic === topic);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <Eyebrow>Sporočila</Eyebrow>
              <H1>Pogovor</H1>
            </View>
            <Button variant="link" title="Izvoz" onPress={() => router.push('/izvoz')} />
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 40 }}>
            {TOPICS.map((t) => (
              <Chip key={t.id} label={t.label} selected={topic === t.id} onPress={() => setTopic(t.id)} />
            ))}
          </ScrollView>
          <AccessBanner />
          <ErrorText>{error}</ErrorText>
        </View>

        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 20, gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' }}
          onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', backgroundColor: colors.bgAlt, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
            <LockIcon color={colors.muted} />
            <Text style={{ fontSize: 12, color: colors.muted }}>Poslana sporočila ostanejo taka, kot so. Tako sta zaščitena oba.</Text>
          </View>
          {shown.length === 0 && (
            <View style={{ alignItems: 'center', paddingVertical: 32, gap: 6 }}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: colors.ink }}>{topic === 'all' ? 'Tukaj bo vajin pogovor' : 'Na to temo še ni sporočil'}</Text>
              <P small muted>Pišite o otrocih, kratko in jasno. Drugi starš dobi obvestilo.</P>
            </View>
          )}
          {shown.map((m, i) => {
            const mine = m.sender_id === userId;
            const read = reads.find((r) => r.message_id === m.id && r.user_id !== m.sender_id);
            const day = toIso(new Date(m.created_at));
            const newDay = i === 0 || toIso(new Date(shown[i - 1].created_at)) !== day;
            return (
              <View key={m.id} style={{ gap: 10 }}>
                {newDay && (
                  <Text style={{ alignSelf: 'center', fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 6 }}>
                    {day === todayIso() ? 'Danes' : day === addDays(todayIso(), -1) ? 'Včeraj' : formatDay(day)}
                  </Text>
                )}
              <View style={{ maxWidth: '82%', alignSelf: mine ? 'flex-end' : 'flex-start', alignItems: mine ? 'flex-end' : 'flex-start' }}>
                <View
                  style={{
                    backgroundColor: mine ? colors.accentSoft : colors.surface,
                    borderWidth: mine ? 0 : 1,
                    borderColor: colors.border,
                    borderRadius: 18,
                    borderBottomRightRadius: mine ? 6 : 18,
                    borderBottomLeftRadius: mine ? 18 : 6,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}
                >
                  <Text style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} selectable>
                    {m.body}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: colors.faint, marginTop: 4 }}>
                  {mine ? 'Vi' : memberName(m.sender_id)} · {formatTime(m.created_at)}
                  {topic === 'all' && m.topic !== 'general' ? ` · ${topicLabel(m.topic)}` : ''}
                  {mine && showReads ? (read ? (read.read_at ? ` · prebrano ${formatDateTime(read.read_at)}` : ' · prebrano') : ' · dostavljeno') : ''}
                </Text>
                {!mine && canWrite && (
                  <Row style={{ gap: 2 }}>
                    {aiAvailable && peerAi && !insights[m.id] && <Button variant="link" title="Bistvo" onPress={() => showBistvo(m)} />}
                    <Button variant="link" title="Odgovori" onPress={() => setReplyTo(m)} />
                  </Row>
                )}
                <InsightCard value={insights[m.id]} onReply={canWrite ? () => setReplyTo(m) : undefined} />
              </View>
              </View>
            );
          })}
        </ScrollView>

        {warning && (
          <View style={{ paddingHorizontal: 12, paddingBottom: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <Notice>
              <Text style={{ fontWeight: '600', color: colors.warnInk }}>To bo morda zvenelo ostreje, kot želite</Text>
              {warning.map((w) => (
                <P key={w} small>{w}</P>
              ))}
              <P small muted>Pomaga, če opišete, kaj se je zgodilo, in predlagate rešitev. Poslanega sporočila ni mogoče spremeniti.</P>
              <Row>
                {aiAvailable && <Button flex title="Predlagaj mirnejše" onPress={suggest} loading={aiBusy} />}
                <Button flex variant={aiAvailable ? 'secondary' : 'primary'} title="Popravim besedilo" onPress={() => setWarning(null)} />
                <Button flex variant="secondary" title="Vseeno pošlji" onPress={() => send(draft, true)} />
              </Row>
            </Notice>
          </View>
        )}

        {suggestion && (
          <View style={{ paddingHorizontal: 12, paddingBottom: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <Notice tone="ok">
              <Text style={{ fontWeight: '600', color: colors.okInk }}>Predlog mirnejše različice</Text>
              {suggestion.besedilo ? (
                <Text style={{ fontSize: 15, lineHeight: 21, color: colors.ink }} selectable>
                  {suggestion.besedilo}
                </Text>
              ) : null}
              {suggestion.opomba ? <P small muted>{suggestion.opomba}</P> : null}
              <P small muted>{AI_LABEL}</P>
              <Row>
                {suggestion.besedilo ? (
                  <Button
                    flex
                    title="Uporabi predlog"
                    onPress={() => {
                      setDraft(suggestion.besedilo);
                      setSuggestion(null);
                      setWarning(null);
                    }}
                  />
                ) : null}
                <Button flex variant="secondary" title="Obdrži svoje" onPress={() => setSuggestion(null)} />
              </Row>
            </Notice>
          </View>
        )}

        {replyTo && canWrite && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: colors.bgAlt }}>
            <Text style={{ flex: 1, fontSize: 12, color: colors.muted }} numberOfLines={1}>
              Odgovor na: {replyTo.body}
            </Text>
            <Button variant="link" title="Prekliči" onPress={() => setReplyTo(null)} />
          </View>
        )}

        {canWrite && needsTopic && (
          <View style={{ paddingHorizontal: 20, paddingTop: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <P small muted>Zgoraj izberite temo, da bo pogovor kasneje lažje najti.</P>
          </View>
        )}
        {canWrite && lowContact && (
          <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
            <P small muted>Vklopljen je način Manj stika. Spremenite ga lahko v Nastavitvah.</P>
          </View>
        )}
        {canWrite && (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', padding: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
            <TextInput
              accessibilityLabel="Novo sporočilo"
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                if (warning) setWarning(null);
                if (suggestion) setSuggestion(null);
              }}
              placeholder={needsTopic ? 'Najprej zgoraj izberite temo' : topic === 'all' ? 'Napišite sporočilo …' : `Sporočilo o temi ${topicLabel(topic).toLowerCase()} …`}
              placeholderTextColor={colors.faint}
              multiline
              style={[ui.input, { flex: 1, minHeight: 48, maxHeight: 140, paddingTop: 13, borderRadius: 24, paddingHorizontal: 18 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
            />
            {aiAvailable && <Button variant="secondary" title="Mirneje" onPress={suggest} loading={aiBusy} disabled={!draft.trim()} />}
            <Button title="Pošlji" onPress={() => send(draft)} loading={busy} disabled={!draft.trim() || needsTopic} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function InsightCard({ value, onReply }: { value: Bistvo | 'nalaga' | { napaka: string } | undefined; onReply?: () => void }) {
  if (!value) return null;
  if (value === 'nalaga') return <P small muted>Pripravljam bistvo …</P>;
  if ('napaka' in value) return <P small muted>{value.napaka}</P>;
  return (
    <View
      accessibilityLabel="Bistvo sporočila"
      style={{ marginTop: 6, borderLeftWidth: 3, borderLeftColor: colors.otherBorder, paddingLeft: 10, gap: 3, maxWidth: '100%' }}
    >
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>Bistvo · povzetek AI, izvirnik je zgoraj</Text>
      <Text style={{ fontSize: 14, color: colors.ink }}>{value.bistvo}</Text>
      {value.vprasanja.length > 0 && (
        <Text style={{ fontSize: 13, color: colors.ink }}>Čaka na vaš odgovor: {value.vprasanja.join(' · ')}</Text>
      )}
      {value.roki.length > 0 && <Text style={{ fontSize: 13, color: colors.ink }}>Roki: {value.roki.join(', ')}</Text>}
      {!value.odgovor_potreben && <Text style={{ fontSize: 12, color: colors.muted }}>Odgovor ni potreben.</Text>}
      {value.odgovor_potreben && onReply && <Button variant="link" title="Odgovori na to" onPress={onReply} />}
    </View>
  );
}
