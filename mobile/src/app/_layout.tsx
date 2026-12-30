import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useFlags } from '@/api/flags';
import { startStore } from '@/api/store';
import { useLang } from '@/i18n';
import { useBoot, useSession } from '@/state/session';
import { LaunchIntro } from '@/ui/LaunchIntro';
import { ReactionOverlay } from '@/ui/ReactionOverlay';
import { ThoughtMatchOverlay } from '@/ui/ThoughtMatchOverlay';
import { ToastHost } from '@/ui/kit';
import { C } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Root() {
  const [loaded] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  useBoot();
  const s = useSession();
  const lang = useLang();
  const ready = loaded && s.status !== 'boot';
  const flags = useFlags();
  const store = flags.purchases_ios || flags.purchases_android;
  // po zalogowaniu: nasłuch sklepu dokończy zakup przerwany zamknięciem aplikacji lub brakiem internetu
  useEffect(() => {
    if (s.status === 'in' && store && !flags.purchases_sandbox) startStore();
  }, [s.status, store, flags.purchases_sandbox]);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.cream }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Stack key={lang} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.cream }, animation: 'slide_from_right' }}>
          <Stack.Screen name="game/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="mood" options={{ presentation: 'modal' }} />
          <Stack.Screen name="react" options={{ presentation: 'modal' }} />
          <Stack.Screen name="premium" options={{ presentation: 'modal' }} />
        </Stack>
        {s.status === 'in' ? <ReactionOverlay /> : null}
        {s.status === 'in' ? <ThoughtMatchOverlay /> : null}
        <ToastHost />
        <LaunchIntro />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
