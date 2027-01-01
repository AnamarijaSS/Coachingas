import { router } from 'expo-router';
import { Button, Notice, P } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { PAYMENTS_IN_APP } from '@/lib/payments';

/** Koliko dni preizkusa je še ostalo in kaj se zgodi potem; po izteku opozorilo, da je dostop samo za branje. */
export default function AccessBanner({ showTrial = false }: { showTrial?: boolean }) {
  const { myRole, hasAccess, plans, subscription } = useApp();
  const from = plans.length ? Math.min(...plans.map((p) => p.cena_1)) : null;
  if (myRole !== 'parent') return null;

  if (hasAccess && subscription?.status === 'trialing' && subscription.current_period_end) {
    const days = Math.max(1, Math.ceil((new Date(subscription.current_period_end).getTime() - Date.now()) / 86_400_000));
    const soon = days <= 5;
    // Na pregledu vedno, drugje šele zadnjih pet dni.
    if (!soon && !showTrial) return null;
    return (
      <Notice tone={soon ? 'warn' : 'ok'}>
        <P small>
          {days === 1 ? 'Brezplačni preizkus se konča jutri.' : `Brezplačni preizkus traja še ${days} ${days === 2 ? 'dneva' : days <= 4 ? 'dnevi' : 'dni'}.`}{' '}
          {soon && !PAYMENTS_IN_APP
            ? 'Potem lahko zapise še naprej berete in izvozite.'
            : soon
            ? `Če želite še naprej pisati, izberite paket${from ? ` (od ${from} € na leto)` : ''}. Če ne, vse zapise še naprej vidite in izvozite.`
            : 'Ničesar vam ne bomo zaračunali brez vaše odločitve.'}
        </P>
        {soon && PAYMENTS_IN_APP && <Button title="Izberi paket" variant="secondary" onPress={() => router.push('/narocnina')} />}
      </Notice>
    );
  }

  if (hasAccess) return null;
  if (!PAYMENTS_IN_APP) {
    return (
      <Notice>
        <P small>Preizkus se je končal, zato lahko zapise zdaj samo berete. Vse ostane shranjeno in vidno, izvoz deluje naprej.</P>
      </Notice>
    );
  }
  return (
    <Notice>
      <P small>
        Preizkus se je končal, zato lahko zapise zdaj samo berete. Vse ostane shranjeno in vidno. Če želite spet pisati, izberite paket
        {from ? ` (od ${from} € na leto)` : ''} ali vpišite darilno kodo.
      </P>
      <Button title="Izberi paket" onPress={() => router.push('/narocnina')} />
    </Notice>
  );
}
