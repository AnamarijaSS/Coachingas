// Obvestila na telefon (Expo push). Na spletu obvestila ostanejo v aplikaciji (zaslon Danes).
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export const PUSH_SUPPORTED = Platform.OS !== 'web';

if (PUSH_SUPPORTED) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Vpraša za dovoljenje in shrani žeton naprave. Vrne besedilo napake ali null. */
export async function registerPush(): Promise<string | null> {
  if (!PUSH_SUPPORTED) return 'Obvestila na telefon delujejo v mobilni aplikaciji.';
  if (!Device.isDevice) return 'Obvestila delujejo samo na pravem telefonu, ne v simulatorju.';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Nestalong',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? 'granted' : (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return 'Obvestila so v nastavitvah telefona izklopljena.';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return 'Aplikacija še ni povezana z EAS (manjka projectId).';
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.from('push_tokens').upsert({ token, platform: Platform.OS, updated_at: new Date().toISOString() });
  return error ? error.message : null;
}

/** Ob odjavi odstrani žeton, da obvestila ne prihajajo več na to napravo. */
export async function unregisterPush(): Promise<void> {
  if (!PUSH_SUPPORTED) return;
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.from('push_tokens').delete().eq('token', token);
  } catch {
    // brez žetona ni kaj odstraniti
  }
}
