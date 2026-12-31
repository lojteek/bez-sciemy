// Most do widżetów natywnych: zapisuje migawkę do wspólnego magazynu (iOS App Group / Android SharedPreferences)
// i prosi system o odświeżenie osi czasu. Moduł natywny `BezSciemyWidgets` dodaje plugin plugins/withWidgets.js;
// w Expo Go i w przeglądarce go nie ma — wtedy zapis jest pomijany (podgląd w aplikacji działa dalej).
import { NativeModules, Platform } from 'react-native';

type Bridge = { setSnapshot(json: string): Promise<void>; setImage?(name: string, base64: string): Promise<void>; reload(): Promise<void> };
const mod: Bridge | undefined = Platform.OS === 'web' ? undefined : (NativeModules.BezSciemyWidgets as Bridge | undefined);

// własne nazwy roślin nie trafiają na ekran blokady (zostaje nazwa gatunku)
const lockGarden = (g: unknown) => (g && typeof g === 'object' ? { ...(g as object), plants: ((g as { plants?: object[] }).plants ?? []).map((p) => ({ ...p, name: null })) } : g);

export const widgetsAvailable = !!mod;

/** Usuwa treści prywatne, gdy użytkownik chce je ukryć na ekranie blokady. */
export function forLockScreen<T extends Record<string, unknown>>(snap: T, hidePrivate: boolean): T {
  if (!hidePrivate) return snap;
  return { ...snap, note: null, photo: null, drawing: null, question: { ...(snap.question as object), q: null }, garden: lockGarden(snap.garden), hide_private_on_lock: true };
}

export async function pushSnapshot(snap: Record<string, unknown>, designs: unknown[], hidePrivate: boolean) {
  if (!mod) return false;
  try {
    // osobne warianty: ekran główny (pełny) i blokada (bez prywatnych treści, jeśli tak ustawiono)
    await mod.setSnapshot(JSON.stringify({ home: snap, lock: forLockScreen(snap, hidePrivate), designs, saved_at: new Date().toISOString() }));
    await mod.reload();
    return true;
  } catch {
    return false;
  }
}

/** Zapisuje PNG (base64) do wspólnego magazynu widżetów pod nazwą `name` (np. pet_room). */
export async function pushImage(name: string, base64: string) {
  if (!mod?.setImage) return false;
  try {
    await mod.setImage(name, base64);
    return true;
  } catch {
    return false;
  }
}
