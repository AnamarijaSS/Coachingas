import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Role } from '@/lib/types';

// Koda iz povezave povabila ostane shranjena, dokler se oseba ne prijavi in ne pridruži družini.
const KEY = 'nestalong.povabilo';
export const APP_URL = 'https://nestalong.app';

export const cleanCode = (v: string) => v.replace(/[^0-9a-z]/gi, '').toUpperCase().slice(0, 32);

export async function rememberInvite(code: string) {
  const c = cleanCode(code);
  if (c.length >= 6) await AsyncStorage.setItem(KEY, c);
}
export async function pendingInvite(): Promise<string | null> {
  return AsyncStorage.getItem(KEY);
}
export async function forgetInvite() {
  await AsyncStorage.removeItem(KEY);
}

export const inviteLink = (code: string) => `${APP_URL}/povabilo?koda=${encodeURIComponent(code)}`;

/** Besedilo povabila, ki ga starš pošlje po SMS, WhatsAppu ali e-pošti. */
export function inviteMessage(from: string, role: Role, code: string) {
  const who = from.trim() || 'Drugi starš';
  const why =
    role === 'parent'
      ? 'da bova urnik, dogovore in stroške za otroke imela na enem mestu'
      : role === 'caregiver'
        ? 'da boste videli urnik otrok in pomembne podatke o njih, na primer alergije in kontakte'
        : 'da boste lahko prebrali zapise družine; videli boste vse, spreminjali pa ne';
  const vabi = role === 'parent' ? `${who} te vabi v Nestalong, ${why}.` : `${who} vas vabi v Nestalong, ${why}.`;
  const open = role === 'parent' ? 'Odpri povezavo in ustvari račun' : 'Odprite povezavo in ustvarite račun';
  const ask = role === 'parent' ? 'Če te aplikacija vpraša za kodo, vpiši' : 'Če vas aplikacija vpraša za kodo, vpišite';
  return `${vabi}\n\n${open}:\n${inviteLink(code)}\n\n${ask}: ${code}\nPovabilo velja 14 dni.`;
}
