// 6. Znajdź zwierzaka: zwierzak wskakuje pod jeden z koszyków, koszyki się mieszają, a Ty stukasz ten, pod
// którym siedzi. Z każdą rundą koszyków jest więcej (3 → 5), zamian więcej, a mieszanie szybsze.
// Trafienie +10, pomyłka zabiera serce (3 serca).
import { Pressable, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { t } from '@/i18n';
import { Txt } from '@/ui/kit';

import { INK } from '../palette';
import { GamePet } from './GamePet';
import { rng, useSim, type GameProps } from './kit';

type Phase = 'peek' | 'cover' | 'shuffle' | 'pick' | 'reveal';
const COLORS = ['#E8B36A', '#F29A8E', '#B9A6E6', '#9CCB8A', '#8EC5E8'];

function Basket({ w, color }: { w: number; color: string }) {
  const h = w * 0.9;
  return (
    <Svg width={w} height={h} viewBox="0 0 100 90">
      <Path d="M 8 84 L 18 16 Q 50 4 82 16 L 92 84 Z" fill={color} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      <Path d="M 16 34 Q 50 26 84 34 M 13 56 Q 50 48 87 56 M 36 12 L 30 84 M 64 12 L 70 84" stroke={INK} strokeWidth={2.4} fill="none" opacity={0.35} />
      <Ellipse cx={50} cy={84} rx={42} ry={5} fill={color} stroke={INK} strokeWidth={4} />
    </Svg>
  );
}

export function Hide({ w, h, seed, pet, onScore, onLevel, onLives, onEnd, on }: GameProps) {
  const make = () => {
    const r = rng(seed);
    const m = { r, round: 1, k: 3, slots: [0, 1, 2], petAt: 1, phase: 'peek' as Phase, pt: 0, swaps: 3, swapT: 0.6, a: 0, b: 1, sp: 0, picked: -1, ok: false, score: 0, lives: 3, over: false };
    return m;
  };
  type M = ReturnType<typeof make>;
  const setup = (m: M) => {
    m.k = Math.min(5, 3 + Math.floor((m.round - 1) / 3));
    m.slots = Array.from({ length: m.k }, (_, i) => i); // slots[koszyk] = miejsce
    m.petAt = m.r.int(0, m.k - 1); // pod którym koszykiem
    m.swaps = Math.min(14, 2 + m.round);
    m.swapT = Math.max(0.22, 0.62 - m.round * 0.035);
    m.phase = 'peek';
    m.pt = 0;
    m.picked = -1;
  };
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      m.pt += dt;
      if (m.phase === 'peek' && m.pt > 1.3) [m.phase, m.pt] = ['cover', 0];
      else if (m.phase === 'cover' && m.pt > 0.45) {
        [m.phase, m.pt, m.sp] = ['shuffle', 0, 0];
        m.a = m.r.int(0, m.k - 1);
        m.b = (m.a + m.r.int(1, m.k - 1)) % m.k;
      } else if (m.phase === 'shuffle' && m.pt > m.swapT) {
        [m.slots[m.a], m.slots[m.b]] = [m.slots[m.b], m.slots[m.a]];
        m.sp += 1;
        m.pt = 0;
        if (m.sp >= m.swaps) m.phase = 'pick';
        else {
          m.a = m.r.int(0, m.k - 1);
          m.b = (m.a + m.r.int(1, m.k - 1)) % m.k;
        }
      } else if (m.phase === 'reveal' && m.pt > 1.1) {
        if (m.lives <= 0) {
          m.over = true;
          onEnd(m.score);
          return;
        }
        m.round += 1;
        onLevel(m.round);
        setup(m);
      }
      onScore(m.score);
      onLives?.(m.lives);
    },
    (m) => ({ ...m, slots: [...m.slots] }),
    on,
  );
  const gap = w / (v.k + 1);
  const bw = Math.min(110, gap * 0.92);
  const baseY = h * 0.62;
  const pos = (i: number) => {
    let x = gap * (v.slots[i] + 1);
    let y = baseY;
    if (v.phase === 'shuffle' && (i === v.a || i === v.b)) {
      const p = Math.min(1, v.pt / v.swapT);
      const e = p * p * (3 - 2 * p);
      const from = gap * (v.slots[i] + 1);
      const to = gap * (v.slots[i === v.a ? v.b : v.a] + 1);
      x = from + (to - from) * e;
      y = baseY + Math.sin(e * Math.PI) * (i === v.a ? -36 : 36);
    }
    const lift = v.phase === 'peek' && i === v.petAt ? 1 : v.phase === 'cover' && i === v.petAt ? 1 - v.pt / 0.45 : v.phase === 'reveal' && (i === v.picked || i === v.petAt) ? Math.min(1, v.pt * 4) : 0;
    return { x, y: y - lift * bw * 0.75 };
  };
  const pick = (i: number) => {
    const m = model();
    if (m.phase !== 'pick') return;
    m.picked = i;
    m.ok = i === m.petAt;
    if (m.ok) m.score += 10;
    else m.lives -= 1;
    m.phase = 'reveal';
    m.pt = 0;
  };
  const pet0 = gap * (v.slots[v.petAt] + 1);
  const psize = bw * 0.95;
  const showPet = v.phase === 'peek' || v.phase === 'cover' || v.phase === 'reveal';
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#F6E7CF' }} testID="game-hide">
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Path d={`M 0 ${baseY + bw * 0.55} H ${w} V ${h} H 0 Z`} fill="#D9B98C" stroke={INK} strokeWidth={3} />
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', top: 14, alignSelf: 'center' }}>
        <Txt v="label" testID="hide-hint">{t(v.phase === 'pick' ? 'pg.mg.hide.where' : v.phase === 'reveal' ? (v.ok ? 'pg.mg.hide.found' : 'pg.mg.hide.miss') : 'pg.mg.hide.watch', { name: pet.name })}</Txt>
      </View>
      {showPet ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: pet0 - psize / 2, top: baseY - psize * 0.3 }}>
          <GamePet pet={pet} mood={v.phase === 'reveal' ? (v.ok ? 'happy' : 'hide') : 'hide'} size={psize} />
        </View>
      ) : null}
      {v.slots.map((_, i) => {
        const p = pos(i);
        return (
          <Pressable key={i} onPress={() => pick(i)} disabled={v.phase !== 'pick'} testID={`basket-${i}`} accessibilityRole="button" accessibilityLabel={t('pg.mg.hide.basket', { n: i + 1 })}
            style={{ position: 'absolute', left: p.x - bw / 2, top: p.y - bw * 0.2, zIndex: v.phase === 'shuffle' && i === v.a ? 2 : 1 }}>
            <Basket w={bw} color={COLORS[i % COLORS.length]} />
          </Pressable>
        );
      })}
    </View>
  );
}
