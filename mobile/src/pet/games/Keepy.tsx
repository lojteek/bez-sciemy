// 9. Piłka: stuknij spadającą piłkę, żeby ją podbić — stuknięcie z boku posyła ją w drugą stronę. Piłka
// odbija się od ścian, zwierzak pod spodem śledzi ją wzrokiem. Co 5 podbić rośnie grawitacja, piłka maleje,
// a od 3. poziomu wieje wiatr. Upadek na trawę kończy grę.
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { t } from '@/i18n';
import { Txt } from '@/ui/kit';

import { INK } from '../palette';
import { ToyArt } from '../rooms/ToyArt';
import { GamePet, type Mood } from './GamePet';
import { rng, TouchArea, useSim, type GameProps, type TouchH } from './kit';

export function Keepy({ w, h, seed, pet, onScore, onLevel, onEnd, on }: GameProps) {
  const ground = h - 40;
  const psize = Math.min(130, w * 0.32);
  const make = () => ({ r: rng(seed), x: w / 2, y: h * 0.3, vx: 0, vy: 0, rot: 0, score: 0, level: 1, wind: 0, over: false, mood: 'look' as Mood, moodT: 0, petX: w / 2 });
  const rad = (lvl: number) => Math.max(24, 38 - lvl * 2.5);
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      const r = rad(m.level);
      m.vy += (900 + m.level * 140) * dt;
      m.vx += m.wind * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.rot += m.vx * dt * 2;
      if (m.x < r) {
        m.x = r;
        m.vx = Math.abs(m.vx) * 0.8;
      }
      if (m.x > w - r) {
        m.x = w - r;
        m.vx = -Math.abs(m.vx) * 0.8;
      }
      if (m.y < r) {
        m.y = r;
        m.vy = Math.abs(m.vy) * 0.5;
      }
      m.petX += (m.x - m.petX) * Math.min(1, dt * 3);
      m.moodT -= dt;
      if (m.moodT <= 0) m.mood = 'look';
      if (m.y > ground - r) {
        m.over = true;
        m.mood = 'sad';
        onEnd(m.score);
      }
    },
    (m) => ({ x: m.x, y: m.y, rot: m.rot, r: rad(m.level), mood: m.mood, petX: m.petX, wind: m.wind }),
    on,
  );
  const touch: TouchH = {
    onDown: (x, y) => {
      const m = model();
      const r = rad(m.level);
      if (m.over || Math.hypot(x - m.x, y - m.y) > r + 34) return; // trzeba trafić w piłkę (z małym zapasem)
      if (m.vy < -150) return; // piłka już leci w górę: liczy się tylko podbicie spadającej
      m.vy = -(820 + m.level * 60);
      m.vx = Math.max(-380, Math.min(380, (m.x - x) * 9 + m.r.range(-40, 40)));
      m.score += 1;
      m.mood = 'happy';
      m.moodT = 0.4;
      const lvl = 1 + Math.floor(m.score / 5);
      if (lvl !== m.level) {
        m.level = lvl;
        m.wind = lvl >= 3 ? m.r.pick([-1, 1]) * Math.min(220, (lvl - 2) * 60) : 0;
        onLevel(lvl);
      }
      onScore(m.score);
    },
  };
  return (
    <TouchArea {...touch} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#D7EEDB' }} testID="game-keepy">
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Rect x={-4} y={ground} width={w + 8} height={60} fill="#8CC56A" stroke={INK} strokeWidth={3} />
      </Svg>
      {v.wind ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }} testID="keepy-wind">
          <Svg width={40} height={20} viewBox="0 0 40 20">
            <Path d={v.wind > 0 ? 'M 2 6 H 30 Q 36 6 34 2 M 2 14 H 26 Q 32 14 30 18' : 'M 38 6 H 10 Q 4 6 6 2 M 38 14 H 14 Q 8 14 10 18'} stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
          </Svg>
          <Txt v="small">{t('pg.mg.keepy.wind')}</Txt>
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', left: v.petX - psize / 2, top: ground - psize * 0.86 }}>
        <GamePet pet={pet} mood={v.mood} size={psize} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: v.x - v.r, top: v.y - v.r, transform: [{ rotate: `${v.rot}deg` }] }} testID="keepy-ball">
        <ToyArt id="ball" size={v.r * 2} />
      </View>
    </TouchArea>
  );
}
