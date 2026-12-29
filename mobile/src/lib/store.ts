// Trwały magazyn: SecureStore (natywnie) dla sekretów, localStorage w web; AsyncStorage dla cache.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const web = Platform.OS === 'web';

export const secure = {
  async get(k: string): Promise<string | null> {
    if (web) return globalThis.localStorage?.getItem(k) ?? null;
    return SecureStore.getItemAsync(k);
  },
  async set(k: string, v: string | null) {
    if (web) {
      if (v === null) globalThis.localStorage?.removeItem(k);
      else globalThis.localStorage?.setItem(k, v);
      return;
    }
    if (v === null) await SecureStore.deleteItemAsync(k);
    else await SecureStore.setItemAsync(k, v);
  },
};

export const cache = {
  async get<T>(k: string): Promise<T | null> {
    try {
      const s = await AsyncStorage.getItem('c:' + k);
      return s ? (JSON.parse(s) as T) : null;
    } catch {
      return null;
    }
  },
  async set(k: string, v: unknown) {
    try {
      await AsyncStorage.setItem('c:' + k, JSON.stringify(v));
    } catch {
      /* pełny dysk – cache jest opcjonalny */
    }
  },
  async clear() {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('c:'));
    await AsyncStorage.multiRemove(keys);
  },
};
