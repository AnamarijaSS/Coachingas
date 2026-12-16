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
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          ...(Platform.OS === 'web' ? { height: 64, paddingTop: 6, paddingBottom: 8 } : {}),
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="pregled" options={{ title: 'Danes', tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }} />
      <Tabs.Screen name="koledar" options={{ title: 'Koledar', tabBarIcon: ({ color }) => <CalendarIcon color={String(color)} /> }} />
      <Tabs.Protected guard={privateVisible}>
        <Tabs.Screen name="sporocila" options={{ title: 'Sporočila', tabBarIcon: ({ color }) => <MessageIcon color={String(color)} /> }} />
        <Tabs.Screen name="stroski" options={{ title: 'Stroški', tabBarIcon: ({ color }) => <WalletIcon color={String(color)} /> }} />
      </Tabs.Protected>
      <Tabs.Screen name="otroci" options={{ title: 'Otroci', tabBarIcon: ({ color }) => <ChildrenIcon color={String(color)} /> }} />
      <Tabs.Screen name="vec" options={{ title: 'Več', tabBarIcon: ({ color }) => <MoreIcon color={String(color)} /> }} />
    </Tabs>
  );
}
