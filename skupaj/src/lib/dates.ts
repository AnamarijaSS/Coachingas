// Datumi kot lokalni nizi YYYY-MM-DD, brez časovnih pasov.

export const WEEKDAYS_SHORT = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];
export const MONTHS = [
  'januar', 'februar', 'marec', 'april', 'maj', 'junij',
  'julij', 'avgust', 'september', 'oktober', 'november', 'december',
];

export function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(): string {
  return toIso(new Date());
}

export function addDays(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Število dni od a do b (b - a). */
export function daysBetween(a: string, b: string): number {
  const ms = Date.UTC(...ymd(b)) - Date.UTC(...ymd(a));
  return Math.round(ms / 86400000);
}

function ymd(s: string): [number, number, number] {
  const [y, m, d] = s.split('-').map(Number);
  return [y, m - 1, d];
}

/** Ponedeljek-prvi indeks dneva v tednu (0 = ponedeljek). */
export function weekdayIndex(iso: string): number {
  return (fromIso(iso).getDay() + 6) % 7;
}

export function nextMonday(from = todayIso()): string {
  const w = weekdayIndex(from);
  return addDays(from, w === 0 ? 0 : 7 - w);
}

/** Celice mesečnega koledarja, od ponedeljka; null so prazna mesta. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = toIso(new Date(year, month, 1));
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(weekdayIndex(first)).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toIso(new Date(year, month, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function formatDay(iso: string): string {
  const d = fromIso(iso);
  return `${WEEKDAYS_SHORT[weekdayIndex(iso)]} ${d.getDate()}. ${d.getMonth() + 1}.`;
}

export function formatDateTime(ts: string): string {
  const d = new Date(ts);
  const time = `${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}`;
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()} ob ${time}`;
}

export function formatTime(ts: string): string {
  const d = new Date(ts);
  return `${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Iz "15. 3. 2027" ali "2027-03-15" naredi ISO datum ali null. */
export function parseUserDate(input: string): string | null {
  const s = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1])) return null;
  return toIso(d);
}

export function formatUserDate(iso: string | null): string {
  if (!iso) return '';
  const d = fromIso(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

export function ageYears(birth: string | null): number | null {
  if (!birth) return null;
  const b = fromIso(birth);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age;
}
