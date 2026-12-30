import { daysBetween } from './dates';
import { weekdayIndex } from './dates';
import type { Override, Schedule, Visit } from './types';

export type PatternId = 'week' | '2-2-3' | '2-2-5-5' | 'weekends' | 'visits' | 'visits-weekends';

export const PATTERNS: { id: PatternId; name: string; description: string }[] = [
  { id: 'week', name: 'Teden / teden', description: 'Otroka sta izmenično en teden pri vsakem staršu.' },
  { id: '2-2-3', name: '2-2-3', description: 'Dva dni pri enem, dva pri drugem, nato trije; naslednji teden obratno.' },
  { id: '2-2-5-5', name: '2-2-5-5', description: 'Vsak starš ima stalna dva dneva v tednu in izmenične vikende.' },
  { id: 'weekends', name: 'Vsak drugi vikend', description: 'Otroci živijo pri prvem staršu, vsak drugi vikend so pri drugem.' },
  { id: 'visits', name: 'Pri enem staršu, z obiski', description: 'Otroci živijo pri prvem staršu. Drugi jih ima na rednih obiskih nekaj ur na teden.' },
  { id: 'visits-weekends', name: 'Obiski in vsak drugi vikend', description: 'Kot zgoraj, drugi starš pa ima otroke še vsak drugi vikend s prenočitvijo.' },
];

/** Cikel po dnevih (od ponedeljka); a je starš, ki začne. */
export function buildCycle(pattern: PatternId, a: string, b: string): string[] {
  const rep = (who: string, n: number) => Array<string>(n).fill(who);
  switch (pattern) {
    case 'week':
      return [...rep(a, 7), ...rep(b, 7)];
    case '2-2-3':
      return [...rep(a, 2), ...rep(b, 2), ...rep(a, 3), ...rep(b, 2), ...rep(a, 2), ...rep(b, 3)];
    case '2-2-5-5':
      return [...rep(a, 2), ...rep(b, 2), ...rep(a, 5), ...rep(b, 5)];
    case 'weekends':
    case 'visits-weekends':
      return [...rep(a, 5), ...rep(b, 2), ...rep(a, 7)];
    case 'visits':
      return rep(a, 7);
  }
}

export type Schedules = Schedule | Schedule[] | null | undefined;

/**
 * Urnik, ki velja na dani dan: zadnji ustvarjeni, ki se je začel najkasneje ta dan.
 * Prejšnji dnevi tako ostanejo po prejšnjem urniku, dnevi pred prvim urnikom pa brez urnika.
 */
export function scheduleFor(day: string, schedules: Schedules): Schedule | null {
  const list = !schedules ? [] : Array.isArray(schedules) ? schedules : [schedules];
  let best: Schedule | null = null;
  for (const s of list) {
    if (s.start_date > day) continue;
    if (!best || s.created_at > best.created_at) best = s;
  }
  return best;
}

/** Pri katerem staršu so otroci na dani dan (ali null, če urnika ni). */
export function parentOn(day: string, schedules: Schedules, overrides: Map<string, Override>): string | null {
  const o = overrides.get(day);
  if (o) return o.parent_id;
  const schedule = scheduleFor(day, schedules);
  if (!schedule || schedule.cycle.length === 0) return null;
  const offset = daysBetween(schedule.start_date, day);
  const len = schedule.cycle.length;
  return schedule.cycle[((offset % len) + len) % len];
}

export const hasVisits = (pattern: string) => pattern === 'visits' || pattern === 'visits-weekends';

/** Obiski na dani dan. Kadar je dan spremenjen z zamenjavo, obiska ni, ker dan določa zamenjava. */
export function visitsOn(day: string, schedules: Schedules, overrides: Map<string, Override>): Visit[] {
  const schedule = scheduleFor(day, schedules);
  if (!schedule?.visits?.length || overrides.has(day)) return [];
  const wd = weekdayIndex(day) + 1;
  const home = parentOn(day, schedule, overrides);
  const weekNo = (((Math.floor(daysBetween(schedule.start_date, day) / 7)) % 2) + 2) % 2;
  return schedule.visits
    .filter((v) => v.weekday === wd && v.parent !== home && (v.every !== 2 || (v.week ?? 0) === weekNo))
    .sort((x, y) => x.start.localeCompare(y.start));
}

/** Kako pogosto je obisk: »vsak teden« ali »vsak drugi teden«. */
export const visitFrequency = (v: Visit) => (v.every === 2 ? 'vsak drugi teden' : 'vsak teden');

/** 16:00 → 16.00 */
export const visitTime = (v: Visit) => `${v.start.replace(':', '.')}–${v.end.replace(':', '.')}`;
