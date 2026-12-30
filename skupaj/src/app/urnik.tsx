import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, ErrorText, Field, H2, P, Row, Screen } from '@/components/ui';
import { cap, pri } from '@/lib/sklon';
import { useApp } from '@/lib/app-state';
import { PATTERNS, buildCycle, hasVisits, scheduleFor, type PatternId } from '@/lib/custody';
import { addDays, daysBetween, formatDay, formatUserDate, parseUserDate, todayIso, weekdayIndex } from '@/lib/dates';
import type { Schedule } from '@/lib/types';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

const DAYS = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];
const DAYS_IN = ['ponedeljek', 'torek', 'sredo', 'četrtek', 'petek', 'soboto', 'nedeljo'];
type VisitDraft = { weekday: number; start: string; end: string; every: 1 | 2; week: 0 | 1 };

/** 16, 16.00, 16:00 → 16:00; null, če ura ni veljavna. */
function parseTime(v: string): string | null {
  const m = v.trim().match(/^(\d{1,2})(?:[.:](\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export default function Urnik() {
  const { family, userId, otherParent, memberName, canWrite } = useApp();
  const [pattern, setPattern] = useState<PatternId>('week');
  // Privzeto ta teden (ponedeljek, ki je že bil), da urnik velja takoj in ne šele naslednji teden.
  const [start, setStart] = useState(formatUserDate(addDays(todayIso(), -weekdayIndex(todayIso()))));
  const [firstIsMe, setFirstIsMe] = useState(true);
  const [visits, setVisits] = useState<VisitDraft[]>([
    { weekday: 2, start: '16.00', end: '19.00', every: 1, week: 0 },
    { weekday: 4, start: '16.00', end: '19.00', every: 1, week: 0 },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ from: string; aligned: boolean } | null>(null);

  // Obstoječ urnik napolni obrazec, da ga uredite in ne vnašate znova.
  useEffect(() => {
    if (!family || !userId) return;
    supabase
      .from('custody_schedules')
      .select('*')
      .eq('family_id', family.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        const list = (data ?? []) as Schedule[];
        const today = todayIso();
        const cur = scheduleFor(today, list) ?? list.filter((x) => x.start_date > today).sort((x, y) => x.start_date.localeCompare(y.start_date))[0];
        if (!cur || cur.cycle.length === 0) return;
        if (PATTERNS.some((p) => p.id === cur.pattern)) setPattern(cur.pattern as PatternId);
        setFirstIsMe(cur.cycle[0] === userId);
        // Začetek: ta ponedeljek, če se cikel tu začne; sicer prvi ponedeljek, ko se začne, da se tedna ne zamakneta.
        const thisMonday = addDays(today, -weekdayIndex(today));
        let from = cur.start_date;
        let aligned = true;
        if (cur.start_date <= thisMonday) {
          const len = cur.cycle.length;
          const off = ((daysBetween(cur.start_date, thisMonday) % len) + len) % len;
          from = off === 0 ? thisMonday : addDays(thisMonday, len - off);
          aligned = off === 0;
        }
        setStart(formatUserDate(from));
        setEditing({ from, aligned });
        if (cur.visits?.length) {
          setVisits(
            cur.visits.map((v) => ({
              weekday: v.weekday,
              start: v.start.replace(':', '.'),
              end: v.end.replace(':', '.'),
              every: v.every === 2 ? 2 : 1,
              week: v.week === 1 ? 1 : 0,
            })),
          );
        }
      });
  }, [family, userId]);
  const withVisits = hasVisits(pattern);
  const otherName = otherParent ? memberName(otherParent.user_id) : 'Drugi starš';

  /** Oznaka tedna za obisk vsak drugi teden: s prvim datumom in, pri vikendih, s tem, čigav je vikend. */
  function weekLabel(w: 0 | 1, weekday: number): string {
    const iso = parseUserDate(start);
    const first = iso ? formatDay(addDays(iso, w * 7 + weekday - 1)) : w === 0 ? 'prvi teden' : 'drugi teden';
    if (pattern === 'visits-weekends') {
      const weekend = firstIsMe ? `ko ima ${otherName} vikend` : 'z vašim vikendom';
      return w === 0 ? `Teden, ${weekend}: prvič ${first}` : `Teden brez vikenda: prvič ${first}`;
    }
    return `Prvič ${first}`;
  }

  function updateVisit(i: number, patch: Partial<VisitDraft>) {
    setVisits((list) => list.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  }

  async function save() {
    setError('');
    if (!family || !userId) return;
    if (!otherParent) return setError('Urnik potrebuje oba starša. Najprej povabite drugega starša v Več › Družina in povabila.');
    const iso = parseUserDate(start);
    if (!iso) return setError('Datum vpišite kot 7. 12. 2026.');
    if (weekdayIndex(iso) !== 0) return setError('Izberite ponedeljek, da se tedni lepo poravnajo.');
    const a = firstIsMe ? userId : otherParent.user_id;
    const b = firstIsMe ? otherParent.user_id : userId;

    let saved: { weekday: number; start: string; end: string; parent: string; every?: 2; week?: 0 | 1 }[] = [];
    if (withVisits) {
      if (visits.length === 0) return setError('Dodajte vsaj en obisk ali izberite drug vzorec.');
      for (const v of visits) {
        const s = parseTime(v.start);
        const e = parseTime(v.end);
        if (!s || !e) return setError(`Preverite uro obiska v ${DAYS_IN[v.weekday - 1]}. Vpišite na primer 16.00.`);
        if (e <= s) return setError(`Obisk v ${DAYS_IN[v.weekday - 1]} naj se konča po začetku.`);
        saved.push({ weekday: v.weekday, start: s, end: e, parent: b, ...(v.every === 2 ? { every: 2 as const, week: v.week } : {}) });
      }
    } else saved = [];

    setBusy(true);
    const { error: e } = await supabase.from('custody_schedules').insert({
      family_id: family.id,
      pattern,
      start_date: iso,
      cycle: buildCycle(pattern, a, b),
      visits: saved,
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    if (router.canGoBack()) router.back();
    else router.replace('/koledar');
  }

  if (!canWrite) {
    return (
      <Screen>
        <P>Urnik nastavi starš z aktivno naročnino. Ko je nastavljen, ga vidijo vsi v družini.</P>
      </Screen>
    );
  }

  return (
    <Screen>
      {editing ? (
        <Card style={{ backgroundColor: colors.accentSoft, borderColor: colors.accentSoftBorder }}>
          <P small>
            Urejate trenutni urnik. Spremenite samo, kar je drugače, in shranite. Spremembe veljajo od {formatDay(editing.from).replace(/\.$/, '')}
            {editing.aligned ? '' : ', ko se začne nov krog urnika, da se tedna ne zamakneta'}. Dnevi prej ostanejo, kot so bili, sprejete zamenjave pa veljajo naprej.
          </P>
        </Card>
      ) : (
        <P muted>
          Izberite dogovor, ki ga že imata. Velja od izbranega ponedeljka naprej. Prejšnji urnik ostane v zgodovini, sprejete zamenjave pa veljajo naprej.
        </P>
      )}
      <H2>Kako sta se dogovorila</H2>
      {PATTERNS.map((p) => (
        <Card key={p.id} style={pattern === p.id ? { borderColor: colors.ink, borderWidth: 2 } : undefined}>
          <Chip label={p.name} selected={pattern === p.id} onPress={() => setPattern(p.id)} />
          <P small muted>{p.description}</P>
        </Card>
      ))}
      <Field label="Začetek (ponedeljek)" value={start} onChangeText={setStart} hint="Ponedeljek, od katerega velja. Lahko je tudi ta, ki je že bil." />

      <H2>{withVisits || pattern === 'weekends' ? 'Pri kom otroci živijo' : 'Pri kom so otroci prvi teden'}</H2>
      <Row>
        <Chip label="Pri meni" selected={firstIsMe} onPress={() => setFirstIsMe(true)} />
        <Chip label={cap(pri(otherName))} selected={!firstIsMe} onPress={() => setFirstIsMe(false)} />
      </Row>

      {withVisits && (
        <>
          <H2>Redni obiski</H2>
          <P small muted>
            {firstIsMe ? `Obiske ima ${otherName}.` : 'Obiske imate vi.'} Vpišite dneve in uro. Posamezen obisk lahko pozneje zamenjate ali odpoveste s prošnjo za zamenjavo.
          </P>
          {visits.map((v, i) => (
            <Card key={i}>
              <Row style={{ flexWrap: 'wrap' }}>
                {DAYS.map((d, j) => (
                  <Chip key={d} label={d} selected={v.weekday === j + 1} onPress={() => updateVisit(i, { weekday: j + 1 })} />
                ))}
              </Row>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Od" value={v.start} onChangeText={(t) => updateVisit(i, { start: t })} placeholder="16.00" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Do" value={v.end} onChangeText={(t) => updateVisit(i, { end: t })} placeholder="19.00" />
                </View>
              </View>
              <Row>
                <Chip label="Vsak teden" selected={v.every === 1} onPress={() => updateVisit(i, { every: 1 })} />
                <Chip label="Vsak drugi teden" selected={v.every === 2} onPress={() => updateVisit(i, { every: 2 })} />
              </Row>
              {v.every === 2 && (
                <>
                  <P small muted>Kateri teden je prvi?</P>
                  <Row>
                    {([0, 1] as const).map((w) => (
                      <Chip key={w} label={weekLabel(w, v.weekday)} selected={v.week === w} onPress={() => updateVisit(i, { week: w })} />
                    ))}
                  </Row>
                </>
              )}
              <Button variant="link" title="Odstrani ta obisk" onPress={() => setVisits((l) => l.filter((_, j) => j !== i))} />
            </Card>
          ))}
          {visits.length < 14 && (
            <Button
              variant="secondary"
              title="Dodaj obisk"
              onPress={() => setVisits((l) => [...l, { weekday: 3, start: l[l.length - 1]?.start ?? '16.00', end: l[l.length - 1]?.end ?? '19.00', every: 1, week: 0 }])}
            />
          )}
        </>
      )}

      <ErrorText>{error}</ErrorText>
      <Button title={editing ? "Shrani spremembe" : "Shrani urnik"} onPress={save} loading={busy} />
    </Screen>
  );
}
