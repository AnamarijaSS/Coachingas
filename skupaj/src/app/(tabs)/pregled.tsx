import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { BagIcon, BallIcon, BookIcon, CalendarIcon, ExportIcon, MessageIcon, NoteIcon, SwapIcon, WalletIcon } from '@/components/icons';
import RelationCard from '@/components/RelationCard';
import { Badge, Button, Card, ErrorText, Eyebrow, H1, H2, P, Row, Screen } from '@/components/ui';
import { k, pri } from '@/lib/sklon';
import { useApp } from '@/lib/app-state';
import { parentOn, visitTime, visitsOn } from '@/lib/custody';
import { addDays, formatDateTime, formatDay, formatTime, todayIso, toIso } from '@/lib/dates';
import { balanceFor, currentAgreements, formatEur, otherShareCents } from '@/lib/money';
import { mislDneva } from '@/lib/misli';
import { activitiesOn, driverFor, eventTitle, hhmm, inPrep, useSchool } from '@/lib/sola';
import { PUSH_SUPPORTED } from '@/lib/push';
import { errorText, supabase } from '@/lib/supabase';
import { colors, fonts, radius, shadow } from '@/lib/theme';
import type { AppNotification, EventRow, Expense, ExpenseAgreement, FamilyStats, Override, Schedule, Settlement, SwapRequest } from '@/lib/types';

type Handover = { day: string; to: string } | null;

export default function Pregled() {
  const { family, userId, myRole, canWrite, memberName, roleName, members, children, otherParent, aiConsented, relation } = useApp();
  const [schedule, setSchedule] = useState<Schedule | null | undefined>(undefined);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [overrides, setOverrides] = useState<Map<string, Override>>(new Map());
  const [swaps, setSwaps] = useState<SwapRequest[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());
  const [agreements, setAgreements] = useState<ExpenseAgreement[]>([]);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [unread, setUnread] = useState(0);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [notes, setNotes] = useState<AppNotification[]>([]);
  const [stats, setStats] = useState<FamilyStats | null>(null);
  const [hasPushToken, setHasPushToken] = useState(true);
  const [error, setError] = useState('');

  const isPrivate = myRole === 'parent' || myRole === 'observer';
  const today = todayIso();
  const misel = mislDneva(relation);
  const school = useSchool(family?.id);
  const loadSchool = school.load;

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
      const [ex, msgs, st, se, ss, ag] = await Promise.all([
        supabase.from('expenses').select('*').eq('family_id', family.id).in('status', ['pending', 'approved']).limit(1000),
        supabase.from('messages').select('id').eq('family_id', family.id).neq('sender_id', userId).order('seq', { ascending: false }).limit(200),
        supabase.rpc('family_stats', { p_family: family.id }),
        supabase.from('settlements').select('*').eq('family_id', family.id),
        supabase.from('settlement_status').select('settlement_id, status').eq('family_id', family.id),
        supabase.from('expense_agreements').select('*').eq('family_id', family.id).order('created_at', { ascending: false }).limit(20),
      ]);
      const exList = (ex.data ?? []) as Expense[];
      setExpenses(exList.filter((x) => x.status === 'pending'));
      setAllExpenses(exList);
      setSettlements((se.data ?? []) as Settlement[]);
      setConfirmedIds(new Set(((ss.data ?? []) as { settlement_id: string; status: string }[]).filter((x) => x.status === 'confirmed').map((x) => x.settlement_id)));
      setAgreements((ag.data ?? []) as ExpenseAgreement[]);
      const ids = (msgs.data ?? []).map((m) => m.id);
      if (ids.length) {
        const { data: reads } = await supabase.from('message_reads').select('message_id').eq('user_id', userId).in('message_id', ids);
        setUnread(ids.length - (reads ?? []).length);
      } else setUnread(0);
      setStats((st.data as FamilyStats) ?? null);
    }

    setUpdatedAt(new Date());
    // Prikazana obvestila označimo kot prebrana; poudarek ostane do naslednjega odprtja.
    const unseen = list.filter((x) => !x.read_at).map((x) => x.id);
    if (unseen.length) await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', unseen);
  }, [family, userId, isPrivate, today]);

  // Ob vrnitvi na zaslon in vsako minuto, dokler je odprt.
  useFocusEffect(
    useCallback(() => {
      load();
      loadSchool();
      const t = setInterval(() => {
        load();
        loadSchool();
      }, 60000);
      return () => clearInterval(t);
    }, [load, loadSchool]),
  );

  // V živo: ko drugi starš kaj pošlje, potrdi ali spremeni, se zaslon osveži v sekundi.
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!family) return;
    const again = () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => {
        load();
        loadSchool();
      }, 800);
    };
    const tables = ['swap_requests', 'expenses', 'settlements', 'settlement_status', 'expense_agreements', 'custody_overrides', 'custody_schedules', 'events', 'event_attendance', 'recurring_activities', 'activity_drivers', 'messages'];
    let ch = supabase.channel(`danes-${family.id}`);
    for (const table of tables) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `family_id=eq.${family.id}` }, again);
    if (userId) ch = ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, again);
    ch.subscribe();
    return () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      supabase.removeChannel(ch);
    };
  }, [family, userId, load, loadSchool]);

  const who = schedule === undefined ? undefined : parentOn(today, schedules, overrides);
  // Urnik, ki je shranjen, a se začne pozneje (na primer naslednji ponedeljek).
  const futureStart = schedules.map((s) => s.start_date).filter((d) => d > today).sort()[0] ?? null;

  // Ta teden v šoli: vaja danes, testi v 7 dneh, dejavnosti danes in jutri, nastopi brez odgovora.
  const childName = (id: string | null) => children.find((c) => c.id === id)?.name ?? 'Otroci';
  const dayWord = (d: string) => (d === today ? 'danes' : d === addDays(today, 1) ? 'jutri' : formatDay(d));
  const schoolItems: string[] = [];
  for (const e of school.tests) {
    const d = toIso(new Date(e.starts_at));
    if (d < today || d > addDays(today, 7)) continue;
    const subj = e.subject ? ` (${e.subject})` : '';
    if (inPrep(e, today) && parentOn(today, school.schedules, school.overrides) === userId) schoolItems.push(`${childName(e.child_id)}: vaja za ocenjevanje${subj}, ocenjevanje ${dayWord(d)}`);
    else schoolItems.push(`${childName(e.child_id)}: ocenjevanje${subj}, ${dayWord(d)}`);
  }
  for (const d of [today, addDays(today, 1)]) {
    for (const a of activitiesOn(d, school.activities)) {
      const { driver } = driverFor(a, d, school.drivers, school.schedules, school.overrides);
      schoolItems.push(`${a.title} ${dayWord(d)} ob ${hhmm(a.start_time)} · pelje ${driver ? roleName(driver) : 'še ni dogovorjeno'}`);
    }
  }
  for (const e of school.performances) {
    const d = toIso(new Date(e.starts_at));
    if (d < today || d > addDays(today, 14)) continue;
    const answered = school.attendance.some((x) => x.event_id === e.id && x.user_id === userId);
    // Starš brez odgovora vidi nastop v »Čaka na vas«, zato ga tu ne ponavljamo.
    if (!answered && myRole === 'parent') continue;
    schoolItems.push(`${e.title}, ${dayWord(d)}${answered ? '' : ': ali pridete?'}`);
  }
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
  const { pending: proposal } = currentAgreements(agreements);
  const proposalForMe = myRole === 'parent' && proposal && proposal.proposed_by !== userId ? proposal : null;
  const receiptsForMe = myRole === 'parent' ? settlements.filter((x) => x.to_user === userId && !confirmedIds.has(x.id)) : [];
  const attendanceForMe =
    myRole === 'parent'
      ? school.performances.filter((e) => {
          const d = toIso(new Date(e.starts_at));
          return d >= today && d <= addDays(today, 14) && !school.attendance.some((x) => x.event_id === e.id && x.user_id === userId);
        })
      : [];
  const todo =
    (myRole === 'parent' ? swapsForMe.length + expensesForMe.length + receiptsForMe.length + attendanceForMe.length + (proposalForMe ? 1 : 0) : 0) + unread;
  const balance = userId && myRole === 'parent' ? balanceFor(userId, allExpenses, settlements, confirmedIds) : 0;
  // Moji prevozi v naslednjih 7 dneh.
  const myDrives: string[] = [];
  if (myRole === 'parent') {
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      for (const a of activitiesOn(d, school.activities)) {
        if (driverFor(a, d, school.drivers, school.schedules, school.overrides).driver === userId) myDrives.push(`${a.title} ${dayWord(d)} ob ${hhmm(a.start_time)}`);
      }
    }
  }

  const firstSteps: { title: string; href: Href }[] = [];
  if (myRole === 'parent') {
    if (!otherParent) firstSteps.push({ title: 'Povabite drugega starša', href: '/druzina' });
    if (children.length === 0) firstSteps.push({ title: 'Dodajte otroke', href: '/otroci' });
    if (schedule === null && !futureStart) firstSteps.push({ title: 'Nastavite urnik bivanja', href: '/urnik' });
    if (PUSH_SUPPORTED && !hasPushToken) firstSteps.push({ title: 'Vklopite obvestila na telefonu', href: '/nastavitve' });
    if (!aiConsented) firstSteps.push({ title: 'Po želji vklopite AI pomoč', href: '/nastavitve' });
  }

  const myName = (members.find((m) => m.user_id === userId)?.profile?.display_name ?? '').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 10 ? 'Dobro jutro' : hour < 18 ? 'Dober dan' : 'Dober večer';
  const atMine = !!who && who === userId;
  const todayVisits = schedule ? visitsOn(today, schedules, overrides) : [];
  const heroBg = who === undefined || who === null ? colors.surface : atMine ? colors.accentSoft : colors.other;
  const heroBorder = who === undefined || who === null ? colors.border : atMine ? colors.accentSoftBorder : colors.otherBorder;
  const unreadNotes = notes.filter((n) => !n.read_at).length;

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Eyebrow>{formatDay(today)}</Eyebrow>
        <H1>{myName ? `${greeting}, ${myName}` : greeting}</H1>
        <View accessibilityLabel={`Misel dneva: ${misel}`} style={{ flexDirection: 'row', gap: 10, marginTop: 8, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: colors.accentSoftBorder }}>
          <Text style={{ flex: 1, ...(Platform.OS === 'web' ? { fontFamily: fonts.heading } : {}), fontStyle: 'italic', fontSize: 17, lineHeight: 24, color: colors.muted }}>{misel}</Text>
        </View>
      </View>
      <AccessBanner showTrial />

      <QuickActions
        actions={
          canWrite && myRole === 'parent'
            ? [
                { label: 'Sporočilo', Icon: MessageIcon, href: '/sporocila' },
                { label: 'Strošek', Icon: WalletIcon, href: '/strosek' },
                { label: 'Dogodek', Icon: CalendarIcon, href: '/dogodek' },
                { label: 'Zamenjava dni', Icon: SwapIcon, href: '/zamenjava' },
                { label: 'Ocenjevanje', Icon: BookIcon, href: { pathname: '/dogodek', params: { kind: 'test' } } },
                { label: 'Dejavnost', Icon: BallIcon, href: '/dejavnost' },
                { label: 'Obvestilo šole, vrtca', Icon: NoteIcon, href: '/obvestilo' },
                ...(children[0] ? [{ label: 'Kaj spakirati', Icon: BagIcon, href: { pathname: '/otrok/[id]', params: { id: children[0].id } } }] : []),
              ]
            : [
                // Koledar in Otroci so že v spodnjem meniju, zato tu ponudimo, kar je globlje.
                { label: 'Šola in dejavnosti', Icon: BookIcon, href: '/sola' },
                ...(children[0] ? [{ label: 'Kaj spakirati', Icon: BagIcon, href: { pathname: '/otrok/[id]', params: { id: children[0].id } } }] : []),
                ...(myRole === 'parent' ? [{ label: 'Stroški', Icon: WalletIcon, href: '/stroski' }] : []),
                ...(myRole !== 'caregiver' ? [{ label: 'Izvoz zapisa', Icon: ExportIcon, href: '/izvoz' }] : []),
              ]
        }
      />
      <ErrorText>{error}</ErrorText>
      {myRole === 'parent' && relation === null && <RelationCard />}

      <Card style={{ backgroundColor: heroBg, borderColor: heroBorder, padding: 22, gap: 14 }}>
        <Text style={styles.heroLabel}>Danes</Text>
        <Text style={styles.heroTitle}>
          {who === undefined
            ? ' '
            : who === null
              ? futureStart
                ? `Urnik velja od ${formatDay(futureStart)}`
                : 'Urnik bivanja še ni nastavljen'
              : atMine
                ? 'Otroci so pri vas'
                : `Otroci so ${pri(memberName(who))}`}
        </Text>
        {who === null && futureStart && <P small muted>Shranjen urnik velja od {formatDay(futureStart)}. Do takrat dnevi niso razporejeni.</P>}
        {who === null && !futureStart && myRole === 'parent' && canWrite && (
          <P small muted>Ko ga nastavite, oba vidita, kje so otroci, in dobita opomnik dan pred predajo.</P>
        )}
        {todayVisits.map((v, i) => (
          <Pill key={`v${i}`} label={`Obisk ${visitTime(v)}`} text={v.parent === userId ? 'otroci pridejo k vam' : `otroci so ${pri(memberName(v.parent))}`} />
        ))}
        {handover && (
          <Pill
            label="Naslednja predaja"
            text={`${formatDay(handover.day)} · ${handover.to === userId ? 'otroci pridejo k vam' : `otroci gredo ${k(memberName(handover.to))}`}`}
          />
        )}
        {events.map((e) => (
          <Pill key={e.id} label={`${toIso(new Date(e.starts_at)) === today ? 'Danes' : 'Jutri'} ob ${formatTime(e.starts_at)}`} text={eventTitle(e)} />
        ))}
        {handover && children.length > 0 && (
          <Button variant="link" title="Kaj spakirati za predajo ›" onPress={() => router.push({ pathname: '/otrok/[id]', params: { id: children[0].id } })} />
        )}
      </Card>

      {firstSteps.length > 0 && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>Prvi koraki</H2>
            <Badge label={`še ${firstSteps.length}`} tone="neutral" />
          </Row>
          <P small muted>Ko je vse nastavljeno, vas Nestalong sam opomni na predaje, stroške in prošnje.</P>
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
          {unread > 0 && <LinkLine title={unread === 1 ? 'Novo sporočilo' : `Nova sporočila: ${unread}`} onPress={() => router.push('/sporocila')} />}
          {myRole === 'parent' &&
            swapsForMe.map((s) => (
              <LinkLine key={s.id} title={`Prošnja za zamenjavo: ${s.days.map(formatDay).join(', ')}`} onPress={() => router.push('/koledar')} />
            ))}
          {myRole === 'parent' &&
            expensesForMe.map((x) => (
              <LinkLine key={x.id} title={`Strošek za potrditev: ${x.description}, vaš del ${formatEur(otherShareCents(x))}`} onPress={() => router.push('/stroski')} />
            ))}
          {proposalForMe && <LinkLine title="Predlog dogovora o razdelitvi stroškov" onPress={() => router.push('/stroski')} />}
          {receiptsForMe.map((x) => (
            <LinkLine key={x.id} title={`Potrdite prejem vračila: ${formatEur(x.amount_cents)}`} onPress={() => router.push('/stroski')} />
          ))}
          {attendanceForMe.map((e) => (
            <LinkLine key={e.id} title={`${e.title}, ${dayWord(toIso(new Date(e.starts_at)))}: ali pridete?`} onPress={() => router.push('/sola')} />
          ))}
          {todo === 0 && <P small muted>Vse je urejeno. Ko vam drugi starš kaj pošlje, se pokaže tukaj.</P>}
        </Card>
      )}

      {myRole === 'parent' && (
        <Card>
          <H2>Vaše stanje</H2>
          <LinkLine
            title={
              balance > 0
                ? `Stroški: ${otherParent ? memberName(otherParent.user_id) : 'drugi starš'} vam vrne ${formatEur(balance)}`
                : balance < 0
                  ? `Stroški: drugemu staršu vrnete ${formatEur(-balance)}`
                  : 'Stroški so poravnani'
            }
            onPress={() => router.push('/stroski')}
          />
          <LinkLine
            title={myDrives.length ? `Peljete v 7 dneh: ${myDrives.slice(0, 3).join(', ')}${myDrives.length > 3 ? ` in še ${myDrives.length - 3}` : ''}` : 'V naslednjih 7 dneh ne peljete na dejavnosti'}
            onPress={() => router.push('/sola')}
          />
          {(swapsMine.length > 0 || expensesMine.length > 0) && (
            <LinkLine
              title={`Na odgovor drugega starša čaka: ${[swapsMine.length && `prošenj ${swapsMine.length}`, expensesMine.length && `stroškov ${expensesMine.length}`].filter(Boolean).join(', ')}`}
              onPress={() => router.push(expensesMine.length ? '/stroski' : '/koledar')}
            />
          )}
          {updatedAt && <P small muted>Posodobljeno ob {updatedAt.toLocaleTimeString('sl-SI', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')}. Spremembe se pokažejo same.</P>}
        </Card>
      )}

      {schoolItems.length > 0 && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>Ta teden v šoli</H2>
            <Button variant="link" title="Vse ›" onPress={() => router.push('/sola')} />
          </Row>
          {schoolItems.slice(0, 4).map((x, i) => (
            <LinkLine key={i} title={x} onPress={() => router.push('/sola')} />
          ))}
        </Card>
      )}


      {notes.length > 0 && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>Obvestila</H2>
            {unreadNotes > 0 && <Badge label={`novih ${unreadNotes}`} tone="warn" />}
          </Row>
          {notes.map((n) => (
            <Pressable
              key={n.id}
              accessibilityRole="button"
              onPress={() => router.push(n.link as Href)}
              style={({ pressed }) => [styles.noteRow, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.dot, { backgroundColor: n.read_at ? 'transparent' : colors.accent }]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: n.read_at ? '500' : '600', color: colors.ink }}>{n.title}</Text>
                {n.body ? <P small muted>{n.body}</P> : null}
                <Text style={{ fontSize: 11, color: colors.faint }}>{formatDateTime(n.created_at)}</Text>
              </View>
            </Pressable>
          ))}
        </Card>
      )}

      {stats && stats.messages + stats.swaps_accepted + stats.expenses_decided > 0 && (
        <Card style={{ backgroundColor: colors.bgAlt, borderColor: colors.bgAlt, shadowOpacity: 0 }}>
          <H2>Vaš skupni zapis</H2>
          <Row style={{ gap: 18 }}>
            <Stat n={stats.messages} label="sporočil" />
            <Stat n={stats.swaps_accepted} label="zamenjav" />
            <Stat n={stats.expenses_decided} label="stroškov" />
          </Row>
          <P small muted>
            Od {formatDay(toIso(new Date(stats.since)))}
            {stats.expenses_cents ? `, potrjenih ${formatEur(stats.expenses_cents)}` : ''}. Zapis ostane vaš: berete in izvozite ga lahko tudi brez naročnine.
          </P>
          <Badge label={stats.chain_ok ? 'Zapis sporočil je nepoškodovan' : 'Zapis sporočil je treba preveriti'} tone={stats.chain_ok ? 'ok' : 'err'} />
        </Card>
      )}
    </Screen>
  );
}

function Pill({ label, text }: { label: string; text: string }) {
  return (
    <View style={styles.pill}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: 15, color: colors.ink }}>{text}</Text>
    </View>
  );
}

type QuickAction = { label: string; Icon: (p: { color: string; size?: number }) => ReactElement; href: Href };

/** Hitre povezave: en dotik do najpogostejših vnosov. */
function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <View accessibilityLabel="Hitre povezave" style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
      {actions.map((a) => (
        <Pressable
          key={a.label}
          accessibilityRole="button"
          accessibilityLabel={a.label}
          onPress={() => router.push(a.href)}
          style={({ pressed }) => [{ width: '25%', padding: 4 }, pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] }]}
        >
          <View style={{ alignItems: 'center', justifyContent: 'flex-start', gap: 6, paddingVertical: 12, height: 104, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
              <a.Icon color={colors.accent} size={20} />
            </View>
            <Text numberOfLines={2} style={{ fontSize: 12, fontWeight: '600', color: colors.ink, textAlign: 'center', paddingHorizontal: 2 }}>{a.label}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function Tile({ title, sub, onPress }: { title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 }]}>
      <Text style={{ fontSize: 22, color: colors.accent }}>+</Text>
      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{title}</Text>
      <Text style={{ fontSize: 12, color: colors.muted }}>{sub}</Text>
    </Pressable>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View>
      <Text style={{ fontSize: 26, fontWeight: '500', color: colors.ink, ...(Platform.OS === 'web' ? { fontFamily: 'Newsreader, Georgia, serif' } : {}) }}>{n}</Text>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heroLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase', color: colors.muted },
  heroTitle: {
    fontSize: 27,
    lineHeight: 33,
    fontWeight: '500',
    letterSpacing: -0.3,
    color: colors.ink,
    ...(Platform.OS === 'web' ? { fontFamily: 'Newsreader, Georgia, serif' } : {}),
  },
  pill: { backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 16,
    gap: 4,
    ...shadow.card,
  },
  noteRow: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.bgAlt },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
});

function LinkLine({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.bgAlt }, pressed && { opacity: 0.7 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontSize: 15, color: colors.ink, flex: 1 }}>{title}</Text>
        <Text style={{ fontSize: 15, color: colors.accentDark }}>›</Text>
      </View>
    </Pressable>
  );
}
