// Wspólny zwierzak — pełnoekranowa gra (bez dolnej nawigacji). Bez adopcji: ekran adopcji;
// tuż po adopcji: karta adopcyjna; potem świat gry z pokojami.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useQuery } from '@/api/query';
import { Adopt, AdoptionCard } from '@/pet/Adopt';
import type { PetGame } from '@/pet/api';
import { Game } from '@/pet/Game';
import { QueryView } from '@/ui/kit';
import { C } from '@/ui/theme';
import { useCouple } from '@/state/session';

export default function PetScreen() {
  const q = useQuery<PetGame>('/pet');
  const { room } = useLocalSearchParams<{ room?: string }>();
  const couple = useCouple().data;
  const [seenCard, setSeenCard] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  const me = couple?.me.id ?? '';
  const names = { me: couple?.me.name ?? '', partner: couple?.partner?.name };
  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <QueryView q={q}>
        {(g) => {
          if (!g.adopted) return <Adopt g={g} me={me} names={names} />;
          const fresh = g.adopted_at && openedAt - new Date(g.adopted_at).getTime() < 10 * 60 * 1000;
          if (fresh && seenCard !== g.adopted_at) return <AdoptionCard g={g} names={names} onDone={() => setSeenCard(g.adopted_at)} />;
          return <Game g={g} me={me} partnerName={names.partner} initialRoom={room} />;
        }}
      </QueryView>
    </View>
  );
}
