// 10. Wspólna wieża: klocek kołysze się nad wieżą — stuknij, żeby go upuścić. Część, która wystaje, odpada,
// więc kolejne klocki są węższe; idealne trafienie zostawia pełną szerokość. Co 5 klocków kołysanie
// przyspiesza. Pudło kończy grę. Wynik: liczba klocków. Zwierzak siedzi na szczycie.
// Wspólnie na dwóch telefonach: klocki na zmianę; wysyłamy tylko miejsce zrzutu, wieżę liczą oba telefony.
import { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { t } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import { INK } from '../palette';
import { GamePet, type Mood } from './GamePet';
import { TouchArea, useSim, type GameProps } from './kit';

const BH = 34;
const COLORS = [C.tomato, C.butter, C.lavender, C.powder, '#9CCB8A', '#8EC5E8'];
type Block = { x: number; w: number };

export function Tower({ w, h, pet, onScore, onLevel, onEnd, on, coop }: GameProps) {
  const base = Math.min(200, w * 0.5);
  const make = () => ({ stack: [{ x: (w - base) / 2, w: base }] as Block[], swing: 0, dir: 1, cam: 0, over: false, mine: coop ? coop.mineFirst : true, perfect: 0, mood: 'idle' as Mood, moodT: 0, level: 1, fall: null as null | (Block & { y: number; vy: number }) });
  type M = ReturnType<typeof make>;
  const speed = (n: number) => 150 + Math.floor(n / 5) * 45;
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      const top = m.stack[m.stack.length - 1];
      m.swing += m.dir * speed(m.stack.length) * dt;
      if (m.swing < 0 || m.swing + top.w > w) {
        m.dir = -m.dir;
        m.swing = Math.max(0, Math.min(w - top.w, m.swing));
      }
      const wantCam = Math.max(0, m.stack.length * BH - h * 0.5);
      m.cam += (wantCam - m.cam) * Math.min(1, dt * 4);
      if (m.fall) {
        m.fall.vy += 1600 * dt;
        m.fall.y -= m.fall.vy * dt;
        if (m.fall.y < -h) m.fall = null;
      }
      m.moodT -= dt;
      m.perfect = Math.max(0, m.perfect - dt);
      if (m.moodT <= 0) m.mood = 'idle';
    },
    (m) => ({ stack: m.stack.map((b) => ({ ...b })), swing: m.swing, cam: m.cam, mine: m.mine, mood: m.mood, perfect: m.perfect, fall: m.fall ? { ...m.fall } : null, over: m.over }),
    on,
  );
  const place = (m: M, x: number) => {
    const top = m.stack[m.stack.length - 1];
    const lo = Math.max(x, top.x);
    const hi = Math.min(x + top.w, top.x + top.w);
    if (hi - lo <= 2) {
      m.fall = { x, w: top.w, y: m.stack.length * BH, vy: 0 };
      m.over = true;
      m.mood = 'sad';
      onEnd(m.stack.length - 1);
      return;
    }
    const exact = Math.abs(x - top.x) < 6;
    if (exact) {
      m.stack.push({ x: top.x, w: top.w });
      m.perfect = 0.6;
      m.mood = 'happy';
    } else {
      m.stack.push({ x: lo, w: hi - lo });
      const cutX = x < top.x ? x : hi;
      m.fall = { x: cutX, w: top.w - (hi - lo), y: m.stack.length * BH, vy: 0 };
      m.mood = 'jump';
    }
    m.moodT = 0.5;
    m.swing = m.stack.length % 2 ? 0 : w - m.stack[m.stack.length - 1].w;
    m.dir = m.stack.length % 2 ? 1 : -1;
    const n = m.stack.length - 1;
    onScore(n);
    const lvl = 1 + Math.floor(n / 5);
    if (lvl !== m.level) {
      m.level = lvl;
      onLevel(lvl);
    }
    if (coop) m.mine = !m.mine;
  };
  const drop = () => {
    const m = model();
    if (m.over || !m.mine) return;
    const x = Math.round(m.swing * 10) / 10;
    const n = m.stack.length;
    place(m, x);
    coop?.send('drop', { x: x / w }, n); // w proporcji szerokości: telefony mają różne ekrany
  };
  useEffect(() => {
    if (!coop) return;
    return coop.on((act, data, n) => {
      const m = model();
      if (act === 'drop' && !m.mine && typeof data.x === 'number' && n === m.stack.length) place(m, data.x * w);
      if (act === 'leave') m.mine = true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coop?.run]);
  const sy = (i: number) => h - 30 - (i + 1) * BH + v.cam;
  const top = v.stack[v.stack.length - 1];
  const psize = Math.min(86, top.w * 0.9);
  return (
    <TouchArea onDown={drop} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#DDEFF8' }} testID="game-tower" label={t('pg.mg.tower.drop')}>
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Rect x={-4} y={h - 30 + v.cam} width={w + 8} height={60} fill="#8CC56A" stroke={INK} strokeWidth={3} />
        {v.stack.map((b, i) => (
          <Rect key={i} x={b.x} y={sy(i)} width={b.w} height={BH - 2} rx={6} fill={COLORS[i % COLORS.length]} stroke={INK} strokeWidth={3} />
        ))}
        {v.fall ? <Rect x={v.fall.x} y={h - 30 - v.fall.y + v.cam} width={v.fall.w} height={BH - 2} rx={6} fill={COLORS[v.stack.length % COLORS.length]} stroke={INK} strokeWidth={3} opacity={0.8} /> : null}
        {!v.over ? <Rect x={v.swing} y={Math.min(84, sy(v.stack.length) - 60)} width={top.w} height={BH - 2} rx={6} fill={COLORS[v.stack.length % COLORS.length]} stroke={INK} strokeWidth={3} opacity={v.mine ? 1 : 0.45} /> : null}
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', left: top.x + top.w / 2 - psize / 2, top: sy(v.stack.length - 1) - psize * 0.86 }}>
        <GamePet pet={pet} mood={v.mood} size={psize} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', top: 12, alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: C.white }}>
        <Txt v="label" testID="tower-turn" color={v.perfect ? C.tomato : C.ink}>
          {v.perfect ? t('pg.mg.tower.perfect') : coop ? (v.mine ? t('pg.mg.turn.you') : t('pg.mg.turn.partner', { name: coop.partner })) : t('pg.mg.tower.tap')}
        </Txt>
      </View>
    </TouchArea>
  );
}
