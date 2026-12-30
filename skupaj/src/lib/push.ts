// Obvestila na telefon: v mobilni aplikaciji prek Expo push, na spletu prek obvestil brskalnika (Web Push).
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

const VAPID_PUBLIC_KEY = 'BP43fALYjken6ZZHxC0KtlR-Lm3WYbOQ7OXfyqWFNNn2tchlr-yoMVQOFhwDFmhLR1nuqwaA9hTfXQeqvdXCfi8';

const isWeb = Platform.OS === 'web';
const webPushAvailable =
  isWeb && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhone pozna obvestila brskalnika samo, ko je stran dodana na začetni zaslon. */
export const IOS_NEEDS_HOME_SCREEN =
  isWeb &&
  typeof navigator !== 'undefined' &&
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  !(window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone);

export const PUSH_SUPPORTED = !isWeb || webPushAvailable;
export const PUSH_DEVICE_WORD = isWeb ? 'v tem brskalniku' : 'na tem telefonu';

/** Na spletu: manifest za »Dodaj na začetni zaslon« in storitev za prikaz obvestil. */
if (isWeb && typeof document !== 'undefined') {
  const add = (tag: string, attrs: Record<string, string>) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  };
  if (!document.querySelector('link[rel="manifest"]')) {
    add('link', { rel: 'manifest', href: '/manifest.webmanifest' });
    add('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' });
    add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'apple-mobile-web-app-title', content: 'Nestalong' });
    add('meta', { name: 'theme-color', content: '#F7F3EE' });
  }
  if (webPushAvailable) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registerWebPush(): Promise<string | null> {
  if (IOS_NEEDS_HOME_SCREEN) return 'Na iPhonu najprej dodajte Nestalong na začetni zaslon: Deli › Dodaj na začetni zaslon. Nato aplikacijo odprite od tam in vklopite obvestila.';
  if (!webPushAvailable) return 'Ta brskalnik ne podpira obvestil. Poskusite Chrome, Edge, Firefox ali Safari.';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'Obvestila so v brskalniku izklopljena. Dovolite jih v nastavitvah strani (ikona ključavnice ob naslovu).';
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource }));
  const { error } = await supabase
    .from('push_tokens')
    .upsert({ token: JSON.stringify(sub.toJSON()), platform: 'web', updated_at: new Date().toISOString() });
  return error ? error.message : null;
}

async function unregisterWebPush(): Promise<void> {
  if (!webPushAvailable) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.from('push_tokens').delete().eq('token', JSON.stringify(sub.toJSON()));
  await sub.unsubscribe();
}

/** Ali je ta naprava že prijavljena na obvestila. */
export async function pushEnabledHere(): Promise<boolean> {
  if (!webPushAvailable) return false;
  if (Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return Boolean(await reg?.pushManager.getSubscription());
}

if (!isWeb) {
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
  if (isWeb) return registerWebPush();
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
  if (isWeb) {
    try {
      await unregisterWebPush();
    } catch {
      // brez naročnine ni kaj odstraniti
    }
    return;
  }
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.from('push_tokens').delete().eq('token', token);
  } catch {
    // brez žetona ni kaj odstraniti
  }
}
