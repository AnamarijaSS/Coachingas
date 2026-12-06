import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AccessBanner from '@/components/AccessBanner';
import { LockIcon } from '@/components/icons';
import { Button, Chip, ErrorText, Eyebrow, H1, Notice, P, Row, styles as ui } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatDateTime } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { checkTone } from '@/lib/tone';
import { TOPICS } from '@/lib/topics';
import type { Message, MessageRead, Topic } from '@/lib/types';


export default function Sporocila() {
  const { family, userId, canWrite, memberName } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [reads, setReads] = useState<MessageRead[]>([]);
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const [draft, setDraft] = useState('');
  const [warning, setWarning] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    const { data: r } = await supabase.from('message_reads').select('*').in('message_id', list.map((m) => m.id));
    setReads((r ?? []) as MessageRead[]);
    const unread = list.filter((m) => m.sender_id !== userId && !(r ?? []).some((x) => x.message_id === m.id && x.user_id === userId));
    if (unread.length) await supabase.rpc('mark_read', { p_ids: unread.map((m) => m.id) });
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
    if (!skipCheck) {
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
    await load();
    setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', backgroundColor: colors.bgAlt, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
            <LockIcon color={colors.muted} />
            <Text style={{ fontSize: 12, color: colors.muted }}>Sporočil ni mogoče urejati ali brisati</Text>
          </View>
          {shown.length === 0 && <P muted small>Tu še ni sporočil.</P>}
          {shown.map((m) => {
            const mine = m.sender_id === userId;
            const read = reads.find((r) => r.message_id === m.id && r.user_id !== m.sender_id);
            return (
              <View key={m.id} style={{ maxWidth: '82%', alignSelf: mine ? 'flex-end' : 'flex-start', alignItems: mine ? 'flex-end' : 'flex-start' }}>
                <View style={{ backgroundColor: mine ? colors.accentSoft : colors.other, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 }}>
                  <Text style={{ fontSize: 15, lineHeight: 21, color: mine ? colors.ink : colors.otherInk }} selectable>
                    {m.body}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: colors.faint, marginTop: 3 }}>
                  {mine ? 'Jaz' : memberName(m.sender_id)} · {formatDateTime(m.created_at)}
                  {mine ? (read ? ` · prebrano ${formatDateTime(read.read_at)}` : ' · še ni prebrano') : ''}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        {warning && (
          <View style={{ paddingHorizontal: 12, paddingBottom: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <Notice>
              <Text style={{ fontWeight: '600', color: colors.warnInk }}>Sporočilo lahko zveni obtožujoče</Text>
              {warning.map((w) => (
                <P key={w} small>{w}</P>
              ))}
              <P small muted>Poskusite opisati, kaj se je zgodilo, in predlagati rešitev. Sporočilo bo trajno shranjeno.</P>
              <Row>
                <Button flex title="Uredim besedilo" onPress={() => setWarning(null)} />
                <Button flex variant="secondary" title="Pošlji vseeno" onPress={() => send(draft, true)} />
              </Row>
            </Notice>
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
              }}
              placeholder={topic === 'all' ? 'Sporočilo (tema: splošno)' : 'Sporočilo'}
              placeholderTextColor={colors.faint}
              multiline
              style={[ui.input, { flex: 1, minHeight: 46, maxHeight: 140, paddingTop: 12 }]}
            />
            <Button variant="dark" title="Pošlji" onPress={() => send(draft)} loading={busy} disabled={!draft.trim()} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
