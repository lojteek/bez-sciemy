// Obrazy zwierzaka dla widżetów natywnych. WidgetKit i Glance nie narysują rigu SVG, więc aplikacja renderuje
// go poza ekranem (ten sam PetWidgetArt co w podglądzie) i zapisuje PNG do wspólnego magazynu przez most.
// Obraz odświeża się, gdy zmieni się stan widoczny na widżecie (nastrój, sen, noc, wygląd, strój, etap, tapeta).
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useQuery } from '@/api/query';
import { pushImage, widgetsAvailable } from '@/lib/widgetBridge';

import type { PetGame } from './api';
import { PetWidgetArt, type WScene } from './WidgetArt';

const SHOTS: { id: string; scene: WScene; w: number; h: number }[] = [
  { id: 'pet_plain', scene: 'plain', w: 160, h: 160 },
  { id: 'pet_room', scene: 'room', w: 338, h: 158 },
  { id: 'pet_garden', scene: 'garden', w: 338, h: 158 },
];

export function WidgetImages({ night, plants }: { night: boolean; plants: string[] }) {
  const g = useQuery<PetGame>(widgetsAvailable ? '/pet' : null).data;
  const refs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});
  const last = useRef('');
  const sig = g?.adopted ? JSON.stringify([g.species, g.look, g.outfit, g.stage, g.mood, g.asleep, g.decor?.living?.wall, night, plants]) : '';

  useEffect(() => {
    if (!sig || sig === last.current) return;
    last.current = sig;
    // klatka później, żeby rig był już narysowany
    const id = setTimeout(() => {
      void (async () => {
        for (const s of SHOTS) {
          const v = refs.current[s.id];
          if (!v) continue;
          try {
            const b64 = await captureRef({ current: v }, { format: 'png', result: 'base64', width: s.w * 3, height: s.h * 3 });
            await pushImage(s.id, b64);
          } catch {
            // brak obrazu = widżet pokaże imię i stan tekstem
          }
        }
      })();
    }, 400);
    return () => clearTimeout(id);
  }, [sig]);

  if (!widgetsAvailable || !g?.adopted) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -2000, top: 0, opacity: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {SHOTS.map((s) => (
        <View key={s.id} ref={(r) => { refs.current[s.id] = r; }} collapsable={false} style={{ width: s.w, height: s.h }}>
          <PetWidgetArt pet={g} scene={s.scene} w={s.w} h={s.h} night={night} plants={plants} />
        </View>
      ))}
    </View>
  );
}
