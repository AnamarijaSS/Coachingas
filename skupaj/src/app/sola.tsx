import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { Badge, Button, Card, ErrorText, Eyebrow, Field, H1, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { parentOn } from '@/lib/custody';
import { addDays, formatDay, formatTime, toIso, todayIso } from '@/lib/dates';
import { pri } from '@/lib/sklon';
import { activitiesOn, driverFor, hhmm, inPrep, isCancelled, prepParents, prepStart, useSchool } from '@/lib/sola';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { EventRow, RecurringActivity } from '@/lib/types';

export default function Sola() {
  const { family, userId, otherParent, children, canWrite, memberName } = useApp();
  const school = useSchool(family?.id);
  const { load } = school;
  const [error, setError] = useState('');
  const [results, setResults] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = todayIso();
  const childName = (id: string | null) => children.find((c) => c.id === id)?.name ?? 'Otroci';
  const who = (id: string | null) => (id ? (id === userId ? 'vi' : memberName(id)) : 'oba');
  const atWhom = (id: string) => (id === userId ? 'pri vas' : pri(memberName(id)));

  const upcomingTests = school.tests.filter((e) => toIso(new Date(e.starts_at)) >= today);
  const pastTests = school.tests.filter((e) => toIso(new Date(e.starts_at)) < today).reverse();
  const performances = school.performances.filter((e) => toIso(new Date(e.starts_at)) >= today);
  const other = school.other.filter((e) => toIso(new Date(e.starts_at)) >= today);

  const week: { day: string; a: RecurringActivity }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    for (const a of activitiesOn(d, school.activities, true)) week.push({ day: d, a });
  }

  async function setDriver(a: RecurringActivity, day: string, driver: string | null) {
    if (!family) return;
    setError('');
    const { error: e } = await supabase
      .from('activity_drivers')
      .upsert({ activity_id: a.id, family_id: family.id, day, driver_id: driver, set_by: userId }, { onConflict: 'activity_id,day' });
    if (e) setError(errorText(e));
    load();
  }

  async function attend(e: EventRow, status: 'pridem' | 'ne_morem') {
    if (!family) return;
    setError('');
    const { error: err } = await supabase
      .from('event_attendance')
      .upsert({ event_id: e.id, family_id: family.id, user_id: userId, status, updated_at: new Date().toISOString() }, { onConflict: 'event_id,user_id' });
    if (err) setError(errorText(err));
    load();
  }

  async function saveResult(e: EventRow) {
    const text = (results[e.id] ?? '').trim();
    if (!text) return;
    const { error: err } = await supabase.from('events').update({ result: text }).eq('id', e.id);
    if (err) return setError(errorText(err));
    setResults((r) => ({ ...r, [e.id]: '' }));
    load();
  }

  async function toggleCancel(a: RecurringActivity, day: string) {
    const cur = a.cancelled_days ?? [];
    const next = cur.includes(day) ? cur.filter((x) => x !== day) : [...cur.filter((x) => x >= today), day];
    const { error: err } = await supabase.from('recurring_activities').update({ cancelled_days: next }).eq('id', a.id);
    if (err) setError(errorText(err));
    load();
  }

  async function removeActivity(a: RecurringActivity) {
    const { error: err } = await supabase.from('recurring_activities').update({ end_date: addDays(today, -1) }).eq('id', a.id);
    if (err) setError(errorText(err));
    load();
  }

  const activeActivities = school.activities.filter((a) => !a.end_date || a.end_date >= today);

  return (
    <Screen>
      <Eyebrow>Šola in dejavnosti</Eyebrow>
      <H1>Kaj prihaja</H1>
      <P muted small>Ocenjevanja, nastopi, tedenske dejavnosti in vse drugo za šolo na enem mestu. Oba vidita, kdo pomaga pri učenju in kdo pelje.</P>
      <AccessBanner />
      <ErrorText>{error}</ErrorText>

      {canWrite && (
        <Row>
          <Button flex title="Ocenjevanje" onPress={() => router.push({ pathname: '/dogodek', params: { kind: 'test' } })} />
          <Button flex variant="secondary" title="Nastop" onPress={() => router.push({ pathname: '/dogodek', params: { kind: 'performance' } })} />
          <Button flex variant="secondary" title="Dejavnost" onPress={() => router.push('/dejavnost')} />
        </Row>
      )}
      {canWrite && (
        <Button variant="link" title="Drugo za šolo: sestanek, ekskurzija, plačilo …" onPress={() => router.push({ pathname: '/dogodek', params: { kind: 'school' } })} />
      )}

      <H2>Ocenjevanja</H2>
      {upcomingTests.length === 0 && (
        <P muted small>Ni vpisanih ocenjevanj. Ko otrok pove zanj, ga vpišite. Priprava se pokaže staršu, pri katerem je otrok v dneh pred ocenjevanjem.</P>
      )}
      {upcomingTests.map((e) => {
        const day = toIso(new Date(e.starts_at));
        const start = prepStart(e);
        const parents = prepParents(e, school.schedules, school.overrides);
        const prepToday = inPrep(e, today) && parentOn(today, school.schedules, school.overrides) === userId;
        return (
          <Card key={e.id}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Text style={{ fontSize: 13, color: colors.accentDark, fontWeight: '600' }}>
                  {day === today ? 'Danes' : day === addDays(today, 1) ? 'Jutri' : formatDay(day)} · {formatTime(e.starts_at)}
                </Text>
                <H2>{e.subject ? `Ocenjevanje: ${e.subject}` : e.title}</H2>
                <P small muted>
                  {[childName(e.child_id), e.subject && e.title !== `Ocenjevanje: ${e.subject}` ? e.title : ''].filter(Boolean).join(' · ')}
                </P>
              </View>
              {prepToday && <Badge label="Danes vaja pri vas" tone="warn" />}
            </Row>
            {start ? (
              <P small>
                Priprava od {formatDay(start)}
                {parents.length ? ` · otroci so takrat ${parents.map(atWhom).join(' in ')}` : ''}.
              </P>
            ) : (
              <P small muted>Brez priprave vnaprej.</P>
            )}
          </Card>
        );
      })}

      {pastTests.length > 0 && <H2>Kako je šlo</H2>}
      {pastTests.map((e) => (
        <Card key={e.id}>
          <P>
            {formatDay(toIso(new Date(e.starts_at)))} · {e.subject ? `Ocenjevanje: ${e.subject}` : e.title} · {childName(e.child_id)}
          </P>
          {e.result ? (
            <P small>Rezultat: {e.result}</P>
          ) : canWrite ? (
            <>
              <Field
                label="Ocena ali opomba (neobvezno)"
                value={results[e.id] ?? ''}
                onChangeText={(v) => setResults((r) => ({ ...r, [e.id]: v }))}
                placeholder="npr. 4, ulomki gredo že bolje"
              />
              <Button variant="secondary" title="Shrani" onPress={() => saveResult(e)} />
            </>
          ) : (
            <P small muted>Rezultat še ni vpisan.</P>
          )}
        </Card>
      ))}

      {other.length > 0 && <H2>Drugo za šolo</H2>}
      {other.map((e) => (
        <Card key={e.id}>
          <Text style={{ fontSize: 13, color: colors.accentDark, fontWeight: '600' }}>
            {formatDay(toIso(new Date(e.starts_at)))} · {formatTime(e.starts_at)}
          </Text>
          <H2>{e.title}</H2>
          <P small muted>{[childName(e.child_id), e.location, e.responsible_id ? `poskrbi ${who(e.responsible_id)}` : 'poskrbita oba'].filter(Boolean).join(' · ')}</P>
          {e.notes ? <P small>{e.notes}</P> : null}
        </Card>
      ))}

      <H2>Dejavnosti v naslednjih 7 dneh</H2>
      {week.length === 0 && <P muted small>Ni dejavnosti. Vpišite jih enkrat in pokazale se bodo vsak teden.</P>}
      {week.map(({ day, a }) => {
        const { driver, agreed } = driverFor(a, day, school.drivers, school.schedules, school.overrides);
        const mine = driver === userId;
        const cancelled = isCancelled(a, day);
        return (
          <Card key={`${a.id}-${day}`} style={cancelled ? { opacity: 0.75 } : undefined}>
            <Text style={{ fontSize: 13, color: colors.accentDark, fontWeight: '600' }}>
              {day === today ? 'Danes' : day === addDays(today, 1) ? 'Jutri' : formatDay(day)} · {hhmm(a.start_time)}
              {a.end_time ? `–${hhmm(a.end_time)}` : ''}
            </Text>
            <H2>{cancelled ? `${a.title} · odpovedano` : a.title}</H2>
            <P small muted>{[childName(a.child_id), a.location].filter(Boolean).join(' · ')}</P>
            {cancelled ? (
              <P small>Ta termin odpade. Nihče ne pelje.</P>
            ) : (
              <P small>
                Pelje: <Text style={{ fontWeight: '600' }}>{who(driver)}</Text>
                {agreed ? ' (dogovorjeno)' : ''}
              </P>
            )}
            {canWrite && cancelled && <Button variant="link" title="Termin vseeno velja" onPress={() => toggleCancel(a, day)} />}
            {canWrite && !cancelled && (
              <Row>
                {!mine && <Button flex variant="secondary" title="Peljem jaz" onPress={() => setDriver(a, day, userId)} />}
                {mine && otherParent && (
                  <Button flex variant="secondary" title={`Prosim, pelje ${memberName(otherParent.user_id)}`} onPress={() => setDriver(a, day, otherParent.user_id)} />
                )}
              </Row>
            )}
            {canWrite && !cancelled && <Button variant="link" title="Odpovej ta termin" onPress={() => toggleCancel(a, day)} />}
          </Card>
        );
      })}

      <H2>Nastopi in tekme</H2>
      {performances.length === 0 && <P muted small>Ni vpisanih nastopov. Ko jih vpišete, vsak od vaju označi, ali pride. Otrok tako vnaprej ve, koga bo videl v dvorani.</P>}
      {performances.map((e) => {
        const mine = school.attendance.find((x) => x.event_id === e.id && x.user_id === userId);
        const other = otherParent ? school.attendance.find((x) => x.event_id === e.id && x.user_id === otherParent.user_id) : undefined;
        return (
          <Card key={e.id}>
            <Text style={{ fontSize: 13, color: colors.accentDark, fontWeight: '600' }}>
              {formatDay(toIso(new Date(e.starts_at)))} · {formatTime(e.starts_at)}
            </Text>
            <H2>{e.title}</H2>
            <P small muted>{[childName(e.child_id), e.location].filter(Boolean).join(' · ')}</P>
            <P small>
              Vi: {mine ? (mine.status === 'pridem' ? 'pridete' : 'ne morete') : 'še niste odgovorili'}
              {otherParent
                ? ` · ${memberName(otherParent.user_id)}: ${other ? (other.status === 'pridem' ? 'pride' : 'ne more') : 'brez odgovora'}`
                : ''}
            </P>
            {canWrite && (
              <Row>
                <Button flex variant={mine?.status === 'pridem' ? 'primary' : 'secondary'} title="Pridem" onPress={() => attend(e, 'pridem')} />
                <Button flex variant={mine?.status === 'ne_morem' ? 'primary' : 'secondary'} title="Ne morem" onPress={() => attend(e, 'ne_morem')} />
              </Row>
            )}
          </Card>
        );
      })}

      {activeActivities.length > 0 && <H2>Vse tedenske dejavnosti</H2>}
      {activeActivities.map((a) => (
        <Row key={a.id} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <View style={{ flexShrink: 1 }}>
            <P>{a.title} · {childName(a.child_id)}</P>
            <P small muted>
              {a.weekdays.map((d) => ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'][d - 1]).join(', ')} ob {hhmm(a.start_time)}
            </P>
          </View>
          {canWrite && (
            <View style={{ alignItems: 'flex-end' }}>
              <Button variant="link" title="Uredi" onPress={() => router.push({ pathname: '/dejavnost', params: { id: a.id } })} />
              <Button variant="link" title="Ne hodi več" onPress={() => removeActivity(a)} />
            </View>
          )}
        </Row>
      ))}
    </Screen>
  );
}
