import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, shadow } from '@/lib/theme';

const webFont = (family: string) => (Platform.OS === 'web' ? { fontFamily: family } : {});

export function Screen({ children, scroll = true, footer }: { children: ReactNode; scroll?: boolean; footer?: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.inner}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.inner, { flex: 1 }]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={styles.h1} accessibilityRole="header">{children}</Text>;
}

export function H2({ children }: { children: ReactNode }) {
  return <Text style={styles.h2} accessibilityRole="header">{children}</Text>;
}

export function P({ children, muted, small, selectable }: { children: ReactNode; muted?: boolean; small?: boolean; selectable?: boolean }) {
  return <Text selectable={selectable} style={[styles.p, muted && { color: colors.muted }, small && { fontSize: 13 }]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }, style]}>{children}</View>;
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'dark' | 'link';
  disabled?: boolean;
  loading?: boolean;
  flex?: boolean;
};

export function Button({ title, onPress, variant = 'primary', disabled, loading, flex }: ButtonProps) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        v.box,
        flex && { flex: 1 },
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.985 }] },
      ]}
    >
      {loading ? <ActivityIndicator color={v.text.color} /> : <Text style={[styles.buttonText, v.text]}>{title}</Text>}
    </Pressable>
  );
}

const buttonVariants = {
  primary: { box: { backgroundColor: colors.accent, ...shadow.button }, text: { color: '#FFFFFF' } },
  secondary: { box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, text: { color: colors.ink } },
  dark: { box: { backgroundColor: colors.ink }, text: { color: '#FFFFFF' } },
  link: { box: { backgroundColor: 'transparent', paddingHorizontal: 4, minHeight: 40 }, text: { color: colors.accentDark, fontWeight: '600' as const } },
};

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          styles.input,
          focused && { borderColor: colors.accent, backgroundColor: colors.surface },
          Platform.OS === 'web' && ({ outlineStyle: 'none', boxShadow: focused ? '0 0 0 4px rgba(180,83,43,0.12)' : 'none' } as object),
          props.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
        ]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected ? { backgroundColor: colors.ink, borderColor: colors.ink } : null, pressed && { opacity: 0.85 }]}
    >
      <Text style={[styles.chipText, selected ? { color: colors.bg } : null]}>{label}</Text>
    </Pressable>
  );
}

export function Check({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 7,
          borderWidth: 1.5,
          marginTop: 1,
          borderColor: checked ? colors.accent : colors.borderStrong,
          backgroundColor: checked ? colors.accent : colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <Text style={{ color: colors.surface, fontSize: 14, fontWeight: '700' }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15, color: colors.ink }}>{label}</Text>
        {children}
      </View>
    </Pressable>
  );
}

export function Badge({ label, tone }: { label: string; tone: 'ok' | 'warn' | 'err' | 'neutral' }) {
  const map = {
    ok: [colors.okBg, colors.okInk],
    warn: [colors.warnBg, colors.warnInk],
    err: [colors.errBg, colors.errInk],
    neutral: [colors.bgAlt, colors.muted],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <View style={{ backgroundColor: colors.errBg, borderRadius: radius.md, padding: 12 }} accessibilityLiveRegion="polite">
      <Text style={{ color: colors.errInk, fontSize: 14 }}>{children}</Text>
    </View>
  );
}

export function Notice({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'ok' }) {
  return (
    <View
      style={{
        backgroundColor: tone === 'warn' ? colors.warnBg : colors.okBg,
        borderColor: tone === 'warn' ? colors.warnBorder : colors.okBg,
        borderWidth: 1,
        borderRadius: radius.md,
        padding: 14,
        gap: 8,
      }}
    >
      {children}
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 32 }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function KeyValue({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{k}</Text>
      <Text style={{ color: v ? colors.ink : colors.faint, fontSize: 14, fontWeight: v ? '500' : '400', flexShrink: 1, textAlign: 'right' }}>{v || 'ni vpisano'}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
  inner: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 16 },
  eyebrow: { ...webFont('Work Sans, system-ui, sans-serif'), fontSize: 11, fontWeight: '600', letterSpacing: 1.6, textTransform: 'uppercase', color: colors.accent },
  h1: { ...webFont('Newsreader, Georgia, serif'), fontSize: 34, lineHeight: 40, fontWeight: '500', letterSpacing: -0.4, color: colors.ink },
  h2: { ...webFont('Newsreader, Georgia, serif'), fontSize: 21, lineHeight: 27, fontWeight: '500', letterSpacing: -0.2, color: colors.ink },
  p: { ...webFont('Work Sans, system-ui, sans-serif'), fontSize: 15, lineHeight: 23, color: colors.body },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 18, gap: 12, ...shadow.card },
  button: { minHeight: 50, borderRadius: radius.md, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...webFont('Work Sans, system-ui, sans-serif'), fontSize: 15, fontWeight: '600', letterSpacing: 0.1 },
  label: { ...webFont('Work Sans, system-ui, sans-serif'), fontSize: 13, fontWeight: '600', color: colors.ink },
  hint: { ...webFont('Work Sans, system-ui, sans-serif'), fontSize: 12, lineHeight: 17, color: colors.muted },
  input: {
    ...webFont('Work Sans, system-ui, sans-serif'),
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: '#FBF9F6',
  },
  chip: { minHeight: 38, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  chipText: { ...webFont('Work Sans, system-ui, sans-serif'), fontSize: 13, fontWeight: '600', color: colors.body },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.bgAlt },
});
