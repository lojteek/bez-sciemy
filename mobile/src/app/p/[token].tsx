// Universal/App Link: https://bezsciemy.app/p/<token> -> ekran parowania z podglądem zapraszającego
import { Redirect, useLocalSearchParams } from 'expo-router';

import { useSession } from '@/state/session';

export default function PairLink() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const s = useSession();
  if (s.status === 'out') return <Redirect href="/welcome" />;
  return <Redirect href={{ pathname: '/onboarding/pair', params: { token } }} />;
}
