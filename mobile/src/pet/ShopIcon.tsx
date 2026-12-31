// Miniatura każdego przedmiotu ze sklepu: ubrania rysowane tymi samymi komponentami co na postaci,
// meble, zabawki, tapety, podłogi i łóżka — tymi samymi co w pokojach.
import { memo } from 'react';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { AuraShape } from './Aura';
import { INK } from './palette';
import { BedVariant, FloorSkin, ItemArt, ShopToyArt, Wallpaper } from './rooms/DecorArt';
import { Shoe, WearBehind, WearBody, WearBow, WearFace, WearHead, WearNeck, type WearGeo } from './wear';

const GEO: WearGeo = {
  profile: false,
  head: { cx: 60, cy: 120, top: 92, w: 44 },
  eyes: { pts: [[38, 62], [82, 62]], r: 13 },
  neck: { cx: 60, cy: 62, w: 44 },
  body: { x1: 22, x2: 98, top: 22, bot: 114 },
  back: { x: 60, y: 26, w: 26 },
  initial: 'B',
};
const TORSO = 'M 30 22 Q 60 14 90 22 Q 102 60 96 112 Q 60 120 24 112 Q 18 60 30 22 Z';

function ShopIconImpl({ id, slot, cat, size = 56 }: { id: string; slot: string; cat: string; size?: number }) {
  if (cat === 'toy') return <ShopToyArt id={id} size={size} />;
  if (cat === 'furniture' || cat === 'decor') return <ItemArt id={id} size={size} />;
  const box = (children: React.ReactNode, vb = '0 0 120 120') => <Svg width={size} height={size} viewBox={vb}>{children}</Svg>;
  if (cat === 'wallpaper' || cat === 'floor') {
    return box(
      <G>
        <Defs><ClipPath id={`sw-${id}`}><Rect x={6} y={6} width={108} height={108} rx={18} /></ClipPath></Defs>
        <G clipPath={`url(#sw-${id})`}>{cat === 'wallpaper' ? <Wallpaper id={id} w={120} h={120} /> : <FloorSkin id={id} w={120} y={0} h={120} />}</G>
        <Rect x={6} y={6} width={108} height={108} rx={18} fill="none" stroke={INK} strokeWidth={3} />
      </G>,
    );
  }
  if (cat === 'bed') return box(<BedVariant id={id} x1={30} x2={210} y={130} h={300} />, '0 0 240 210');
  const o = { [slot]: id };
  switch (slot) {
    case 'head':
      return box(<WearHead outfit={o} g={GEO} />, '-4 -10 128 128');
    case 'face':
      return box(<WearFace outfit={o} g={GEO} />, '0 0 120 120');
    case 'neck':
      return box(<WearNeck outfit={o} g={GEO} />, '0 20 120 90');
    case 'bow':
      return box(<WearBow id={id} x={60} y={60} s={2} />);
    case 'feet':
      return box(<G><Shoe id={id} x={36} y={64} w={20} /><Shoe id={id} x={84} y={64} w={20} /></G>);
    case 'aura':
      return box(
        <G>
          <Rect x={8} y={8} width={104} height={104} rx={24} fill="#FFF6E5" stroke={INK} strokeWidth={2.4} opacity={0.9} />
          {[[14, 14, 1.9], [62, 30, 1.4], [26, 66, 1.5], [70, 72, 1.7]].map(([x, y, s], i) => (
            <G key={i} transform={`translate(${x} ${y}) scale(${s})`}>
              <AuraShape id={id} i={i} />
            </G>
          ))}
        </G>,
      );
    case 'back':
      return box(<WearBehind outfit={o} g={{ ...GEO, body: { x1: 30, x2: 90, top: 30, bot: 96 }, back: { x: 60, y: 28, w: 26 } }} />, '0 0 120 140');
    default:
      return box(
        <G>
          <Defs><ClipPath id={`tb-${id}`}><Path d={TORSO} /></ClipPath></Defs>
          <Path d={TORSO} fill="#F1EADB" />
          <WearBody outfit={o} g={GEO} clip={`tb-${id}`} />
          <Path d={TORSO} fill="none" stroke={INK} strokeWidth={3} opacity={0.35} />
        </G>,
      );
  }
}
export const ShopIcon = memo(ShopIconImpl);
