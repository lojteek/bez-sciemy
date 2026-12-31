// 1. Łapanie przekąsek: palcem prowadzisz zwierzaka po trawie, łapie spadające jedzenie. Kamyk albo kasztan
// i każda upuszczona przekąska zabierają serce. Co 10 punktów jedzenie spada szybciej i częściej, a złych
// rzeczy przybywa. Złota kostka jest warta 3 punkty.
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { FoodArt } from '../FoodArt';
import { INK } from '../palette';
import { Bad, Star } from './art';
import { GamePet, type Mood } from './GamePet';
import { clamp, rng, TouchArea, useSim, type GameProps, type TouchH } from './kit';

const GOOD = ['kibble', 'chicken', 'salmon', 'apple', 'strawberry', 'carrot', 'cheese_cube', 'bone_biscuit', 'shrimp', 'cat_treat'];
type Item = { id: number; x: number; y: number; vy: number; kind: string; spin: number };

export function Snack({ w, h, seed, pet, onScore, onLevel, onLives, onEnd, on }: GameProps) {
  const ground = h - 46;
  const petSize = Math.min(130, w * 0.32);
  const make = () => ({
    r: rng(seed),
    x: w / 2,
    target: w / 2,
    items: [] as Item[],
    next: 0.6,
    n: 0,
    t: 0,
    score: 0,
    lives: 3,
    level: 1,
    mood: 'idle' as Mood,
    moodT: 0,
    over: false,
    face: 1 as 1 | -1,
  });
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      m.t += dt;
      const dx = m.target - m.x;
      m.x += clamp(dx, -900 * dt, 900 * dt);
      if (Math.abs(dx) > 4) m.face = dx > 0 ? 1 : -1;
      m.next -= dt;
      const speed = 150 + m.level * 34;
      if (m.next <= 0) {
        const badP = Math.min(0.42, 0.08 + m.level * 0.05);
        const roll = m.r.next();
        const kind = roll < badP ? m.r.pick(['rock', 'burr']) : roll > 0.95 ? 'gold' : m.r.pick(GOOD);
        m.items.push({ id: m.n++, x: m.r.range(28, w - 28), y: -40, vy: speed * m.r.range(0.85, 1.2), kind, spin: m.r.range(-90, 90) });
        m.next = Math.max(0.42, 1.15 - m.level * 0.08) * m.r.range(0.7, 1.2);
      }
      const mouthY = ground - petSize * 0.62;
      for (const it of m.items) it.y += it.vy * dt;
      m.items = m.items.filter((it) => {
        const caught = it.y > mouthY - 18 && it.y < mouthY + 30 && Math.abs(it.x - m.x) < petSize * 0.36;
        if (caught) {
          if (it.kind === 'rock' || it.kind === 'burr') {
            m.lives -= 1;
            m.mood = 'sad';
          } else {
            m.score += it.kind === 'gold' ? 3 : 1;
            m.mood = it.kind === 'gold' ? 'happy' : 'eat';
          }
          m.moodT = 0.45;
          return false;
        }
        if (it.y > ground + 10) {
          if (it.kind !== 'rock' && it.kind !== 'burr') {
            m.lives -= 1;
            m.mood = 'sad';
            m.moodT = 0.45;
          }
          return false;
        }
        return true;
      });
      m.moodT -= dt;
      if (m.moodT <= 0) m.mood = 'idle';
      const lvl = 1 + Math.floor(m.score / 10);
      if (lvl !== m.level) {
        m.level = lvl;
        onLevel(lvl);
      }
      onScore(m.score);
      onLives?.(m.lives);
      if (m.lives <= 0) {
        m.over = true;
        onEnd(m.score);
      }
    },
    (m) => ({ x: m.x, items: m.items.map((i) => ({ ...i })), lives: m.lives, mood: m.mood, face: m.face, t: m.t }),
    on,
  );
  const touch: TouchH = {
    onDown: (x) => (model().target = clamp(x, petSize * 0.3, w - petSize * 0.3)),
    onMove: (x) => (model().target = clamp(x, petSize * 0.3, w - petSize * 0.3)),
  };
  return (
    <TouchArea {...touch} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#CFEAF7' }} testID="game-snack">
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Path d={`M 0 ${ground - 30} Q ${w * 0.3} ${ground - 70} ${w * 0.6} ${ground - 36} T ${w} ${ground - 44} V ${h} H 0 Z`} fill="#BFE0A4" />
        <Rect x={-4} y={ground} width={w + 8} height={h - ground + 4} fill="#8CC56A" stroke={INK} strokeWidth={3} />
      </Svg>
      {v.items.map((it) => (
        <View key={it.id} style={{ position: 'absolute', left: it.x - 21, top: it.y - 21, transform: [{ rotate: `${(it.spin * v.t) % 360}deg` }] }} testID={`snack-${it.kind}`}>
          {it.kind === 'rock' || it.kind === 'burr' ? <Bad kind={it.kind} size={42} /> : it.kind === 'gold' ? <Star size={42} /> : <FoodArt id={it.kind} size={42} />}
        </View>
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', left: v.x - petSize / 2, top: ground - petSize * 0.92, transform: [{ scaleX: v.face }] }} testID="snack-pet">
        <GamePet pet={pet} mood={v.mood} size={petSize} />
      </View>
    </TouchArea>
  );
}
