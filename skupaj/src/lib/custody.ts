import { daysBetween } from './dates';
import type { Override, Schedule } from './types';

export type PatternId = 'week' | '2-2-3' | '2-2-5-5' | 'weekends';

export const PATTERNS: { id: PatternId; name: string; description: string }[] = [
  { id: 'week', name: 'Teden / teden', description: 'Otroka sta izmenično en teden pri vsakem staršu.' },
  { id: '2-2-3', name: '2-2-3', description: 'Dva dni pri enem, dva pri drugem, nato trije; naslednji teden obratno.' },
  { id: '2-2-5-5', name: '2-2-5-5', description: 'Vsak starš ima stalna dva dneva v tednu in izmenične vikende.' },
  { id: 'weekends', name: 'Vsak drugi vikend', description: 'Otroka živita pri prvem staršu, vsak drugi vikend sta pri drugem.' },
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
      return [...rep(a, 5), ...rep(b, 2), ...rep(a, 7)];
  }
}

/** Pri katerem staršu so otroci na dani dan (ali null, če urnika ni). */
export function parentOn(day: string, schedule: Schedule | null, overrides: Map<string, Override>): string | null {
  const o = overrides.get(day);
  if (o) return o.parent_id;
  if (!schedule || schedule.cycle.length === 0) return null;
  const offset = daysBetween(schedule.start_date, day);
  const len = schedule.cycle.length;
  return schedule.cycle[((offset % len) + len) % len];
}
