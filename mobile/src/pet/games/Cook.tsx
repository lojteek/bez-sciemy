// 7. Gotowanie na czas: zwierzak zamawia danie — składniki w podanej kolejności. Stukasz je na blacie, a one
// lądują w misce. Zły składnik wysypuje miskę, a czas biegnie dalej. Gotowe danie: punkt za każdy składnik
// i do 2 za szybkość. Spóźnione zamówienie zabiera serce. Im dalej, tym dłuższe przepisy i mniej czasu.
import { Pressable, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';

import { t } from '@/i18n';
import { C } from '@/ui/theme';

import { FoodArt } from '../FoodArt';
import { INK } from '../palette';
import { GamePet, type Mood } from './GamePet';
import { rng, useSim, type GameProps } from './kit';

const ING = ['rice', 'chicken', 'carrot', 'broccoli', 'salmon', 'green_beans', 'cheese_cube', 'apple'];

export function Cook({ w, h, seed, pet, onScore, onLevel, onLives, onEnd, on }: GameProps) {
  const make = () => ({ r: rng(seed), order: [] as string[], got: 0, time: 0, limit: 1, n: 0, score: 0, lives: 3, level: 1, over: false, mood: 'idle' as Mood, moodT: 0, spill: 0, bowl: [] as string[], served: 0 });
  type M = ReturnType<typeof make>;
  const newOrder = (m: M) => {
    const len = Math.min(5, 2 + Math.floor(m.n / 3));
    m.order = Array.from({ length: len }, () => m.r.pick(ING));
    m.got = 0;
    m.bowl = [];
    m.limit = Math.max(2.4, 2.2 + len * 1.6 - m.n * 0.12);
    m.time = m.limit;
    m.n += 1;
  };
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      if (!m.order.length) newOrder(m);
      m.time -= dt;
      m.spill = Math.max(0, m.spill - dt);
      m.served = Math.max(0, m.served - dt);
      m.moodT -= dt;
      if (m.moodT <= 0) m.mood = 'look';
      if (m.time <= 0) {
        m.lives -= 1;
        m.mood = 'sad';
        m.moodT = 0.6;
        if (m.lives <= 0) {
          m.over = true;
          onEnd(m.score);
          return;
        }
        newOrder(m);
      }
      const lvl = 1 + Math.floor((m.n - 1) / 3);
      if (lvl !== m.level) {
        m.level = lvl;
        onLevel(lvl);
      }
      onScore(m.score);
      onLives?.(m.lives);
    },
    (m) => ({ order: [...m.order], got: m.got, frac: m.limit ? Math.max(0, m.time / m.limit) : 1, mood: m.mood, spill: m.spill, bowl: [...m.bowl], served: m.served }),
    on,
  );
  const add = (id: string) => {
    const m = model();
    if (m.over || !m.order.length) return;
    if (m.order[m.got] === id) {
      m.got += 1;
      m.bowl.push(id);
      if (m.got >= m.order.length) {
        m.score += m.order.length + Math.round(2 * Math.max(0, m.time / m.limit));
        m.mood = 'eat';
        m.moodT = 0.7;
        m.served = 0.6;
        newOrder(m);
      }
    } else {
      m.got = 0;
      m.bowl = [];
      m.spill = 0.5;
      m.mood = 'sad';
      m.moodT = 0.4;
    }
  };
  const cell = Math.min(76, (w - 40) / 4);
  const bowlW = Math.min(170, w * 0.42);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#FFF1DC' }} testID="game-cook">
      {/* zamówienie */}
      <View style={{ margin: 12, padding: 10, borderRadius: 16, borderWidth: 3, borderColor: INK, backgroundColor: C.white, gap: 8 }} testID="cook-order" accessibilityLabel={t('pg.mg.cook.order')}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          {v.order.map((id, i) => (
            <View key={i} testID={`order-${i}-${id}`} style={{ opacity: i < v.got ? 0.3 : 1, borderRadius: 12, borderWidth: i === v.got ? 2.6 : 0, borderColor: C.tomato, padding: 2 }}>
              <FoodArt id={id} size={40} />
            </View>
          ))}
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#EDE6D6', overflow: 'hidden' }}>
          <View style={{ height: 8, width: `${v.frac * 100}%`, backgroundColor: v.frac < 0.3 ? C.tomato : INK }} />
        </View>
      </View>
      {/* miska i zwierzak */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', flexDirection: 'row', paddingHorizontal: 16, gap: 8 }}>
        <View pointerEvents="none" style={{ marginBottom: -6 }}>
          <GamePet pet={pet} mood={v.mood} size={Math.min(130, w * 0.32)} />
        </View>
        <View pointerEvents="none" style={{ width: bowlW, height: bowlW * 0.6, marginBottom: 10, transform: [{ rotate: v.spill ? `${Math.sin(v.spill * 40) * 8}deg` : '0deg' }, { scale: v.served ? 1 + v.served * 0.3 : 1 }] }} testID="cook-bowl">
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' }}>
            {v.bowl.map((id, i) => (
              <View key={i} style={{ marginHorizontal: -6 }}>
                <FoodArt id={id} size={38} />
              </View>
            ))}
          </View>
          <Svg width={bowlW} height={bowlW * 0.6} viewBox="0 0 170 100" style={{ position: 'absolute' }}>
            <Path d="M 6 40 Q 10 96 85 96 Q 160 96 164 40 Z" fill={C.tomato} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
            <Ellipse cx={85} cy={40} rx={79} ry={10} fill="#FFB3A8" stroke={INK} strokeWidth={4} />
          </Svg>
        </View>
      </View>
      {/* blat ze składnikami */}
      <View style={{ backgroundColor: '#E8C9A0', borderTopWidth: 3, borderColor: INK, paddingVertical: 12, paddingHorizontal: 12, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        <Svg width={w} height={8} style={{ position: 'absolute', top: 0 }}>
          <Rect x={0} y={0} width={w} height={4} fill="#D3AE7E" />
        </Svg>
        {ING.map((id) => (
          <Pressable key={id} onPress={() => add(id)} testID={`ing-${id}`} accessibilityRole="button" accessibilityLabel={t(`pg.mg.ing.${id}` as 'pg.mg.ing.rice')}
            style={({ pressed }) => ({ width: cell, height: cell, borderRadius: 16, borderWidth: 3, borderColor: INK, backgroundColor: pressed ? C.butter : C.white, alignItems: 'center', justifyContent: 'center' })}>
            <FoodArt id={id} size={cell * 0.7} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
