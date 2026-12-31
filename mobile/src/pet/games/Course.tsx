// 8. Tor przeszkód: przeprowadź zwierzaka palcem po krętej ścieżce od startu do flagi, zbierając gwiazdki.
// Zejście z toru albo zderzenie z toczącą się piłką cofa do ostatniej chorągiewki i zabiera serce.
// Każdy kolejny tor jest węższy i bardziej kręty, a piłek przybywa. Gwiazdka +1, meta +5.
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { t } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import { INK } from '../palette';
import { ToyArt } from '../rooms/ToyArt';
import { Star } from './art';
import { GamePet, type Mood } from './GamePet';
import { rng, TouchArea, useSim, type GameProps, type TouchH, type Rng } from './kit';

type P = { x: number; y: number };
const SPEED = 320; // zwierzak idzie za palcem najwyżej tak szybko (px/s)

function track(r: Rng, w: number, h: number, level: number) {
  const n = 7 + Math.min(5, level);
  const pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const y = h - 50 - (i / n) * (h - 100);
    const amp = Math.min(w * 0.36, 60 + level * 18);
    pts.push({ x: i === 0 || i === n ? w / 2 : w / 2 + r.range(-amp, amp), y });
  }
  // wygładzenie (podział Chaikina), żeby ścieżka była łagodna
  let p = pts;
  for (let k = 0; k < 2; k++) {
    const q: P[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      q.push({ x: p[i].x * 0.75 + p[i + 1].x * 0.25, y: p[i].y * 0.75 + p[i + 1].y * 0.25 });
      q.push({ x: p[i].x * 0.25 + p[i + 1].x * 0.75, y: p[i].y * 0.25 + p[i + 1].y * 0.75 });
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

function nearest(path: P[], x: number, y: number) {
  let best = { d: Infinity, i: 0 };
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const tt = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(a.x + dx * tt - x, a.y + dy * tt - y);
    if (d < best.d) best = { d, i: i + tt };
  }
  return best;
}

export function Course({ w, h, seed, pet, onScore, onLevel, onLives, onEnd, on }: GameProps) {
  const make = () => {
    const r = rng(seed);
    const m = { r, level: 1, path: [] as P[], width: 70, stars: [] as (P & { got: boolean })[], checks: [] as number[], check: 0, x: 0, y: 0, tx: 0, ty: 0, drag: false, balls: [] as { x: number; y: number; vx: number; row: number }[], score: 0, lives: 3, over: false, mood: 'idle' as Mood, moodT: 0, hurt: 0, done: 0 };
    build(m);
    return m;
  };
  type M = ReturnType<typeof make>;
  function build(m: M) {
    m.path = track(m.r, w, h, m.level);
    m.width = Math.max(34, 76 - m.level * 6);
    m.stars = m.path.filter((_, i) => i % 3 === 2 && i < m.path.length - 3).map((p) => ({ ...p, got: false }));
    m.checks = [0, Math.floor(m.path.length / 2)];
    m.check = 0;
    [m.x, m.y] = [m.path[0].x, m.path[0].y];
    [m.tx, m.ty] = [m.x, m.y];
    m.balls = Array.from({ length: Math.max(0, m.level - 1) }, (_) => ({ x: m.r.range(0, w), y: 0, vx: m.r.pick([-1, 1]) * m.r.range(90, 140 + m.level * 10), row: m.r.range(0.25, 0.75) }));
    for (const b of m.balls) b.y = h * b.row;
  }
  const fall = (m: M) => {
    m.lives -= 1;
    m.hurt = 0.8;
    m.drag = false;
    m.mood = 'sad';
    m.moodT = 0.6;
    const c = m.path[m.checks[m.check]];
    [m.x, m.y, m.tx, m.ty] = [c.x, c.y, c.x, c.y];
  };
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      m.hurt = Math.max(0, m.hurt - dt);
      m.moodT -= dt;
      if (m.moodT <= 0) m.mood = m.drag ? 'happy' : 'idle';
      for (const b of m.balls) {
        b.x += b.vx * dt;
        if (b.x < 14 || b.x > w - 14) b.vx = -b.vx;
      }
      if (m.done > 0) {
        m.done -= dt;
        if (m.done <= 0) {
          m.level += 1;
          onLevel(m.level);
          build(m);
        }
        return;
      }
      if (m.drag && m.hurt <= 0) {
        const dx = m.tx - m.x;
        const dy = m.ty - m.y;
        const d = Math.hypot(dx, dy);
        const s = Math.min(d, SPEED * dt);
        if (d > 0.5) [m.x, m.y] = [m.x + (dx / d) * s, m.y + (dy / d) * s];
        const near = nearest(m.path, m.x, m.y);
        if (near.d > m.width / 2) fall(m);
        else {
          for (let i = m.checks.length - 1; i > m.check; i--) if (near.i >= m.checks[i]) m.check = i;
          for (const st of m.stars) if (!st.got && Math.hypot(st.x - m.x, st.y - m.y) < 26) [st.got, m.score] = [true, m.score + 1];
          const end = m.path[m.path.length - 1];
          if (Math.hypot(end.x - m.x, end.y - m.y) < 30) {
            m.score += 5;
            m.done = 1.1;
            m.drag = false;
            m.mood = 'happy';
            m.moodT = 1.1;
          }
        }
      }
      if (m.hurt <= 0) for (const b of m.balls) if (Math.hypot(b.x - m.x, b.y - m.y) < 30) fall(m);
      onScore(m.score);
      onLives?.(m.lives);
      if (m.lives <= 0) {
        m.over = true;
        onEnd(m.score);
      }
    },
    (m) => ({ path: m.path, width: m.width, stars: m.stars.map((s) => ({ ...s })), x: m.x, y: m.y, balls: m.balls.map((b) => ({ ...b })), mood: m.mood, hurt: m.hurt, checks: m.checks, check: m.check, done: m.done, drag: m.drag }),
    on,
  );
  const touch: TouchH = {
    onDown: (x, y) => {
      const m = model();
      if (Math.hypot(x - m.x, y - m.y) < 60) [m.drag, m.tx, m.ty] = [true, x, y]; // trzeba złapać zwierzaka
    },
    onMove: (x, y) => {
      const m = model();
      if (m.drag) [m.tx, m.ty] = [x, y];
    },
    onUp: () => {
      model().drag = false;
    },
  };
  const d = v.path.map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const end = v.path[v.path.length - 1];
  const psize = 66;
  return (
    <TouchArea {...touch} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#9FD18A' }} testID="game-course">
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Path d={d} stroke={INK} strokeWidth={v.width + 6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Path d={d} stroke="#F3DFB4" strokeWidth={v.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <Path d={d} stroke="#E2C58E" strokeWidth={3} strokeDasharray="10 14" fill="none" />
        {v.checks.slice(1).map((ci, i) => {
          const p = v.path[ci];
          return (
            <Path key={i} d={`M ${p.x + v.width / 2 + 6} ${p.y} v -30 l 16 6 l -16 6`} stroke={INK} strokeWidth={3} fill={i < v.check ? C.tomato : C.white} strokeLinejoin="round" />
          );
        })}
        <Rect x={end.x - 18} y={end.y - 18} width={36} height={36} rx={6} fill={C.white} stroke={INK} strokeWidth={3} />
        <Path d={`M ${end.x - 18} ${end.y - 6} h 36 M ${end.x - 18} ${end.y + 6} h 36 M ${end.x - 6} ${end.y - 18} v 36 M ${end.x + 6} ${end.y - 18} v 36`} stroke={INK} strokeWidth={2} />
        {v.drag ? <Circle cx={v.x} cy={v.y} r={34} fill="none" stroke={C.tomato} strokeWidth={3} strokeDasharray="6 6" /> : null}
      </Svg>
      {v.stars.map((s, i) =>
        s.got ? null : (
          <View key={i} pointerEvents="none" style={{ position: 'absolute', left: s.x - 13, top: s.y - 13 }} testID="course-star">
            <Star size={26} />
          </View>
        ),
      )}
      {v.balls.map((b, i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', left: b.x - 16, top: b.y - 16, transform: [{ rotate: `${b.x * 3}deg` }] }} testID="course-ball">
          <ToyArt id="ball" size={32} />
        </View>
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', left: v.x - psize / 2, top: v.y - psize * 0.75, opacity: v.hurt > 0 ? 0.5 : 1 }} testID="course-pet">
        <GamePet pet={pet} mood={v.mood} size={psize} />
      </View>
      {v.done > 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: h * 0.4, alignSelf: 'center', backgroundColor: C.butter, borderWidth: 3, borderColor: INK, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Txt v="title">{t('pg.mg.course.done')}</Txt>
        </View>
      ) : null}
    </TouchArea>
  );
}
