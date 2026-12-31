// Otwarta lodówka: spiżarnia (co macie, dokupienie za wspólne monety) i gotowanie przy kuchence:
// wybór przepisu → przeciągnięcie składników do garnka → mieszanie kółkami palcem → danie trafia do spiżarni.
// Składniki znikają dopiero po zakończonym gotowaniu (serwer).
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Btn, Txt, errText, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { petLive } from '../together';
import { buy, cook, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { FoodArt } from '../FoodArt';
import { NeedIcon } from '../icons';
import { INK } from '../palette';

type Tab = 'pantry' | 'cook';
const KINDS = ['meat', 'fish', 'bone', 'snack', 'dairy', 'fruit', 'veg', 'grain', 'meal'];

export function Fridge({ g, tab, onTab, onClose, brain }: { g: PetGame; tab: Tab; onTab: (t: Tab) => void; onClose: () => void; brain: PetBrain }) {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#14141488' }}>
      <Pressable style={{ flex: 0.12 }} onPress={onClose} accessibilityLabel={t('common.close')} />
      <View style={{ flex: 0.88, backgroundColor: '#EAF4F8', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 3.4, borderColor: INK, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', padding: 12, gap: 8, alignItems: 'center' }}>
          {(['pantry', 'cook'] as const).map((k) => (
            <Pressable key={k} onPress={() => onTab(k)} testID={`fridge-tab-${k}`} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
              style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 3, borderColor: INK, backgroundColor: tab === k ? C.ink : C.white }}>
              <Txt v="label" color={tab === k ? C.white : C.ink}>{t(k === 'pantry' ? 'pg.pantry' : 'pg.cooking')}</Txt>
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <NeedIcon k="coin" />
            <Txt v="title" testID="fridge-coins">{g.coins}</Txt>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} style={{ padding: 8 }} testID="fridge-close">
            <Txt v="title">✕</Txt>
          </Pressable>
        </View>
        {tab === 'pantry' ? <Pantry g={g} /> : <Cooking g={g} brain={brain} onDone={() => onTab('pantry')} />}
      </View>
    </View>
  );
}

function Pantry({ g }: { g: PetGame }) {
  const [busy, setBusy] = useState<string | null>(null);
  const doBuy = async (id: string) => {
    setBusy(id);
    try {
      await buy(id, 1);
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(null);
    }
  };
  const lvl = g.pet_level.level;
  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 14, paddingBottom: 40 }}>
      <Txt v="small" color={C.muted}>{t('pg.free_hint')}</Txt>
      {KINDS.map((kind) => {
        const ids = Object.keys(g.foods).filter((k) => g.foods[k].kind === kind && g.foods[k].price > 0);
        if (!ids.length) return null;
        return (
          <View key={kind} style={{ gap: 8 }}>
            <Txt v="kicker" color={C.muted}>{t(`pg.kind.${kind}` as Key)}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {ids.map((id) => {
                const m = g.foods[id];
                const locked = lvl < m.level;
                const have = g.pantry[id] ?? 0;
                return (
                  <View key={id} style={{ width: '31%', backgroundColor: C.white, borderRadius: 16, borderWidth: 2.6, borderColor: INK, padding: 6, alignItems: 'center', gap: 2, opacity: locked ? 0.55 : 1 }}>
                    <FoodArt id={id} size={44} />
                    <Txt v="small" center numberOfLines={1}>{t(`food.${id}` as Key)}</Txt>
                    <Txt v="small" color={C.muted}>{t('pg.have', { n: have })}</Txt>
                    {locked ? (
                      <Txt v="small" color={C.muted}>{t('pg.from_level', { n: m.level })}</Txt>
                    ) : (
                      <Pressable onPress={() => void doBuy(id)} disabled={busy === id || g.coins < m.price} testID={`buy-${id}`} accessibilityRole="button" accessibilityLabel={t('pg.buy_for', { n: m.price })}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: g.coins < m.price ? '#EEE' : C.butter, borderWidth: 2, borderColor: INK }}>
                        <NeedIcon k="coin" size={14} />
                        <Txt v="small">{m.price}</Txt>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

function Cooking({ g, brain, onDone }: { g: PetGame; brain: PetBrain; onDone: () => void }) {
  const [recipe, setRecipe] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, number>>({});
  const [stir, setStir] = useState(0); // 0..1 (dwa pełne obroty)
  const [busy, setBusy] = useState(false);
  const locked = g.pet_level.level < g.cook_level;
  if (locked) {
    return (
      <View style={{ padding: 20, gap: 12, alignItems: 'center' }}>
        <Pot fill={0} stir={0} />
        <Txt v="title" center>{t('pg.cook_locked', { n: g.cook_level })}</Txt>
        <Txt center color={C.muted}>{t('pg.cook_locked_sub')}</Txt>
      </View>
    );
  }
  if (!recipe) {
    return (
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {Object.entries(g.recipes).map(([id, ing]) => {
          const ok = Object.entries(ing).every(([k, n]) => g.free_food.includes(k) || (g.pantry[k] ?? 0) >= n);
          return (
            <Pressable key={id} onPress={() => (setRecipe(id), setAdded({}), setStir(0))} testID={`recipe-${id}`} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.white, borderRadius: 18, borderWidth: 2.6, borderColor: INK, padding: 10, opacity: ok ? 1 : 0.6 }}>
              <FoodArt id={id} size={52} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt v="title">{t(`food.${id}` as Key)}</Txt>
                <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                  {Object.entries(ing).map(([k, n]) => (
                    <View key={k} style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <FoodArt id={k} size={24} />
                      <Txt v="small" color={(g.pantry[k] ?? 0) >= n ? C.ink : C.tomato}>×{n}</Txt>
                    </View>
                  ))}
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  }
  const need = g.recipes[recipe];
  const left = Object.entries(need).flatMap(([k, n]) => Array.from({ length: n - (added[k] ?? 0) }, () => k));
  const total = Object.values(need).reduce((a, b) => a + b, 0);
  const filled = (total - left.length) / total;
  const finish = async () => {
    setBusy(true);
    try {
      await cook(recipe);
      toast(t('pg.cooked', { dish: t(`food.${recipe}` as Key) }));
      brain.play(g.species === 'dog' ? 'wag' : 'slow_blink');
      setRecipe(null);
      onDone();
    } catch (e) {
      toast((e as ApiError).code === 'missing_ingredients' ? t('pg.missing') : errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, padding: 12, gap: 10, alignItems: 'center' }}>
      <Txt v="title">{t(`food.${recipe}` as Key)}</Txt>
      <Txt v="small" color={C.muted} center>{left.length ? t('pg.cook_drag') : stir < 1 ? t('pg.cook_stir') : t('pg.cook_ready')}</Txt>
      <StirPot fill={filled} stir={stir} enabled={!left.length && stir < 1} onStir={(v) => { petLive.act('cook'); setStir(v); }} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {Object.entries(need).map(([k, n]) =>
          Array.from({ length: n - (added[k] ?? 0) }, (_, i) => {
            const have = g.free_food.includes(k) || (g.pantry[k] ?? 0) - (added[k] ?? 0) > 0;
            return <Ingredient key={k + i} id={k} have={have} onDrop={() => setAdded((a) => ({ ...a, [k]: (a[k] ?? 0) + 1 }))} />;
          }),
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn small kind="outline" label={t('common.back')} onPress={() => setRecipe(null)} />
        {stir >= 1 ? <Btn small label={t('pg.serve')} busy={busy} onPress={() => void finish()} testID="cook-finish" /> : null}
      </View>
    </View>
  );
}

function Ingredient({ id, have, onDrop }: { id: string; have: boolean; onDrop: () => void }) {
  const [off, setOff] = useState({ x: 0, y: 0 });
  const cb = useRef(onDrop);
  useEffect(() => {
    cb.current = onDrop;
  });
  // Handlery gestów czytają ref wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => have,
      onPanResponderMove: (_, gs) => setOff({ x: gs.dx, y: gs.dy }),
      onPanResponderRelease: (_, gs) => {
        setOff({ x: 0, y: 0 });
        if (gs.dy < -90) cb.current(); // wrzucone do garnka (garnek jest nad składnikami)
      },
      onPanResponderTerminate: () => setOff({ x: 0, y: 0 }),
    }),
  );
  return (
    <View {...pan.panHandlers} testID={`ing-${id}`} style={{ transform: [{ translateX: off.x }, { translateY: off.y }], opacity: have ? 1 : 0.35, backgroundColor: C.white, borderRadius: 14, borderWidth: 2.4, borderColor: INK, padding: 4 }}>
      <FoodArt id={id} size={46} />
    </View>
  );
}

function StirPot({ fill, stir, enabled, onStir }: { fill: number; stir: number; enabled: boolean; onStir: (v: number) => void }) {
  const st = useRef({ a: 0, total: 0, cx: 110, cy: 90 });
  const cb = useRef({ enabled, onStir, stir });
  useEffect(() => {
    cb.current = { enabled, onStir, stir };
  });
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => cb.current.enabled,
      onMoveShouldSetPanResponder: () => cb.current.enabled,
      onPanResponderGrant: (e) => {
        st.current.a = Math.atan2(e.nativeEvent.locationY - st.current.cy, e.nativeEvent.locationX - st.current.cx);
      },
      onPanResponderMove: (e) => {
        const a = Math.atan2(e.nativeEvent.locationY - st.current.cy, e.nativeEvent.locationX - st.current.cx);
        let d = a - st.current.a;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        st.current.a = a;
        st.current.total += Math.abs(d);
        cb.current.onStir(Math.min(1, st.current.total / (Math.PI * 4))); // dwa pełne obroty
      },
    }),
  );
  return (
    <View {...pan.panHandlers} testID="cook-pot" accessibilityLabel={t('pg.cook_stir')}>
      <Pot fill={fill} stir={stir} />
    </View>
  );
}

function Pot({ fill, stir }: { fill: number; stir: number }) {
  return (
    <Svg width={220} height={170} viewBox="0 0 220 170">
      <Ellipse cx={110} cy={160} rx={86} ry={8} fill={INK} opacity={0.12} />
      <Path d="M 26 62 L 194 62 L 184 148 Q 110 166 36 148 Z" fill="#FF402D" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      <Rect x={6} y={70} width={22} height={12} rx={6} fill="#3A3633" stroke={INK} strokeWidth={3.4} />
      <Rect x={192} y={70} width={22} height={12} rx={6} fill="#3A3633" stroke={INK} strokeWidth={3.4} />
      <Ellipse cx={110} cy={62} rx={84} ry={16} fill={fill > 0 ? '#E9A15B' : '#5C1E14'} stroke={INK} strokeWidth={4} />
      {fill > 0 ? <Ellipse cx={110} cy={62} rx={84 * fill} ry={14 * fill} fill="#F3C27F" opacity={0.8} /> : null}
      {stir > 0 ? <Path d={`M 110 62 m -${40 * stir} 0 a ${40 * stir} ${9 * stir} 0 1 0 ${80 * stir} 0`} stroke="#FFFFFF" strokeWidth={3} fill="none" opacity={0.7} /> : null}
      <Path d={`M ${110 + Math.cos(stir * 12) * 36} ${60 + Math.sin(stir * 12) * 8} L ${150 + Math.cos(stir * 12) * 20} 8`} stroke="#C98A4B" strokeWidth={8} strokeLinecap="round" />
      {stir >= 1 ? [80, 110, 140].map((x) => <Path key={x} d={`M ${x} 40 q -6 -10 0 -20 q 6 -10 0 -20`} stroke={INK} strokeWidth={3} fill="none" opacity={0.4} strokeLinecap="round" />) : null}
      <Circle cx={110} cy={110} r={0} />
    </Svg>
  );
}
