import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { getPendingInvite } from '../lib/pendingInvite';
import { onPushOpen } from '../lib/push';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../components/theme';
import { AppProvider, useApp } from '../lib/store';

const OPEN = ['entrar', 'consentimento', 'familia-nova', 'aguardando'];

function Gate() {
  const { ready, session, consent, family, pending } = useApp();
  const segments = useSegments();
  const router = useRouter();
  const { c } = useTheme();
  const first = segments[0] ?? '';

  useEffect(() => {
    if (!ready || first === 'convite') return; // a tela do convite funciona antes e depois de entrar
    let live = true;
    (async () => {
      let target = !session ? 'entrar' : !consent ? 'consentimento' : !family ? (pending.length ? 'aguardando' : 'familia-nova') : null;
      // abriu um convite antes de entrar: volta para ele
      if (target === 'familia-nova') {
        const tok = await getPendingInvite();
        if (tok) target = `convite/${tok}`;
      }
      if (!live) return;
      if (target && first !== target.split('/')[0]) router.replace(`/${target}`);
      else if (!target && OPEN.includes(first)) router.replace('/');
    })();
    return () => {
      live = false;
    };
  }, [ready, session, consent, family, pending.length, first, router]);

  // tocou numa notificação: abre a foto, a família ou a tela de aprovação
  useEffect(() => (ready && family ? onPushOpen((url) => router.push(url as never)) : undefined), [ready, family, router]);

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
      <Stack.Screen name="avisos" options={{ presentation: 'modal' }} />
      <Stack.Screen name="convidar" options={{ presentation: 'modal' }} />
      <Stack.Screen name="pessoa/[id]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="aprovar" options={{ presentation: 'modal' }} />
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
