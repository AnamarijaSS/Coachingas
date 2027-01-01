import * as Notifications from 'expo-notifications';
import { router, Stack, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, Pressable, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Loading } from '@/components/ui';
import { AppProvider, useApp } from '@/lib/app-state';
import { isConfigured } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import NotConfigured from '@/components/NotConfigured';

function useWebFonts() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('nestalong-fonts')) return;
    const link = document.createElement('link');
    link.id = 'nestalong-fonts';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Work+Sans:wght@400;500;600&display=swap';
    document.head.appendChild(link);
    document.title = 'Nestalong';
  }, []);
}

// Dotik obvestila na telefonu odpre pravi zaslon.
function usePushLinks(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const link = r.notification.request.content.data?.link;
      if (typeof link === 'string' && link.startsWith('/')) router.push(link as Href);
    });
    return () => sub.remove();
  }, [enabled]);
}

// Gumb nazaj na vsakem podzaslonu. Če zgodovine ni (odprta povezava, osvežena stran), vodi na Danes.
function BackButton({ fallback }: { fallback: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Nazaj"
      hitSlop={12}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      style={{ paddingHorizontal: 8, paddingVertical: 4, marginLeft: Platform.OS === 'web' ? 8 : 0 }}
    >
      <Text style={{ fontSize: 16, color: colors.ink, fontWeight: '500' }}>‹ Nazaj</Text>
    </Pressable>
  );
}

function Navigator() {
  const { loading, session, family, needsPrivacy } = useApp();
  usePushLinks(!!session && !!family);
  if (loading) return <Loading />;
  const signedIn = !!session;
  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.ink,
    headerShadowVisible: false,
    headerBackTitle: 'Nazaj',
    headerBackVisible: false,
    headerLeft: () => <BackButton fallback={signedIn ? '/pregled' : '/'} />,
  } as const;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="prijava" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && needsPrivacy}>
        <Stack.Screen name="soglasje" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !needsPrivacy && !family}>
        <Stack.Screen name="zacetek" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !needsPrivacy && !!family}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="otrok/[id]" options={{ ...header, title: 'Kartoteka' }} />
        <Stack.Screen name="narocnina" options={{ ...header, title: 'Naročnina' }} />
        <Stack.Screen name="izvoz" options={{ ...header, title: 'Izvoz sporočil' }} />
        <Stack.Screen name="urnik" options={{ ...header, title: 'Urnik bivanja' }} />
        <Stack.Screen name="zamenjava" options={{ ...header, title: 'Prošnja za zamenjavo' }} />
        <Stack.Screen name="dogodek" options={{ ...header, title: 'Nov dogodek' }} />
        <Stack.Screen name="sola" options={{ ...header, title: 'Šola in dejavnosti' }} />
        <Stack.Screen name="dejavnost" options={{ ...header, title: 'Nova dejavnost' }} />
        <Stack.Screen name="dogovor" options={{ ...header, title: 'Dogovor o razdelitvi' }} />
        <Stack.Screen name="strosek" options={{ ...header, title: 'Nov strošek' }} />
        <Stack.Screen name="druzina" options={{ ...header, title: 'Družina in povabila' }} />
        <Stack.Screen name="obvestilo" options={{ ...header, title: 'Obvestilo v koledar' }} />
        <Stack.Screen name="nastavitve" options={{ ...header, title: 'Obvestila in AI pomoč' }} />
        <Stack.Screen name="izbris" options={{ ...header, title: 'Izbris računa' }} />
      </Stack.Protected>
      <Stack.Screen name="zasebnost" options={{ ...header, title: 'Politika zasebnosti' }} />
      <Stack.Screen name="pomoc" options={{ ...header, title: 'Pomoč' }} />
      <Stack.Screen name="povabilo" />
    </Stack>
  );
}

export default function RootLayout() {
  useWebFonts();
  if (!isConfigured) return <NotConfigured />;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Navigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
