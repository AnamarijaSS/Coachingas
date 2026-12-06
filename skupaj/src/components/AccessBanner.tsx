import { router } from 'expo-router';
import { Button, Notice, P } from '@/components/ui';
import { useApp } from '@/lib/app-state';

/** Opozorilo, ko starš nima aktivne naročnine in lahko samo bere. */
export default function AccessBanner() {
  const { myRole, hasAccess, priceLabel } = useApp();
  if (myRole !== 'parent' || hasAccess) return null;
  return (
    <Notice>
      <P small>
        Vaš dostop je trenutno samo za branje. Vsi zapisi ostanejo vidni. Za pisanje potrebujete naročnino ({priceLabel}) ali
        darilno kodo.
      </P>
      <Button title="Uredi naročnino" onPress={() => router.push('/narocnina')} />
    </Notice>
  );
}
