// Šolske obveznosti: ocenjevanja s pripravo, nastopi, tedenske dejavnosti s prevozom.
import { useCallback, useState } from 'react';
import { parentOn, type Schedules } from './custody';
import { addDays, toIso, todayIso, weekdayIndex } from './dates';
import { supabase } from './supabase';
import type { ActivityDriver, Attendance, EventRow, Override, RecurringActivity, Schedule } from './types';

export const WEEKDAYS_LONG = ['ponedeljek', 'torek', 'sreda', 'četrtek', 'petek', 'sobota', 'nedelja'];
export const WEEKDAYS_CHIP = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];

/** »17:00« → »17.00« */
export const hhmm = (t: string) => t.replace(':', '.');

/** Dan, ko se začne priprava na test (ali null, če priprave ni). */
export function prepStart(e: EventRow): string | null {
  if (e.category !== 'test' || !e.prep_days) return null;
  return addDays(toIso(new Date(e.starts_at)), -e.prep_days);
}

/** Ali je otrok na ta dan v pripravi na test. */
export function inPrep(e: EventRow, day: string): boolean {
  const start = prepStart(e);
  if (!start) return false;
  const test = toIso(new Date(e.starts_at));
  return day >= start && day < test;
}

/** Pri kom je otrok v dneh priprave: seznam staršev brez ponovitev. */
export function prepParents(e: EventRow, schedules: Schedules, overrides: Map<string, Override>): string[] {
  const start = prepStart(e);
  if (!start) return [];
  const test = toIso(new Date(e.starts_at));
  const out: string[] = [];
  for (let d = start; d < test; d = addDays(d, 1)) {
    const p = parentOn(d, schedules, overrides);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Tedenske dejavnosti na izbrani dan. */
/** Ali je termin dejavnosti na ta dan odpovedan. */
export const isCancelled = (a: RecurringActivity, day: string) => (a.cancelled_days ?? []).includes(day);

/** Dejavnosti na ta dan. Odpovedani termini so izpuščeni, razen z includeCancelled. */
export function activitiesOn(day: string, activities: RecurringActivity[], includeCancelled = false): RecurringActivity[] {
  const wd = weekdayIndex(day) + 1;
  return activities
    .filter((a) => a.weekdays.includes(wd) && a.start_date <= day && (!a.end_date || a.end_date >= day) && (includeCancelled || !isCancelled(a, day)))
    .sort((x, y) => x.start_time.localeCompare(y.start_time));
}

/** Kdo pelje: dogovor za ta termin, sicer starš, pri katerem je otrok. */
export function driverFor(
  a: RecurringActivity,
  day: string,
  drivers: ActivityDriver[],
  schedules: Schedules,
  overrides: Map<string, Override>,
): { driver: string | null; agreed: boolean } {
  const d = drivers.find((x) => x.activity_id === a.id && x.day === day);
  if (d) return { driver: d.driver_id, agreed: true };
  if (a.default_driver) return { driver: a.default_driver, agreed: true };
  return { driver: parentOn(day, schedules, overrides), agreed: false };
}

export type SchoolData = {
  tests: EventRow[];
  performances: EventRow[];
  other: EventRow[];
  attendance: Attendance[];
  activities: RecurringActivity[];
  drivers: ActivityDriver[];
  schedules: Schedule[];
  overrides: Map<string, Override>;
};

const EMPTY: SchoolData = { tests: [], performances: [], other: [], attendance: [], activities: [], drivers: [], schedules: [], overrides: new Map() };

/** Naloži vse za šolske obveznosti: zadnjih 14 dni in naslednjih 60. */
export function useSchool(familyId: string | undefined) {
  const [data, setData] = useState<SchoolData>(EMPTY);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!familyId) return;
    const from = new Date(addDays(todayIso(), -14) + 'T00:00:00').toISOString();
    const to = new Date(addDays(todayIso(), 60) + 'T00:00:00').toISOString();
    const [ev, at, ac, dr, s, o] = await Promise.all([
      supabase.from('events').select('*').eq('family_id', familyId).in('category', ['test', 'performance', 'school']).gte('starts_at', from).lt('starts_at', to).order('starts_at'),
      supabase.from('event_attendance').select('event_id, family_id, user_id, status').eq('family_id', familyId),
      supabase.from('recurring_activities').select('*').eq('family_id', familyId).order('created_at'),
      supabase.from('activity_drivers').select('activity_id, family_id, day, driver_id').eq('family_id', familyId).gte('day', addDays(todayIso(), -1)),
      supabase.from('custody_schedules').select('*').eq('family_id', familyId).order('created_at', { ascending: false }).limit(100),
      supabase.from('custody_overrides').select('*').eq('family_id', familyId).gte('day', addDays(todayIso(), -21)).lte('day', addDays(todayIso(), 62)),
    ]);
    const events = (ev.data ?? []) as EventRow[];
    setData({
      tests: events.filter((e) => e.category === 'test'),
      performances: events.filter((e) => e.category === 'performance'),
      other: events.filter((e) => e.category === 'school'),
      attendance: (at.data ?? []) as Attendance[],
      activities: (ac.data ?? []) as RecurringActivity[],
      drivers: (dr.data ?? []) as ActivityDriver[],
      schedules: (s.data ?? []) as Schedule[],
      overrides: new Map(((o.data ?? []) as Override[]).map((x) => [x.day, x])),
    });
    setLoading(false);
  }, [familyId]);

  return { ...data, loading, load };
}

/** Naslov dogodka za prikaz. Pri ocenjevanju je v naslovu shranjeno, kaj bo zajeto, zato ga sestavimo iz predmeta. */
export function eventTitle(e: Pick<EventRow, 'title' | 'category' | 'subject'>): string {
  if (e.category === 'test' && e.subject) {
    const base = `Ocenjevanje: ${e.subject}`;
    return e.title && e.title !== base ? `${base} (${e.title})` : base;
  }
  return e.title;
}
