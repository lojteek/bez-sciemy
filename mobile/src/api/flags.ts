// Flagi funkcji z serwera (GET /flags). Moduł, który w danym buildzie nie może działać
// (np. zakupy bez skonfigurowanego sklepu), jest ukryty i oznaczony jako „wkrótce”.
import { useQuery } from './query';

export type Flags = {
  purchases: boolean;
  purchases_sandbox: boolean;
  purchases_ios: boolean;
  purchases_android: boolean;
  sign_in_email: boolean;
  sign_in_apple: boolean;
  sign_in_google: boolean;
  push_remote: boolean;
  demo: boolean;
};

// Bez odpowiedzi serwera (ładowanie, offline bez cache) — ostrożnie: nic, co wymaga dostawcy.
export const SAFE: Flags = {
  purchases: false,
  purchases_sandbox: false,
  purchases_ios: false,
  purchases_android: false,
  sign_in_email: false,
  sign_in_apple: false,
  sign_in_google: false,
  push_remote: false,
  demo: false,
};

export function useFlags(): Flags & { loaded: boolean } {
  const q = useQuery<{ flags: Partial<Flags> }>('/flags');
  return { ...SAFE, ...(q.data?.flags ?? {}), loaded: !!q.data };
}
