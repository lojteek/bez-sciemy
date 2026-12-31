// 5. Łapanie baniek: z dołu lecą bańki z jedzeniem albo zabawkami. U góry widać, które przebijać — co kilka
// sekund zadanie się zmienia. Dobra bańka +1, zła zabiera serce. 60 sekund; bańki lecą coraz szybciej
// i gęściej, a od 3. poziomu falują na boki.
import { View } from 'react-native';
import Svg, { Circle, Ellipse } from 'react-native-svg';

import { t } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import { FoodArt } from '../FoodArt';
import { INK } from '../palette';
import { ToyArt, type ToyId } from '../rooms/ToyArt';
import { GamePet, type Mood } from './GamePet';
import { rng, TouchArea, useSim, type GameProps } from './kit';

const FOOD = ['apple', 'strawberry', 'carrot', 'chicken', 'salmon', 'cheese_cube', 'kibble'];
const TOY: ToyId[] = ['ball', 'yarn', 'plush', 'frisbee', 'feather'];
const TIME = 60;
type B = { id: number; x: number; y: number; r: number; vy: number; kind: 'food' | 'toy'; art: string; ph: number; pop: number };

export function Bubbles({ w, h, seed, pet, onScore, onLevel, onLives, onEnd, on }: GameProps) {
  const make = () => ({ r: rng(seed), bs: [] as B[], n: 0, next: 0.3, t: 0, want: 'food' as 'food' | 'toy', swap: 9, score: 0, lives: 3, level: 1, over: false, mood: 'idle' as Mood, moodT: 0, flash: 0 });
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      m.t += dt;
      m.next -= dt;
      if (m.next <= 0) {
        const kind = m.r.next() < 0.5 ? 'food' : 'toy';
        const r = m.r.range(30, 40);
        m.bs.push({ id: m.n++, x: m.r.range(r + 6, w - r - 6), y: h + r, r, vy: (70 + m.level * 22) * m.r.range(0.85, 1.25), kind, art: kind === 'food' ? m.r.pick(FOOD) : m.r.pick(TOY), ph: m.r.range(0, 6), pop: 0 });
        m.next = Math.max(0.28, 0.85 - m.level * 0.08);
      }
      for (const b of m.bs) {
        if (b.pop) b.pop += dt;
        else {
          b.y -= b.vy * dt;
          if (m.level >= 3) b.x += Math.sin(m.t * 2 + b.ph) * 30 * dt;
        }
      }
      m.bs = m.bs.filter((b) => b.y > -b.r * 2 && b.pop < 0.25);
      m.swap -= dt;
      if (m.swap <= 0) {
        m.want = m.want === 'food' ? 'toy' : 'food';
        m.swap = Math.max(4.5, 9 - m.level);
        m.flash = 0.6;
      }
      m.flash = Math.max(0, m.flash - dt);
      m.moodT -= dt;
      if (m.moodT <= 0) m.mood = 'look';
      const lvl = 1 + Math.floor(m.t / 12);
      if (lvl !== m.level) {
        m.level = lvl;
        onLevel(lvl);
      }
      onScore(m.score);
      onLives?.(m.lives);
      if (m.lives <= 0 || m.t >= TIME) {
        m.over = true;
        onEnd(m.score);
      }
    },
    (m) => ({ bs: m.bs.map((b) => ({ ...b })), want: m.want, left: Math.max(0, Math.ceil(TIME - m.t)), mood: m.mood, flash: m.flash }),
    on,
  );
  // stuknięcie przebija najbliższą bańkę pod palcem (bańki są w ruchu, więc liczy się miejsce dotyku)
  const pop = (x: number, y: number) => {
    const m = model();
    const b = m.bs.filter((q) => !q.pop && Math.hypot(q.x - x, q.y - y) < q.r + 8).sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y))[0];
    if (!b || m.over) return;
    b.pop = 0.001;
    if (b.kind === m.want) {
      m.score += 1;
      m.mood = 'happy';
    } else {
      m.lives -= 1;
      m.mood = 'sad';
    }
    m.moodT = 0.5;
  };
  const psize = Math.min(120, w * 0.3);
  return (
    <TouchArea onDown={pop} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#E4F3FB' }} testID="game-bubbles" label={t(v.want === 'food' ? 'pg.mg.bubbles.food' : 'pg.mg.bubbles.toy')}>
      <View pointerEvents="none" style={{ position: 'absolute', bottom: -psize * 0.12, left: w / 2 - psize / 2 }}>
        <GamePet pet={pet} mood={v.mood} size={psize} />
      </View>
      {v.bs.map((b) => (
        <View key={b.id} pointerEvents="none" testID={`bubble-${b.kind}`}
          style={{ position: 'absolute', left: b.x - b.r, top: b.y - b.r, width: b.r * 2, height: b.r * 2, alignItems: 'center', justifyContent: 'center', opacity: b.pop ? 1 - b.pop * 4 : 1, transform: [{ scale: b.pop ? 1 + b.pop * 3 : 1 }] }}>
          <Svg width={b.r * 2} height={b.r * 2} style={{ position: 'absolute' }}>
            <Circle cx={b.r} cy={b.r} r={b.r - 2} fill="#FFFFFF" fillOpacity={0.5} stroke={INK} strokeWidth={2.6} />
            <Ellipse cx={b.r * 0.62} cy={b.r * 0.55} rx={b.r * 0.22} ry={b.r * 0.12} fill="#FFFFFF" />
          </Svg>
          {b.pop ? null : b.kind === 'food' ? <FoodArt id={b.art} size={b.r * 1.2} /> : <ToyArt id={b.art as ToyId} size={b.r * 1.2} />}
        </View>
      ))}
      <View pointerEvents="none" testID="bubbles-want"
        style={{ position: 'absolute', top: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: v.flash ? C.butter : C.white }}>
        <Txt v="label">{t(v.want === 'food' ? 'pg.mg.bubbles.food' : 'pg.mg.bubbles.toy')}</Txt>
        {v.want === 'food' ? <FoodArt id="apple" size={26} /> : <ToyArt id="ball" size={26} />}
        <Txt v="small" color={C.muted}>{v.left} s</Txt>
      </View>
    </TouchArea>
  );
}
