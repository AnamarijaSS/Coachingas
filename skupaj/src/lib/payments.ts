import { Platform } from 'react-native';

/**
 * Plačila s kartico (Stripe) so samo v spletni različici.
 * App Store in Google Play za digitalne naročnine v aplikaciji zahtevata lastno plačilo in
 * ne dovolita napotila na zunanje plačilo, zato aplikacija na telefonu ne kaže cen, gumbov za nakup
 * ne darilnih kod. Kdor ima naročnino, jo ima povsod, ker je vezana na račun.
 */
export const PAYMENTS_IN_APP = Platform.OS === 'web';
