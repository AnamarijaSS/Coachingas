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
    return 'Te spremembe ne morete shraniti. Preverite, ali je vaša naročnina aktivna.';
  }
  if (msg.includes('Invalid login credentials')) return 'Napačen e-naslov ali geslo.';
  if (msg.includes('User already registered')) return 'Račun s tem e-naslovom že obstaja.';
  if (msg.includes('Password should be')) return 'Geslo mora imeti vsaj 8 znakov.';
  if (msg.includes('Email not confirmed')) return 'Najprej potrdite e-naslov s povezavo, ki smo vam jo poslali.';
  return msg;
}
