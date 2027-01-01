import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { signedUrl } from '../lib/urls';
import type { Variant } from '../lib/types';
import { Icon, type IconName } from './Icon';
import { type, useTheme } from './theme';

export function Screen({ children, scroll = true, padded = true }: { children: ReactNode; scroll?: boolean; padded?: boolean }) {
  const { c, wide } = useTheme();
  const inner = <View style={[padded && { padding: wide ? 28 : 18, paddingBottom: 40 }, scroll ? { width: '100%', maxWidth: 1100, alignSelf: 'center' } : { flex: 1 }]}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{inner}</ScrollView> : <View style={{ flex: 1 }}>{inner}</View>}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ marginBottom: 14 }}>
      <Text accessibilityRole="header" style={{ fontSize: type.title, fontWeight: '800', color: c.ink, lineHeight: 36 }}>{children}</Text>
      {sub ? <Text style={{ fontSize: type.body, color: c.mut, marginTop: 4 }}>{sub}</Text> : null}
    </View>
  );
}

export function H2({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text accessibilityRole="header" style={{ fontSize: type.h2, fontWeight: '800', color: c.ink, marginTop: 18, marginBottom: 8 }}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: object }) {
  const { c } = useTheme();
  return <Text style={[{ fontSize: type.body, color: muted ? c.mut : c.ink, lineHeight: 26 }, style]}>{children}</Text>;
}

export function Small({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <Text style={[{ fontSize: type.small, color: c.mut, lineHeight: 21 }, style]}>{children}</Text>;
}

type BtnProps = { label: string; onPress: () => void | Promise<unknown>; kind?: 'primary' | 'soft' | 'danger'; icon?: IconName; disabled?: boolean; style?: ViewStyle; accessibilityHint?: string };

export function Button({ label, onPress, kind = 'primary', icon, disabled, style, accessibilityHint }: BtnProps) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const bg = kind === 'primary' ? c.coral : kind === 'danger' ? 'transparent' : c.rose;
  const fg = kind === 'primary' ? c.onCoral : kind === 'danger' ? c.danger : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
      style={({ pressed }) => [
        { minHeight: 56, borderRadius: 18, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        kind === 'danger' && { borderWidth: 2, borderColor: c.danger },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} size={22} /> : null}
      <Text style={{ color: fg, fontSize: type.body, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { c } = useTheme();
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: type.body, fontWeight: '700', color: c.ink, marginBottom: 6 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.mut}
        {...props}
        style={{ minHeight: 56, borderRadius: 16, borderWidth: 2, borderColor: error ? c.danger : c.line, backgroundColor: c.card, color: c.ink, fontSize: type.body, paddingHorizontal: 16 }}
      />
      {error ? <Text style={{ color: c.danger, fontSize: type.small, marginTop: 6 }}>{error}</Text> : hint ? <Small style={{ marginTop: 6 }}>{hint}</Small> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.card, borderRadius: 20, padding: 16, marginBottom: 12 }, style]}>{children}</View>;
}

export function Notice({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'info' | 'error' }) {
  const { c } = useTheme();
  const bg = tone === 'warn' ? c.warn : tone === 'error' ? c.rose : c.sky;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: bg, borderRadius: 16, padding: 14, marginBottom: 12 }}>
      {typeof children === 'string' ? <Body>{children}</Body> : children}
    </View>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected: boolean; onPress: () => void; color?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 2, borderColor: selected ? c.coral : c.line, backgroundColor: selected ? c.rose : c.card }}
    >
      {color ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          {selected ? <Icon name="check" color="#fff" size={18} /> : <Text style={{ color: '#fff', fontWeight: '800' }}>{label[0]}</Text>}
        </View>
      ) : null}
      <Text style={{ fontSize: type.body, fontWeight: '700', color: c.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Progress({ value }: { value: number }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={{ height: 10, borderRadius: 10, backgroundColor: c.line, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(value * 100)}%`, height: '100%', backgroundColor: c.coral, borderRadius: 10 }} />
    </View>
  );
}

/** Foto da família: pede um link temporário ao servidor e guarda em cache pelo ID (não pelo link). */
export function Photo({ id, variant = 'thumb', style, label, uri: direct }: { id: string; variant?: Variant; style?: object; label?: string; uri?: string }) {
  const { c } = useTheme();
  const [uri, setUri] = useState<string | null>(direct ?? null);
  useEffect(() => {
    if (direct) return;
    let live = true;
    signedUrl(id, variant).then((u) => live && setUri(u)).catch(() => live && setUri(null));
    return () => {
      live = false;
    };
  }, [id, variant, direct]);
  return (
    <View style={[{ backgroundColor: c.rose, overflow: 'hidden' }, style]} accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
      {uri ? <Image source={{ uri, cacheKey: direct ? undefined : `${id}-${variant}` }} style={StyleSheet.absoluteFill} contentFit={variant === 'thumb' ? 'cover' : 'contain'} transition={150} recyclingKey={id} /> : null}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }, style]}>{children}</View>;
}

/** Linha com interruptor: texto grande à esquerda, fácil de tocar. */
export function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: type.body, color: c.ink, fontWeight: '600' }}>{label}</Text>
        {hint ? <Small>{hint}</Small> : null}
      </View>
      <View style={{ width: 56, height: 32, borderRadius: 16, backgroundColor: value ? c.coral : c.line, padding: 3, alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff' }} />
      </View>
    </Pressable>
  );
}

/** Cabeçalho simples de tela aberta por cima (modal): botão Voltar grande. */
export function Back({ label = 'Voltar' }: { label?: string }) {
  return <Button label={label} kind="soft" icon="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ alignSelf: 'flex-start', marginBottom: 12 }} />;
}
