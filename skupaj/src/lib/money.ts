import type { Expense, ExpenseAgreement, Settlement } from './types';

export function formatEur(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${euros},${String(abs % 100).padStart(2, '0')} €`;
}

/** "12,50" ali "12.50" v cente; null če ni veljavno. */
export function parseEur(input: string): number | null {
  const s = input.trim().replace(/\s|€/g, '').replace(/\./g, ',');
  const parts = s.split(',');
  if (parts.length > 2 || !/^\d+$/.test(parts[0] || '') || (parts[1] !== undefined && !/^\d{1,2}$/.test(parts[1]))) {
    return null;
  }
  const cents = Number(parts[0]) * 100 + Number((parts[1] ?? '0').padEnd(2, '0'));
  return cents > 0 ? cents : null;
}

/**
 * Koliko drugi starš dolguje meni (pozitivno) ali jaz njemu (negativno).
 * Upošteva samo potrjene stroške in vračila, katerih prejem je potrjen.
 * Brez seznama potrjenih (`confirmed`) šteje vsa vračila.
 */
/** Delež, ki ga po dogovoru plača plačnik, za izbrano kategorijo. */
export function agreedPayerPct(a: ExpenseAgreement | null | undefined, payer: string, category: Expense['category']): number | null {
  if (!a) return null;
  const p = a.shares[category] ?? a.shares.default;
  return a.proposed_by === payer ? p : 100 - p;
}

/** Koliko centov stroška krije starš, ki ni plačal. */
export function otherShareCents(e: Pick<Expense, 'amount_cents' | 'payer_share_pct' | 'other_share_cents'>): number {
  if (e.other_share_cents != null) return e.other_share_cents;
  return Math.round((e.amount_cents * (100 - e.payer_share_pct)) / 100);
}

/** Kratek opis razdelitve, na primer »50 : 50« ali »krije 30,00 €«. */
export function splitLabel(e: Pick<Expense, 'amount_cents' | 'payer_share_pct' | 'other_share_cents'>): string {
  if (e.other_share_cents != null) return `po dogovoru, ${formatEur(e.other_share_cents)} od ${formatEur(e.amount_cents)}`;
  return `${e.payer_share_pct} : ${100 - e.payer_share_pct}`;
}

export function balanceFor(me: string, expenses: Expense[], settlements: Settlement[], confirmed?: Set<string>): number {
  let net = 0;
  for (const e of expenses) {
    if (e.status !== 'approved') continue;
    const otherShare = otherShareCents(e);
    net += e.paid_by === me ? otherShare : -otherShare;
  }
  for (const s of settlements) {
    if (confirmed && !confirmed.has(s.id)) continue;
    if (s.from_user === me) net += s.amount_cents;
    else if (s.to_user === me) net -= s.amount_cents;
  }
  return net;
}

export const CATEGORIES: { id: Expense['category']; label: string }[] = [
  { id: 'health', label: 'Zdravje' },
  { id: 'school', label: 'Šola in vrtec' },
  { id: 'clothes', label: 'Oblačila' },
  { id: 'activities', label: 'Dejavnosti' },
  { id: 'food', label: 'Prehrana' },
  { id: 'other', label: 'Drugo' },
];

/** Veljavni dogovor (zadnji potrjeni) in odprt predlog. */
export function currentAgreements(list: ExpenseAgreement[]): { active: ExpenseAgreement | null; pending: ExpenseAgreement | null } {
  const sorted = [...list].sort((a, b) => (b.decided_at ?? b.created_at).localeCompare(a.decided_at ?? a.created_at));
  return { active: sorted.find((a) => a.status === 'accepted') ?? null, pending: list.find((a) => a.status === 'pending') ?? null };
}
