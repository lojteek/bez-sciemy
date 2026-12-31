// Ustawione w pokoju meble i dekoracje. Pozycje to ułamki szerokości i wysokości pokoju:
// przedmiot na podłodze ma kotwicę w środku podstawy, na ścianie — w środku.
import { memo } from 'react';
import { View } from 'react-native';

import type { Placed } from '../api';
import { ITEM_META, ItemArt } from './DecorArt';

export const itemBox = (p: Placed, w: number, h: number) => {
  const m = ITEM_META[p.id] ?? { place: 'floor', sz: 0.2 };
  const s = Math.max(40, m.sz * h);
  const x = p.x * w - s / 2;
  const y = m.place === 'floor' ? p.y * h - s : p.y * h - s / 2;
  return { x, y, s, place: m.place };
};

function DecorLayerImpl({ items, w, h, hide }: { items?: Placed[]; w: number; h: number; hide?: string | null }) {
  if (!items?.length) return null;
  const sorted = [...items].sort((a, b) => (ITEM_META[a.id]?.place === 'wall' ? -1 : a.y) - (ITEM_META[b.id]?.place === 'wall' ? -1 : b.y));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      {sorted.map((p) => {
        if (p.id === hide) return null;
        const b = itemBox(p, w, h);
        return (
          <View key={p.id} testID={`placed-${p.id}`} style={{ position: 'absolute', left: b.x, top: b.y, width: b.s, height: b.s, transform: p.flip ? [{ scaleX: -1 }] : undefined }}>
            <ItemArt id={p.id} size={b.s} />
          </View>
        );
      })}
    </View>
  );
}
export const DecorLayer = memo(DecorLayerImpl);
