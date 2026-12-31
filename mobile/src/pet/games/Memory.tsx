// 4. Memory: odkrywaj karty po dwie i szukaj par. Para +10, każda kolejna para z rzędu +5 więcej.
// Ułożona plansza daje +15 s i następną, większą (6 → 8 → 10 par). Gra trwa, dopóki starcza czasu.
// Wspólnie na dwóch telefonach: ta sama plansza (ziarno od serwera), ruchy na zmianę — pomyłka oddaje ruch.
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { t } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import { FoodArt } from '../FoodArt';
import { INK } from '../palette';
import { ToyArt, type ToyId } from '../rooms/ToyArt';
import { rng, useSim, type GameProps } from './kit';

const ARTS = ['f:apple', 't:ball', 'f:carrot', 't:yarn', 'f:salmon', 't:plush', 'f:strawberry', 't:feather', 'f:cheese_cube', 't:frisbee', 'f:chicken', 't:balloon'];
const TIME = 75;
const pairsOf = (board: number) => [6, 8, 10][Math.min(2, board)];

function Face({ art, size }: { art: string; size: number }) {
  const [k, id] = art.split(':');
  return k === 'f' ? <FoodArt id={id} size={size} /> : <ToyArt id={id as ToyId} size={size} />;
}

function Back({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Rect x={4} y={4} width={32} height={32} rx={8} fill={C.lavender} />
      <Path d="M 12 22 Q 14 15 20 16 Q 26 15 28 22 Q 26 27 20 27 Q 14 27 12 22 Z" fill={C.white} stroke={INK} strokeWidth={2.2} />
      <Path d="M 17 21 a 1.6 1.6 0 1 0 0.1 0 M 23 21 a 1.6 1.6 0 1 0 0.1 0" stroke={INK} strokeWidth={2.4} />
    </Svg>
  );
}

export function Memory({ w, h, seed, onScore, onLevel, onEnd, on, coop }: GameProps) {
  const make = () => {
    const r = rng(seed);
    return { r, board: 0, cards: deal(r, 0), open: [] as number[], back: 0, t: 0, extra: 0, score: 0, streak: 0, over: false, mine: coop ? coop.mineFirst : true, seq: 0 };
  };
  type M = ReturnType<typeof make>;
  function deal(r: ReturnType<typeof rng>, board: number) {
    const arts = r.shuffle(ARTS).slice(0, pairsOf(board));
    return r.shuffle([...arts, ...arts]).map((art) => ({ art, done: false, up: false }));
  }
  const [v, model] = useSim(
    make,
    (m, dt) => {
      if (m.over) return;
      m.t += dt;
      if (m.back > 0) {
        m.back -= dt;
        if (m.back <= 0) {
          for (const i of m.open) m.cards[i].up = false;
          m.open = [];
          if (coop) m.mine = !m.mine; // pomyłka oddaje ruch
        }
      }
      onScore(m.score);
      if (m.t >= TIME + m.extra) {
        m.over = true;
        onEnd(m.score);
      }
    },
    (m) => ({ cards: m.cards.map((c) => ({ ...c })), left: Math.max(0, Math.ceil(TIME + m.extra - m.t)), mine: m.mine, board: m.board, streak: m.streak }),
    on,
  );
  const flip = (m: M, i: number) => {
    const c = m.cards[i];
    if (!c || c.up || c.done || m.open.length >= 2 || m.back > 0 || m.over) return false;
    c.up = true;
    m.open.push(i);
    if (m.open.length === 2) {
      const [a, b] = m.open;
      if (m.cards[a].art === m.cards[b].art) {
        m.cards[a].done = m.cards[b].done = true;
        m.score += 10 + m.streak * 5;
        m.streak += 1;
        m.open = [];
        if (m.cards.every((x) => x.done)) {
          m.board += 1;
          m.extra += 15;
          m.cards = deal(m.r, m.board);
          onLevel(m.board + 1);
        }
      } else {
        m.streak = 0;
        m.back = 0.8;
      }
    }
    return true;
  };
  const tap = (i: number) => {
    const m = model();
    if (!m.mine) return;
    if (flip(m, i) && coop) coop.send('flip', { i }, ++m.seq);
  };
  // ruchy drugiej osoby: te same karty z tej samej planszy
  useEffect(() => {
    if (!coop) return;
    return coop.on((act, data) => {
      const m = model();
      if (act === 'flip' && !m.mine && typeof data.i === 'number') flip(m, data.i);
      if (act === 'leave') m.mine = true; // druga osoba wyszła: grasz dalej sam
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coop?.run]);
  const n = v.cards.length;
  const cols = n <= 12 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const cell = Math.min((w - 24) / cols, (h - 70) / rows) - 8;
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#F4ECFB', alignItems: 'center' }} testID="game-memory">
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 10, marginBottom: 6 }}>
        <Txt v="label" testID="memory-turn" color={v.mine ? C.ink : C.muted}>
          {coop ? (v.mine ? t('pg.mg.turn.you') : t('pg.mg.turn.partner', { name: coop.partner })) : v.streak > 1 ? t('pg.mg.memory.streak', { n: v.streak }) : t('pg.mg.memory.find')}
        </Txt>
        <Txt v="small" color={C.muted} testID="memory-time">{v.left} s</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: cols * (cell + 8), justifyContent: 'center' }}>
        {v.cards.map((c, i) => (
          <Pressable key={`${v.board}-${i}`} onPress={() => tap(i)} disabled={!v.mine || c.up || c.done} testID={`card-${i}`} accessibilityRole="button" accessibilityLabel={c.up || c.done ? c.art.split(':')[1] : t('pg.mg.memory.card', { n: i + 1 })}
            style={{ width: cell, height: cell, margin: 4, borderRadius: 14, borderWidth: 3, borderColor: INK, backgroundColor: c.done ? '#E6F4DA' : c.up ? C.white : C.lavender, alignItems: 'center', justifyContent: 'center', opacity: c.done ? 0.65 : 1 }}>
            {c.up || c.done ? <Face art={c.art} size={cell * 0.72} /> : <Back size={cell * 0.7} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
