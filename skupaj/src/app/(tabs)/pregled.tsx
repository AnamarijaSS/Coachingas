import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { Badge, Button, Card, ErrorText, Eyebrow, H1, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { parentOn, visitTime, visitsOn } from '@/lib/custody';
import { addDays, formatDateTime, formatDay, formatTime, todayIso, toIso } from '@/lib/dates';
import { formatEur } from '@/lib/money';
import { PUSH_SUPPORTED } from '@/lib/push';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { AppNotification, EventRow, Expense, FamilyStats, Override, Schedule, SwapRequest } from '@/lib/types';

type Handover = { day: string; to: string } | null;

export default function Pregled() {
  const { family, userId, myRole, canWrite, memberName, children, otherParent, aiConsented } = useApp();
  const [schedule, setSchedule] = useState<Schedule | null | undefined>(undefined);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [overrides, setOverrides] = useState<Map<string, Override>>(new Map());
  const [swaps, setSwaps] = useState<SwapRequest[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [unread, setUnread] = useState(0);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [notes, setNotes] = useState<AppNotification[]>([]);
  const [stats, setStats] = useState<FamilyStats | null>(null);
  const [hasPushToken, setHasPushToken] = useState(true);
  const [error, setError] = useState('');

  const isPrivate = myRole === 'parent' || myRole === 'observer';
  const today = todayIso();

  const load = useCallback(async () => {
    if (!family || !userId) return;
    setError('');
    const from = today;
    const to = addDays(today, 21);
    const tomorrowEnd = new Date();
    tomorrowEnd.setHours(0, 0, 0, 0);
    tomorrowEnd.setDate(tomorrowEnd.getDate() + 2);
    const [s, o, w, e, n, t] = await Promise.all([
      supabase.from('custody_schedules').select('*').eq('family_id', family.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('custody_overrides').select('*').eq('family_id', family.id).gte('day', from).lte('day', to),
      supabase.from('swap_requests').select('*').eq('family_id', family.id).eq('status', 'pending'),
      supabase
        .from('events')
        .select('*')
        .eq('family_id', family.id)
        .gte('starts_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString())
        .lt('starts_at', tomorrowEnd.toISOString())
        .order('starts_at'),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(12),
      supabase.from('push_tokens').select('token').limit(1),
    ]);
    const err = s.error || o.error || w.error || e.error || n.error;
    if (err) setError(errorText(err));
    setSchedule((s.data?.[0] as Schedule) ?? null);
    setSchedules((s.data ?? []) as Schedule[]);
    setOverrides(new Map(((o.data ?? []) as Override[]).map((x) => [x.day, x])));
    setSwaps((w.data ?? []) as SwapRequest[]);
    setEvents((e.data ?? []) as EventRow[]);
    const list = (n.data ?? []) as AppNotification[];
    setNotes(list);
    setHasPushToken((t.data ?? []).length > 0);

    if (isPrivate) {
      const [ex, msgs, st] = await Promise.all([
        supabase.from('expenses').select('*').eq('family_id', family.id).eq('status', 'pending'),
        supabase.from('messages').select('id').eq('family_id', family.id).neq('sender_id', userId).order('seq', { ascending: false }).limit(200),
        supabase.rpc('family_stats', { p_family: family.id }),
      ]);
      setExpenses((ex.data ?? []) as Expense[]);
      const ids = (msgs.data ?? []).map((m) => m.id);
      if (ids.length) {
        const { data: reads } = await supabase.from('message_reads').select('message_id').eq('user_id', userId).in('message_id', ids);
        setUnread(ids.length - (reads ?? []).length);
      } else setUnread(0);
      setStats((st.data as FamilyStats) ?? null);
    }

    // Prikazana obvestila označimo kot prebrana; poudarek ostane do naslednjega odprtja.
    const unseen = list.filter((x) => !x.read_at).map((x) => x.id);
    if (unseen.length) await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', unseen);
  }, [family, userId, isPrivate, today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const who = schedule === undefined ? undefined : parentOn(today, schedules, overrides);
  let handover: Handover = null;
  if (schedule) {
    for (let i = 1; i <= 21; i++) {
      const d = addDays(today, i);
      const p = parentOn(d, schedules, overrides);
      if (p && p !== parentOn(addDays(d, -1), schedules, overrides)) {
        handover = { day: d, to: p };
        break;
      }
    }
  }

  const swapsForMe = swaps.filter((s) => s.requested_by !== userId);
  const swapsMine = swaps.filter((s) => s.requested_by === userId);
  const expensesForMe = expenses.filter((x) => x.paid_by !== userId);
  const expensesMine = expenses.filter((x) => x.paid_by === userId);
  const todo = (myRole === 'parent' ? swapsForMe.length + expensesForMe.length : 0) + unread;

  const firstSteps: { title: string; href: Href }[] = [];
  if (myRole === 'parent') {
    if (!otherParent) firstSteps.push({ title: 'Povabite drugega starša', href: '/druzina' });
    if (children.length === 0) firstSteps.push({ title: 'Dodajte otroke', href: '/otroci' });
    if (schedule === null) firstSteps.push({ title: 'Nastavite urnik bivanja', href: '/urnik' });
    if (PUSH_SUPPORTED && !hasPushToken) firstSteps.push({ title: 'Vklopite obvestila na tem telefonu', href: '/nastavitve' });
    if (!aiConsented) firstSteps.push({ title: 'Po želji vklopite AI pomoč', href: '/nastavitve' });
  }

  return (
    <Screen>
      <Eyebrow>{formatDay(today)}</Eyebrow>
      <H1>Danes</H1>
      <AccessBanner showTrial />
      <ErrorText>{error}</ErrorText>

      <Card style={{ backgroundColor: who && who === userId ? colors.accentSoft : who ? colors.other : colors.surface }}>
        <P>
          {who === undefined
            ? ' '
            : who === null
              ? 'Urnik bivanja še ni nastavljen.'
              : who === userId
                ? 'Otroci so danes pri vas.'
                : `Otroci so danes pri: ${memberName(who)}.`}
        </P>
        {schedule
          ? visitsOn(today, schedules, overrides).map((v, i) => (
              <P key={`v${i}`} small>
                Danes obisk {visitTime(v)}: {v.parent === userId ? 'otroci pridejo k vam' : `otroci so pri: ${memberName(v.parent)}`}.
              </P>
            ))
          : null}
        {handover && (
          <P small muted>
            Naslednja predaja: {formatDay(handover.day)}, {handover.to === userId ? 'otroci pridejo k vam' : `otroci gredo k: ${memberName(handover.to)}`}.
          </P>
        )}
        {events.map((e) => (
          <P key={e.id} small>
            {toIso(new Date(e.starts_at)) === today ? 'Danes' : 'Jutri'} ob {formatTime(e.starts_at)} · {e.title}
          </P>
        ))}
        {handover && children.length > 0 && (
          <Button variant="link" title="Seznam za menjavo" onPress={() => router.push({ pathname: '/otrok/[id]', params: { id: children[0].id } })} />
        )}
      </Card>

      {firstSteps.length > 0 && (
        <Card>
          <H2>Prvi koraki</H2>
          <P small muted>Ko je vse nastavljeno, Nestalong sam opomni na predaje, stroške in prošnje.</P>
          {firstSteps.map((s) => (
            <LinkLine key={s.title} title={s.title} onPress={() => router.push(s.href)} />
          ))}
        </Card>
      )}

      {isPrivate && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>Čaka na vas</H2>
            {todo > 0 ? <Badge label={String(todo)} tone="warn" /> : <Badge label="vse urejeno" tone="ok" />}
          </Row>
          {unread > 0 && <LinkLine title={`${unread === 1 ? 'Neprebrano sporočilo' : `Neprebrana sporočila: ${unread}`}`} onPress={() => router.push('/sporocila')} />}
          {myRole === 'parent' &&
            swapsForMe.map((s) => (
              <LinkLine key={s.id} title={`Prošnja za zamenjavo: ${s.days.map(formatDay).join(', ')}`} onPress={() => router.push('/koledar')} />
            ))}
          {myRole === 'parent' &&
            expensesForMe.map((x) => (
              <LinkLine key={x.id} title={`Strošek za potrditev: ${x.description}, ${formatEur(x.amount_cents)}`} onPress={() => router.push('/stroski')} />
            ))}
          {todo === 0 && <P small muted>Ni odprtih zadev. Ko drugi starš kaj pošlje, se pojavi tukaj.</P>}
          {(swapsMine.length > 0 || expensesMine.length > 0) && (
            <P small muted>
              Na odgovor drugega starša čaka: {[swapsMine.length && `prošenj ${swapsMine.length}`, expensesMine.length && `stroškov ${expensesMine.length}`].filter(Boolean).join(', ')}.
            </P>
          )}
        </Card>
      )}

      {canWrite && (
        <Row>
          <Button flex variant="secondary" title="Obvestilo vrtca v koledar" onPress={() => router.push('/obvestilo')} />
          <Button flex variant="secondary" title="Nov strošek" onPress={() => router.push('/strosek')} />
        </Row>
      )}

      {notes.length > 0 && <H2>Obvestila</H2>}
      {notes.map((n) => (
        <Pressable key={n.id} accessibilityRole="button" onPress={() => router.push(n.link as Href)}>
          <Card style={n.read_at ? undefined : { borderColor: colors.accentSoftBorder, backgroundColor: colors.accentSoft }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{n.title}</Text>
            {n.body ? <P small>{n.body}</P> : null}
            <Text style={{ fontSize: 11, color: colors.faint }}>{formatDateTime(n.created_at)}</Text>
          </Card>
        </Pressable>
      ))}

      {stats && stats.messages + stats.swaps_accepted + stats.expenses_decided > 0 && (
        <Card>
          <H2>Vaš skupni zapis</H2>
          <P small>
            Od {formatDay(toIso(new Date(stats.since)))}: {stats.messages} sporočil, {stats.swaps_accepted} dogovorjenih zamenjav, {stats.expenses_decided} urejenih stroškov
            {stats.expenses_cents ? ` (${formatEur(stats.expenses_cents)} potrjenih)` : ''}.
          </P>
          <Badge label={stats.chain_ok ? 'Zapis sporočil je nepoškodovan' : 'Zapis sporočil je treba preveriti'} tone={stats.chain_ok ? 'ok' : 'err'} />
          <P small muted>Zapis ostane vaš: berete in izvozite ga lahko tudi brez naročnine.</P>
        </Card>
      )}
    </Screen>
  );
}

function LinkLine({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.bgAlt }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontSize: 15, color: colors.ink, flex: 1 }}>{title}</Text>
        <Text style={{ fontSize: 15, color: colors.accentDark }}>›</Text>
      </View>
    </Pressable>
  );
}
