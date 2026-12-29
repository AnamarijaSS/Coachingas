import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isConfigured = url.length > 0 && anonKey.length > 0;

export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'missing-key', {
  auth: {
    // Na spletu Supabase uporabi localStorage, na telefonu AsyncStorage.
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Na telefonu osvežuj žeton samo, ko je aplikacija v ospredju.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Prevede napako baze v sporočilo za uporabnika. */
export function errorText(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (msg.includes('row-level security')) {
    return 'Tega žal ne morete shraniti. Preverite, ali je vaša naročnina aktivna, v Več › Naročnina.';
  }
  if (msg.includes('Povabilo ne obstaja')) return 'Te kode ne najdemo. Preverite, ali ste jo prepisali v celoti, ali prosite za novo povabilo.';
  if (msg.includes('Povabilo je že uporabljeno')) return 'To povabilo je že uporabljeno. Prosite drugega starša, da vam pošlje novo.';
  if (msg.includes('Povabilo je poteklo')) return 'To povabilo je poteklo. Prosite drugega starša za novo, pripravi ga v minuti.';
  if (msg.includes('Družina že ima dva starša')) return 'V tej družini sta že oba starša. Če gre za pomoto, se obrnite na drugega starša.';
  if (msg.includes('Invalid login credentials')) return 'E-naslov ali geslo se ne ujemata. Poskusite znova ali si nastavite novo geslo.';
  if (msg.includes('User already registered')) return 'S tem e-naslovom že imate račun. Prijavite se ali si nastavite novo geslo.';
  if (msg.includes('Password should be')) return 'Geslo naj ima vsaj 8 znakov.';
  if (msg.includes('Email not confirmed')) return 'Najprej potrdite e-naslov. Povezavo smo vam poslali po e-pošti.';
  if (/rate limit|too many/i.test(msg)) return 'Poskusili ste večkrat zapored. Počakajte nekaj minut in poskusite znova.';
  if (/Failed to fetch|NetworkError|Network request failed/i.test(msg)) return 'Ni povezave. Preverite internet in poskusite znova.';
  return msg;
}
