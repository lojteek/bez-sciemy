// 3. Bieg przez przeszkody: zwierzak biegnie sam, stuknięcie = skok (w powietrzu można raz dobić). Kartony,
// kałuże i płotki zabierają serce, monety w łukach dają punkty. Bieg z czasem przyspiesza, a przeszkody
// stoją gęściej i parami. Wynik: metry biegu / 2 + 5 za monetę.
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { C } from '@/ui/theme';

import { INK } from '../palette';
import { Coin, Cloud, Hurdle } from './art';
import { GamePet } from './GamePet';
import { rng, TouchArea, useSim, type GameProps, type TouchH } from './kit';

type Ob = { id: number; x: number; w: number; h: number; kind: 'box' | 'puddle' | 'fence' };
type Co = { id: number; x: number; y: number };

export function Runner({ w, h, seed, pet, onScore, onLevel, onLives, onEnd, on }: GameProps) {
  const ground = h - 60;
  const size = Math.min(110, h * 0.3);
  const px = w * 0.24;
  const make = () => ({ r: rng(seed), dist: 0, speed: 270, y: 0, vy: 0, jumps: 0, obs: [] as Ob[], coins: [] as Co[], n: 0, next: 1.2, got: 0, lives: 3, hurt: 0, level: 1, over: false, t: 0 });
  const score = (m: { dist: number; got: number }) => Math.floor(m.dist / 100) + m.got * 5;
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      m.t += dt;
      m.speed = Math.min(620, 270 + m.t * 7);
      const dx = m.speed * dt;
      m.dist += dx;
      m.vy -= 2300 * dt;
      m.y = Math.max(0, m.y + m.vy * dt);
      if (m.y === 0) {
        m.vy = 0;
        m.jumps = 0;
      }
      m.next -= dt;
      if (m.next <= 0) {
        const kind = m.r.pick(['box', 'puddle', 'fence'] as const);
        const ob: Ob = { id: m.n++, x: w + 40, kind, w: kind === 'puddle' ? 70 : kind === 'fence' ? 34 : 44, h: kind === 'puddle' ? 18 : kind === 'fence' ? 58 : 44 };
        m.obs.push(ob);
        if (m.level >= 3 && m.r.next() < 0.3) m.obs.push({ ...ob, id: m.n++, x: ob.x + ob.w + 120 }); // para przeszkód
        if (m.r.next() < 0.6) for (let i = 0; i < 4; i++) m.coins.push({ id: m.n++, x: ob.x - 30 + i * 34, y: 110 + Math.sin((i / 3) * Math.PI) * 50 });
        m.next = Math.max(0.75, 1.8 - m.level * 0.16) * m.r.range(0.8, 1.3);
      }
      for (const o of m.obs) o.x -= dx;
      for (const c of m.coins) c.x -= dx;
      m.obs = m.obs.filter((o) => o.x > -100);
      m.hurt = Math.max(0, m.hurt - dt);
      for (const o of m.obs) {
        const hitX = o.x < px + size * 0.28 && o.x + o.w > px - size * 0.22;
        if (hitX && m.y < o.h - 6 && m.hurt <= 0) {
          m.lives -= 1;
          m.hurt = 1.2;
        }
      }
      m.coins = m.coins.filter((c) => {
        if (Math.abs(c.x - px) < 30 && Math.abs(c.y - (m.y + size * 0.45)) < 44) {
          m.got += 1;
          return false;
        }
        return c.x > -40;
      });
      const lvl = 1 + Math.floor(m.t / 20);
      if (lvl !== m.level) {
        m.level = lvl;
        onLevel(lvl);
      }
      onScore(score(m));
      onLives?.(m.lives);
      if (m.lives <= 0) {
        m.over = true;
        onEnd(score(m));
      }
    },
    (m) => ({ dist: m.dist, y: m.y, obs: m.obs.map((o) => ({ ...o })), coins: m.coins.map((c) => ({ ...c })), hurt: m.hurt, t: m.t }),
    on,
  );
  const touch: TouchH = {
    onDown: () => {
      const m = model();
      if (m.jumps < 2) {
        m.vy = m.jumps ? 760 : 900;
        m.jumps += 1;
      }
    },
  };
  const gait = (v.dist / 120) % 1;
  const off = -(v.dist % 60);
  return (
    <TouchArea {...touch} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#FCE9C4' }} testID="game-runner">
      <View pointerEvents="none" style={{ position: 'absolute', left: w - ((v.dist * 0.15) % (w + 120)), top: 30 }}>
        <Cloud w={100} />
      </View>
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Path d={`M ${-((v.dist * 0.3) % 400)} ${ground - 20} q 100 -90 200 0 t 200 0 t 200 0 t 200 0 V ${ground} H ${-((v.dist * 0.3) % 400)} Z`} fill="#F2C98F" />
        <Rect x={-4} y={ground} width={w + 8} height={h - ground + 4} fill={C.butter} stroke={INK} strokeWidth={3} />
        {Array.from({ length: Math.ceil(w / 60) + 2 }, (_, i) => (
          <Path key={i} d={`M ${off + i * 60} ${ground + 18} h 26`} stroke="#E0C35E" strokeWidth={4} strokeLinecap="round" />
        ))}
      </Svg>
      {v.coins.map((c) => (
        <View key={c.id} pointerEvents="none" style={{ position: 'absolute', left: c.x - 14, top: ground - c.y - 14 }}>
          <Coin size={28} />
        </View>
      ))}
      {v.obs.map((o) => (
        <View key={o.id} pointerEvents="none" style={{ position: 'absolute', left: o.x, top: ground - o.h + (o.kind === 'puddle' ? o.h * 0.6 : 0) }} testID={`hurdle-${o.kind}`}>
          <Hurdle kind={o.kind} w={o.w} h={o.h} />
        </View>
      ))}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: px - size / 2, top: ground - size * 0.86 - v.y, opacity: v.hurt > 0 && Math.floor(v.t * 10) % 2 ? 0.35 : 1 }}
        testID="runner-pet"
      >
        <GamePet pet={pet} mood="run" gait={v.y > 0 ? 0.25 : Math.round(gait * 12) / 12} size={size} />
      </View>
    </TouchArea>
  );
}
