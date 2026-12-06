import { addDays, toIso } from './dates';

// Velikonočna nedelja (gregorijanski koledar, algoritem Meeus/Jones/Butcher).
function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toIso(new Date(year, month - 1, day));
}

const cache = new Map<number, Map<string, string>>();

/** Slovenski državni prazniki in dela prosti dnevi za leto. */
export function holidays(year: number): Map<string, string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const e = easter(year);
  const list: [string, string][] = [
    [`${year}-01-01`, 'Novo leto'],
    [`${year}-01-02`, 'Novo leto'],
    [`${year}-02-08`, 'Prešernov dan'],
    [e, 'Velika noč'],
    [addDays(e, 1), 'Velikonočni ponedeljek'],
    [`${year}-04-27`, 'Dan upora proti okupatorju'],
    [`${year}-05-01`, 'Praznik dela'],
    [`${year}-05-02`, 'Praznik dela'],
    [addDays(e, 49), 'Binkošti'],
    [`${year}-06-25`, 'Dan državnosti'],
    [`${year}-08-15`, 'Marijino vnebovzetje'],
    [`${year}-10-31`, 'Dan reformacije'],
    [`${year}-11-01`, 'Dan spomina na mrtve'],
    [`${year}-12-25`, 'Božič'],
    [`${year}-12-26`, 'Dan samostojnosti in enotnosti'],
  ];
  const map = new Map(list);
  cache.set(year, map);
  return map;
}

export function holidayName(iso: string): string | undefined {
  return holidays(Number(iso.slice(0, 4))).get(iso);
}
