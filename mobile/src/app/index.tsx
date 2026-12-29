import { Redirect } from 'expo-router';

import { useCouple, useSession } from '@/state/session';
import { Loading } from '@/ui/kit';

export default function Index() {
  const s = useSession();
  const c = useCouple();
  if (s.status === 'out') return <Redirect href="/welcome" />;
  if (!c.data) {
    if (c.error?.code === 'no_couple' || c.error?.status === 404) return <Redirect href="/onboarding/profile" />;
    return <Loading />;
  }
  if (!c.data.me.name) return <Redirect href="/onboarding/profile" />;
  return <Redirect href="/today" />;
}
