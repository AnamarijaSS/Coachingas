import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { CalendarIcon, ChildrenIcon, HomeIcon, MessageIcon, MoreIcon, WalletIcon } from '@/components/icons';
import { useApp } from '@/lib/app-state';
import { colors } from '@/lib/theme';

export default function TabsLayout() {
  const { myRole } = useApp();
  const privateVisible = myRole !== 'caregiver';
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: {
          backgroundColor: 'rgba(255,255,255,0.96)',
          borderTopColor: colors.border,
          borderTopWidth: 1,
          ...(Platform.OS === 'web' ? { height: 68, paddingTop: 8, paddingBottom: 10, boxShadow: '0 -6px 24px rgba(31,27,23,0.05)' } : {}),
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },
      }}
    >
      <Tabs.Screen name="pregled" options={{ title: 'Danes', tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }} />
      <Tabs.Screen name="koledar" options={{ title: 'Koledar', tabBarIcon: ({ color }) => <CalendarIcon color={String(color)} /> }} />
      <Tabs.Protected guard={privateVisible}>
        <Tabs.Screen name="sporocila" options={{ title: 'Sporočila', tabBarIcon: ({ color }) => <MessageIcon color={String(color)} /> }} />
        <Tabs.Screen name="stroski" options={{ title: 'Stroški', tabBarIcon: ({ color }) => <WalletIcon color={String(color)} /> }} />
      </Tabs.Protected>
      {/* Staršem je kartoteka otrok pod »Več«; gumb v meniju je skrit, pot pa ostane (href: null bi pot onemogočil). */}
      <Tabs.Screen name="otroci" options={{ title: 'Otroci', tabBarItemStyle: privateVisible ? { display: 'none' } : undefined, tabBarIcon: ({ color }) => <ChildrenIcon color={String(color)} /> }} />
      <Tabs.Screen name="vec" options={{ title: 'Več', tabBarIcon: ({ color }) => <MoreIcon color={String(color)} /> }} />
    </Tabs>
  );
}
