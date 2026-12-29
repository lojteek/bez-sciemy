// Rejestracja tokenu push (tylko natywnie, po zgodzie). W web i symulatorze bez konfiguracji – pomijamy.
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { patch } from '@/api/client';

export async function registerPush() {
  if (Platform.OS === 'web') return;
  try {
    const N = await import('expo-notifications');
    N.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
    const cur = await N.getPermissionsAsync();
    if (!cur.granted) return; // pytamy kontekstowo (np. po sparowaniu), nie przy starcie
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    if (!projectId) return; // brak konfiguracji EAS – adapter lokalny po stronie serwera
    const tok = await N.getExpoPushTokenAsync({ projectId });
    await patch('/me', { push_token: tok.data });
  } catch {
    /* brak modułu natywnego w danym buildzie */
  }
}

export async function askPush(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const N = await import('expo-notifications');
    const r = await N.requestPermissionsAsync();
    if (r.granted) await registerPush();
    return r.granted;
  } catch {
    return false;
  }
}
