import { router } from 'expo-router';
import { Button, Notice, P } from '@/components/ui';
import { useApp } from '@/lib/app-state';

/** Opozorilo, ko starš nima aktivne naročnine in lahko samo bere. */
export default function AccessBanner() {
  const { myRole, hasAccess, plans } = useApp();
  const from = plans.length ? Math.min(...plans.map((p) => p.cena_1)) : null;
  if (myRole !== 'parent' || hasAccess) return null;
  return (
    <Notice>
      <P small>
        Vaš dostop je trenutno samo za branje. Vsi zapisi ostanejo vidni. Za pisanje potrebujete naročnino{from ? ` (od ${from} € na leto)` : ''} ali
        darilno kodo.
      </P>
      <Button title="Uredi naročnino" onPress={() => router.push('/narocnina')} />
    </Notice>
  );
}
