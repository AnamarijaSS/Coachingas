import { Text, View } from 'react-native';
import { colors } from '@/lib/theme';

export default function NotConfigured() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 32, justifyContent: 'center', gap: 12 }}>
      <Text style={{ fontSize: 22, fontWeight: '600', color: colors.ink }}>Aplikacija še ni povezana z bazo</Text>
      <Text style={{ fontSize: 15, color: colors.body, lineHeight: 22 }}>
        Kopirajte datoteko .env.example v .env in vpišite EXPO_PUBLIC_SUPABASE_URL ter EXPO_PUBLIC_SUPABASE_ANON_KEY.
        Navodila so v datoteki README.md.
      </Text>
    </View>
  );
}
