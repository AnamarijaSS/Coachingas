import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import CalendarFeedCard from '@/components/CalendarFeedCard';
import { Badge, Button, Card, ErrorText, Eyebrow, H1, H2, P, Row, Screen } from '@/components/ui';
import { pri } from '@/lib/sklon';
import { useApp } from '@/lib/app-state';
import { parentOn, visitTime, visitsOn } from '@/lib/custody';
import { activitiesOn, driverFor, eventTitle, hhmm, useSchool } from '@/lib/sola';
import { MONTHS, WEEKDAYS_SHORT, formatDay, formatTime, monthGrid, toIso, todayIso } from '@/lib/dates';
import { holidayName } from '@/lib/holidays';
import { markSeen } from '@/lib/seen';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { EventRow, Override, Schedule, SwapRequest } from '@/lib/types';

export default function Koledar() {
  const { family, userId, canWrite, memberName, roleName, children, aiAvailable, members, myRole } = useApp();
  // Starš vidi »pri vas« in »pri drugem staršu«; drugi skrbniki in strokovnjaki vidijo oba starša po imenu.
  const parentIds = members.filter((m) => m.role === 'parent').map((m) => m.user_id);
  const isParent = myRole === 'parent';
  const primary = isParent ? userId : parentIds[0] ?? null;
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [overrides, setOverrides] = useState<Map<string, Override>>(new Map());
  const [swaps, setSwaps] = useState<SwapRequest[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [upcoming, setUpcoming] = useState<EventRow[]>([]);
  const [selected, setSelected] = useState<string>(todayIso());
  const [error, setError] = useState('');
  const school = useSchool(family?.id);
  const loadSchool = school.load;

  const cells = useMemo(() => monthGrid(year, month), [year, month]);

  const load = useCallback(async () => {
    if (!family) return;
    const from = toIso(new Date(year, month, 1));
    const to = toIso(new Date(year, month + 1, 0));
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 15);
    const [s, o, w, e, u] = await Promise.all([
      supabase.from('custody_schedules').select('*').eq('family_id', family.id).order('created_at', { ascending: false }).limit(100),
      supabase.from('custody_overrides').select('*').eq('family_id', family.id).gte('day', from).lte('day', to),
      supabase.from('swap_requests').select('*').eq('family_id', family.id).order('created_at', { ascending: false }).limit(20),
      supabase
        .from('events')
        .select('*')
        .eq('family_id', family.id)
        .gte('starts_at', new Date(year, month, 1).toISOString())
        .lt('starts_at', new Date(year, month + 1, 1).toISOString())
        .order('starts_at'),
      supabase
        .from('events')
        .select('*')
        .eq('family_id', family.id)
        .gte('starts_at', start.toISOString())
        .lt('starts_at', end.toISOString())
        .order('starts_at'),
    ]);
    const err = s.error || o.error || w.error || e.error || u.error;
    if (err) setError(errorText(err));
    setSchedule((s.data?.[0] as Schedule) ?? null);
    setSchedules((s.data ?? []) as Schedule[]);
    setOverrides(new Map(((o.data ?? []) as Override[]).map((x) => [x.day, x])));
    setSwaps((w.data ?? []) as SwapRequest[]);
    setEvents((e.data ?? []) as EventRow[]);
    setUpcoming((u.data ?? []) as EventRow[]);
    markSeen(['swap', 'swap_decided', 'swap_wait']);
  }, [family, year, month]);

  useFocusEffect(
    useCallback(() => {
      load();
      loadSchool();
    }, [load, loadSchool]),
  );

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  async function decide(id: string, accept: boolean) {
    setError('');
    const { error: e } = await supabase.rpc('decide_swap', { p_id: id, p_accept: accept });
    if (e) setError(errorText(e));
    load();
  }

  async function cancel(id: string) {
    const { error: e } = await supabase.from('swap_requests').delete().eq('id', id);
    if (e) setError(errorText(e));
    load();
  }

  const today = todayIso();
  const pending = swaps.filter((s) => s.status === 'pending');
  const recent = swaps.filter((s) => s.status !== 'pending').slice(0, 3);
  const selectedParent = parentOn(selected, schedules, overrides);
  // Shranjen urnik, ki se začne pozneje: dnevi do takrat so brez barve.
  const futureStart = schedules.map((s) => s.start_date).filter((d) => d > today).sort()[0] ?? null;
  const selectedVisits = visitsOn(selected, schedules, overrides);
  const selectedEvents = events.filter((e) => toIso(new Date(e.starts_at)) === selected);
  const initial = (id: string | null) => (id ? (id === userId && isParent ? 'V' : memberName(id).charAt(0).toUpperCase()) : '');
  const onThisMonth = year === now.getFullYear() && month === now.getMonth();

  return (
    <Screen>
      <Eyebrow>Koledar</Eyebrow>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <H1>
          {MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1)} {year}
        </H1>
        <Row style={{ flexWrap: 'nowrap' }}>
          {!onThisMonth && (
            <Button
              variant="link"
              title="Danes"
              onPress={() => {
                setYear(now.getFullYear());
                setMonth(now.getMonth());
                setSelected(today);
              }}
            />
          )}
          <RoundButton label="‹" a11y="Prejšnji mesec" onPress={() => shiftMonth(-1)} />
          <RoundButton label="›" a11y="Naslednji mesec" onPress={() => shiftMonth(1)} />
        </Row>
      </Row>
      <AccessBanner />
      <ErrorText>{error}</ErrorText>

      {futureStart && !parentOn(today, schedules, overrides) && (
        <Card>
          <P small>Urnik bivanja velja od {formatDay(futureStart)}. Dnevi pred tem še niso razporejeni.</P>
          {canWrite && <Button variant="link" title="Naj velja že ta teden" onPress={() => router.push('/urnik')} />}
        </Card>
      )}
      {!schedule && !futureStart && (
        <Card>
          <H2>Kje bodo otroci, ko?</H2>
          <P muted small>Izberite dogovor, ki ga že imata, na primer teden pri vsakem ali vsak drugi vikend. Koledar se zapolni sam, oba pa dobita opomnik pred predajo.</P>
          {canWrite && <Button title="Nastavi urnik" onPress={() => router.push('/urnik')} />}
        </Card>
      )}

      <Row style={{ gap: 14 }}>
        {isParent ? (
          <>
            <Legend color={colors.accentSoft} border={colors.accentSoftBorder} label="V = pri vas" />
            <Legend color={colors.other} border={colors.otherBorder} label="pri drugem staršu" />
          </>
        ) : (
          parentIds.slice(0, 2).map((id, i) => (
            <Legend key={id} color={i === 0 ? colors.accentSoft : colors.other} border={i === 0 ? colors.accentSoftBorder : colors.otherBorder} label={`${initial(id)} = ${pri(memberName(id))}`} />
          ))
        )}
        {cells.some((d) => d && !parentOn(d, schedules, overrides)) && <Legend color={colors.surface} border={colors.border} label="brez urnika" />}
        {schedule?.visits?.length ? <Text style={{ fontSize: 12, color: colors.muted }}>+ = obisk</Text> : null}
      </Row>

      <View accessibilityLabel="Mesečni koledar" style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {WEEKDAYS_SHORT.map((w) => (
          <View key={w} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingBottom: 4 }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: colors.faint }}>{w}</Text>
          </View>
        ))}
        {cells.map((day, i) => {
          if (!day) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, height: 50 }} />;
          const who = parentOn(day, schedules, overrides);
          const mine = who === primary;
          const holiday = holidayName(day);
          const isPendingDay = pending.some((s) => s.days.includes(day) || s.return_days.includes(day));
          const hasEvent = events.some((e) => toIso(new Date(e.starts_at)) === day);
          const dayVisits = visitsOn(day, schedules, overrides);
          return (
            <View key={day} style={{ width: `${100 / 7}%`, padding: 2 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${formatDay(day)}, ${who ? (who === userId ? 'pri meni' : pri(memberName(who))) : 'brez urnika'}${dayVisits.length ? `, obisk ${dayVisits.map(visitTime).join(', ')}` : ''}${holiday ? `, ${holiday}` : ''}`}
                onPress={() => setSelected(day)}
                style={{
                  height: 48,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: who ? (mine ? colors.accentSoft : colors.other) : colors.surface,
                  borderWidth: day === selected || day === today ? 2 : isPendingDay ? 2 : 1,
                  // Obroba se ujema z legendo: iste barve kot kvadratek »pri vas« ali »pri drugem staršu«.
                  borderColor:
                    day === selected ? colors.ink : day === today ? colors.accent : isPendingDay ? colors.accentDark : who ? (mine ? colors.accentSoftBorder : colors.otherBorder) : colors.border,
                  borderStyle: isPendingDay && day !== selected ? 'dashed' : 'solid',
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '500', color: who && !mine ? colors.otherInk : colors.ink }}>{Number(day.slice(8))}</Text>
                <Text style={{ fontSize: 10, fontWeight: '600', color: colors.muted }}>
                  {initial(who)}
                  {dayVisits.length ? ` +${initial(dayVisits[0].parent)}` : ''}
                </Text>
                {(holiday || hasEvent) && (
                  <View
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: holiday ? colors.accent : colors.ink,
                    }}
                  />
                )}
              </Pressable>
            </View>
          );
        })}
      </View>

      <Card style={{ backgroundColor: selectedParent ? (selectedParent === primary ? colors.accentSoft : colors.other) : colors.surface, borderColor: selectedParent ? (selectedParent === primary ? colors.accentSoftBorder : colors.otherBorder) : colors.border }}>
        <H2>{selected === today ? `Danes, ${formatDay(selected)}` : formatDay(selected)}</H2>
        <P small>
          {selectedParent ? (selectedParent === userId ? 'Otroci so pri vas.' : `Otroci so ${pri(memberName(selectedParent))}.`) : 'Za ta dan urnik ni nastavljen.'}
          {holidayName(selected) ? ` Praznik: ${holidayName(selected)}.` : ''}
        </P>
        {selectedVisits.map((v, i) => (
          <P key={i} small>
            Obisk {visitTime(v)} · {v.parent === userId ? 'otroci so pri vas' : `otroci so ${pri(memberName(v.parent))}`}
          </P>
        ))}
        {activitiesOn(selected, school.activities).map((a) => {
          const { driver } = driverFor(a, selected, school.drivers, schedules, overrides);
          return (
            <P key={a.id} small>
              {hhmm(a.start_time)} · {a.title} · pelje {driver ? roleName(driver) : 'še ni dogovorjeno'}
            </P>
          );
        })}
        {selectedEvents.length === 0 && selectedVisits.length === 0 && activitiesOn(selected, school.activities).length === 0 && <P small muted>Ta dan ni dogodkov.</P>}
        {selectedEvents.map((e) => (
          <P key={e.id} small>
            {formatTime(e.starts_at)} · {eventTitle(e)}
            {e.responsible_id ? ` · ${memberName(e.responsible_id)}` : ''}
          </P>
        ))}
      </Card>

      {canWrite && (
        <Row>
          <Button flex title="Prošnja za zamenjavo" onPress={() => router.push({ pathname: '/zamenjava', params: { day: selected } })} />
          <Button flex variant="secondary" title="Dodaj dogodek" onPress={() => router.push({ pathname: '/dogodek', params: { day: selected } })} />
        </Row>
      )}

      {pending.length > 0 && <H2>Odprte prošnje</H2>}
      {pending.map((s) => (
        <Card key={s.id}>
          <Badge label={s.requested_by === userId ? 'Čaka na odgovor drugega starša' : 'Čaka na vaš odgovor'} tone="warn" />
          <P>
            {s.requested_by === userId ? 'Predlagali ste' : `${memberName(s.requested_by)} predlaga`}, da so otroci {s.days.map(formatDay).join(', ')} {s.to_parent === userId ? 'pri vas' : pri(memberName(s.to_parent))}.
            {s.return_days.length ? ` V zameno: ${s.return_days.map(formatDay).join(', ')}.` : ''}
          </P>
          {s.note ? <P muted small>»{s.note}«</P> : null}
          {s.requested_by !== userId && canWrite ? (
            <Row>
              <Button flex title="Sprejmi" onPress={() => decide(s.id, true)} />
              <Button flex variant="secondary" title="Ne strinjam se" onPress={() => decide(s.id, false)} />
            </Row>
          ) : s.requested_by === userId ? (
            <Button variant="link" title="Prekliči prošnjo" onPress={() => cancel(s.id)} />
          ) : null}
        </Card>
      ))}

      {recent.length > 0 && <H2>Zadnje odločitve</H2>}
      {recent.map((s) => (
        <Card key={s.id}>
          <Badge label={s.status === 'accepted' ? 'Sprejeto' : 'Zavrnjeno'} tone={s.status === 'accepted' ? 'ok' : 'err'} />
          <P small>
            {s.days.map(formatDay).join(', ')} · predlog: {s.requested_by === userId ? 'vi' : memberName(s.requested_by)} · odgovor: {s.decided_by === userId ? 'vi' : memberName(s.decided_by)}
          </P>
        </Card>
      ))}

      <H2>Naslednjih 14 dni</H2>
      {aiAvailable && <Button variant="link" title="Prepiši obvestilo vrtca ali šole v koledar" onPress={() => router.push('/obvestilo')} />}
      {upcoming.length === 0 && <P muted small>V naslednjih 14 dneh ni dogodkov. Dodajte zdravnika, dejavnost ali roditeljski sestanek, da ju vidita oba.</P>}
      {upcoming.map((e) => (
        <Card key={e.id}>
          <P>
            {formatDay(toIso(new Date(e.starts_at)))} ob {formatTime(e.starts_at)} · {eventTitle(e)}
          </P>
          <P muted small>
            {[children.find((c) => c.id === e.child_id)?.name, e.location, e.responsible_id ? `pelje ${roleName(e.responsible_id)}` : '']
              .filter(Boolean)
              .join(' · ')}
          </P>
        </Card>
      ))}
      {canWrite && schedule && <Button variant="link" title="Spremeni urnik" onPress={() => router.push('/urnik')} />}
      <CalendarFeedCard />
    </Screen>
  );
}

function RoundButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 20, color: colors.ink, marginTop: -2 }}>{label}</Text>
    </Pressable>
  );
}

function Legend({ color, border, label }: { color: string; border: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: color, borderWidth: 1, borderColor: border }} />
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}
