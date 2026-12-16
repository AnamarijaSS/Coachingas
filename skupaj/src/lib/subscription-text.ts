import { subscriptionActive } from './app-state';
import type { Subscription } from './types';

const PLAN_NAME = { osnovni: 'Osnovni', standard: 'Standard', premium: 'Premium' } as const;

const d = (ts: string | null) => (ts ? new Date(ts).toLocaleDateString('sl-SI') : '');

export function subscriptionText(s: Subscription | null): string {
  if (!s) return 'Ni podatka o naročnini.';
  const active = subscriptionActive(s);
  switch (s.status) {
    case 'trialing':
      return active ? `Preizkusno obdobje do ${d(s.current_period_end)}, z vsemi funkcijami paketa Premium` : 'Preizkusno obdobje je poteklo';
    case 'active':
      return s.source === 'partner'
        ? `Paket ${PLAN_NAME[s.plan]} do ${d(s.current_period_end)}. Plačuje ga drugi starš.`
        : `Paket ${PLAN_NAME[s.plan]}, aktiven do ${d(s.current_period_end)}, nato se samodejno podaljša`;
    case 'past_due':
      return 'Plačilo ni uspelo. Posodobite kartico.';
    case 'comp':
      return s.current_period_end
        ? `Brezplačen račun s paketom ${PLAN_NAME[s.plan]} do ${d(s.current_period_end)}`
        : `Brezplačen račun s paketom ${PLAN_NAME[s.plan]}`;
    case 'canceled':
      return active ? `Preklicana, velja do ${d(s.current_period_end)}` : 'Naročnina je preklicana';
    default:
      return 'Naročnina je potekla';
  }
}
