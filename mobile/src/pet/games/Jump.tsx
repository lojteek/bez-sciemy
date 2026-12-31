// 2. Skoki po platformach: zwierzak sam odbija się od desek, palcem (przytrzymaj lewą albo prawą stronę albo
// przeciągnij) kierujesz go w bok. Wyżej deski są rzadsze, potem ruchome, kruche, a sprężyny wybijają wysoko.
// Wynik to metry wysokości. Spadnięcie poniżej ekranu kończy grę.
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { Cloud, Ledge } from './art';
import { GamePet, type Mood } from './GamePet';
import { rng, TouchArea, useSim, type GameProps, type TouchH } from './kit';

const G = 1900;
const BOUNCE = 960;
const SPRING = 1520;
const PX_M = 50; // pikseli na metr
type Plat = { id: number; x: number; y: number; w: number; kind: 'plank' | 'move' | 'crumb' | 'spring'; vx: number; gone: boolean };

export function Jump({ w, h, seed, pet, onScore, onLevel, onEnd, on }: GameProps) {
  const size = Math.min(92, w * 0.22);
  const make = () => {
    const r = rng(seed);
    const plats: Plat[] = [{ id: 0, x: w / 2 - 50, y: 40, w: 100, kind: 'plank', vx: 0, gone: false }];
    const m = { r, plats, n: 1, top: 40, x: w / 2, y: 60, vy: BOUNCE, cam: 0, best: 0, dir: 0, drag: null as number | null, over: false, level: 1, mood: 'jump' as Mood, face: 1 as 1 | -1, clouds: [0, 1, 2, 3].map((i) => ({ x: r.range(0, w - 90), y: 160 + i * 260 })) };
    while (m.top < h * 2) spawn(m);
    return m;
  };
  type M = ReturnType<typeof make>;
  function spawn(m: M) {
    const meters = m.top / PX_M;
    const gap = Math.min(190, 70 + meters * 0.9) * m.r.range(0.75, 1.05);
    m.top += gap;
    const roll = m.r.next();
    const kind: Plat['kind'] = meters > 30 && roll < 0.08 ? 'spring' : meters > 60 && roll < 0.3 ? 'crumb' : meters > 20 && roll < 0.55 ? 'move' : 'plank';
    const pw = Math.max(62, 108 - meters * 0.25);
    m.plats.push({ id: m.n++, x: m.r.range(8, w - pw - 8), y: m.top, w: pw, kind, vx: kind === 'move' ? m.r.pick([-1, 1]) * Math.min(160, 60 + meters) : 0, gone: false });
  }
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      const want = m.drag != null ? Math.max(-1, Math.min(1, (m.drag - m.x) / 60)) : m.dir;
      m.x += want * 420 * dt;
      if (want) m.face = want > 0 ? 1 : -1;
      if (m.x < -size / 2) m.x += w + size; // przejście przez krawędź na drugą stronę
      if (m.x > w + size / 2) m.x -= w + size;
      const prevY = m.y;
      m.vy -= G * dt;
      m.y += m.vy * dt;
      for (const p of m.plats) {
        if (p.vx) {
          p.x += p.vx * dt;
          if (p.x < 4 || p.x + p.w > w - 4) p.vx = -p.vx;
        }
        if (!p.gone && m.vy < 0 && prevY >= p.y && m.y <= p.y && m.x > p.x - 14 && m.x < p.x + p.w + 14) {
          m.y = p.y;
          m.vy = p.kind === 'spring' ? SPRING : BOUNCE;
          if (p.kind === 'crumb') p.gone = true;
          m.mood = p.kind === 'spring' ? 'happy' : 'jump';
        }
      }
      if (m.vy < -300) m.mood = 'look';
      m.cam = Math.max(m.cam, m.y - h * 0.45);
      while (m.top < m.cam + h * 1.6) spawn(m);
      m.plats = m.plats.filter((p) => p.y > m.cam - 60);
      for (const c of m.clouds) if (c.y < m.cam - 80) c.y += 1040;
      const meters = Math.floor(Math.max(0, m.y - 60) / PX_M);
      if (meters > m.best) m.best = meters;
      onScore(m.best);
      const lvl = 1 + Math.floor(m.best / 25);
      if (lvl !== m.level) {
        m.level = lvl;
        onLevel(lvl);
      }
      if (m.y < m.cam - size) {
        m.over = true;
        onEnd(m.best);
      }
    },
    (m) => ({ x: m.x, y: m.y, cam: m.cam, plats: m.plats.map((p) => ({ ...p })), mood: m.mood, face: m.face, clouds: m.clouds.map((c) => ({ ...c })) }),
    on,
  );
  const sy = (y: number) => h - (y - v.cam); // świat rośnie w górę, ekran w dół
  const touch: TouchH = {
    onDown: (x) => {
      model().drag = x;
    },
    onMove: (x) => {
      model().drag = x;
    },
    onUp: () => {
      model().drag = null;
    },
  };
  const sky = Math.min(1, v.cam / 6000);
  return (
    <TouchArea {...touch} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: sky > 0.5 ? '#AFC6F2' : '#CFEAF7' }} testID="game-jump">
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Rect x={0} y={0} width={w} height={h} fill="#7E8FD9" opacity={sky * 0.6} />
      </Svg>
      {v.clouds.map((c, i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', left: c.x, top: h - (c.y - v.cam * 0.6) }}>
          <Cloud w={90} opacity={0.8} />
        </View>
      ))}
      {v.plats.map((p) =>
        p.gone ? null : (
          <View key={p.id} pointerEvents="none" style={{ position: 'absolute', left: p.x, top: sy(p.y) - (p.kind === 'spring' ? 14 : 0) }} testID={`ledge-${p.kind}`}>
            <Ledge w={p.w} kind={p.kind} />
          </View>
        ),
      )}
      <View pointerEvents="none" style={{ position: 'absolute', left: v.x - size / 2, top: sy(v.y) - size * 0.9, transform: [{ scaleX: v.face }] }} testID="jump-pet">
        <GamePet pet={pet} mood={v.mood} size={size} />
      </View>
    </TouchArea>
  );
}
