import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { AppProvider, useApp } from '../lib/store';

const OPEN = ['entrar', 'consentimento', 'familia-nova'];

function Gate() {
  const { ready, session, consent, family } = useApp();
  const segments = useSegments();
  const router = useRouter();
  const { c } = useTheme();
  const first = segments[0] ?? '';

  useEffect(() => {
    if (!ready) return;
    const target = !session ? 'entrar' : !consent ? 'consentimento' : !family ? 'familia-nova' : null;
    if (target && first !== target) router.replace(`/${target}`);
    else if (!target && OPEN.includes(first)) router.replace('/');
  }, [ready, session, consent, family, first, router]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator size="large" color={c.coral} accessibilityLabel="Carregando" />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Screen name="filho-novo" options={{ presentation: 'modal' }} />
      <Stack.Screen name="foto/[id]" options={{ presentation: 'fullScreenModal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="auto" />
        <Gate />
      </AppProvider>
    </SafeAreaProvider>
  );
}
