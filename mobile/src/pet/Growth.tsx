// Rozwój zwierzaka: pięć etapów z ich wyglądem (ten sam zwierzak w każdym wieku), opisem i sztuczkami,
// które odblokowują; oraz uroczyste wejście w nowy etap (raz na urządzenie, po zmianie etapu na serwerze).
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { t, type Key } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import type { PetGame } from './api';
import { INK } from './palette';
import { PetRig } from './PetRig';
import { BASE_POSE, STAGE_LEVEL, STAGES, stageOf, type Pose, type Stage } from './types';

const ND = Platform.OS !== 'web';
const SIT: Pose = { ...BASE_POSE, smile: 0.7 };
const JOY: Pose = { ...BASE_POSE, lidHappy: 1, smile: 1, mouth: 0.5, blush: 0.8 };

export const stageName = (g: Pick<PetGame, 'species'>, s: Stage) => t(`pg.stage.${g.species ?? 'dog'}.${s}` as Key);

/** Sztuczki, które odblokowuje dany etap (wymagany poziom w jego przedziale). */
function tricksOf(g: PetGame, s: Stage) {
  return Object.entries(g.trick_list ?? {}).filter(([, lv]) => stageOf(lv) === s).sort((a, b) => a[1] - b[1]).map(([id]) => id);
}

function Chips({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {ids.map((id) => (
        <View key={id} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1.6, borderColor: INK, backgroundColor: C.butter }}>
          <Txt v="small" style={{ fontSize: 11 }}>{t(`pg.trick.${id}` as Key)}</Txt>
        </View>
      ))}
    </View>
  );
}

export function GrowthSheet({ g, onClose }: { g: PetGame; onClose: () => void }) {
  const cur = STAGES.indexOf(g.stage);
  const lvl = g.pet_level.level;
  return (
    <View testID="pet-growth" style={{ position: 'absolute', left: 10, right: 10, top: 8, bottom: 8, borderRadius: 22, borderWidth: 3, borderColor: INK, backgroundColor: C.cream, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt v="title" style={{ flex: 1 }} numberOfLines={1}>{t('pg.grow.title', { pet: g.name })}</Txt>
        <Pressable onPress={onClose} testID="growth-close" accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={12}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M 5 5 L 19 19 M 19 5 L 5 19" stroke={INK} strokeWidth={3} strokeLinecap="round" /></Svg>
        </Pressable>
      </View>
      {g.rested ? (
        <View testID="growth-rested" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 2, borderColor: INK, backgroundColor: C.butter }}>
          <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M 15 3 A 9 9 0 1 0 21 15 A 7 7 0 0 1 15 3 Z" fill={INK} /></Svg>
          <Txt v="small" style={{ flex: 1, fontSize: 12 }}>{t('pg.grow.rested', { pet: g.name, n: g.rested })}</Txt>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
        {STAGES.map((s, i) => {
          const done = i < cur;
          const now = i === cur;
          const next = STAGES[i + 1];
          const span = next ? STAGE_LEVEL[next] - STAGE_LEVEL[s] : 1;
          const prog = now ? (next ? Math.min(1, (lvl - STAGE_LEVEL[s] + g.pet_level.progress) / span) : 1) : done ? 1 : 0;
          return (
            <View key={s} testID={`growth-stage-${s}`} accessibilityState={{ selected: now }}
              style={{ flexDirection: 'row', gap: 10, padding: 10, borderRadius: 16, borderWidth: now ? 3 : 2, borderColor: now ? INK : '#E3D9C2', backgroundColor: now ? '#FFF6D8' : C.white }}>
              <View style={{ width: 86, height: 86, opacity: i > cur ? 0.32 : 1 }}>
                <PetRig species={g.species!} stage={s} look={g.look} outfit={now ? g.outfit : undefined} pose={SIT} size={86} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                  <Txt v="label">{stageName(g, s)}</Txt>
                  <Txt v="small" color={C.muted} style={{ fontSize: 11 }}>{now ? t('pg.grow.now') : i > cur ? t('pg.grow.from', { n: STAGE_LEVEL[s] }) : ''}</Txt>
                </View>
                <Txt v="small" color={i > cur ? C.muted : C.ink} style={{ fontSize: 12 }}>{t(`pg.grow.d.${s}` as Key)}</Txt>
                <Chips ids={tricksOf(g, s)} />
                {now ? (
                  <View style={{ gap: 3 }}>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: '#E6DFCF', overflow: 'hidden' }}>
                      <View style={{ width: `${prog * 100}%`, height: 6, backgroundColor: C.tomato }} />
                    </View>
                    <Txt v="small" color={C.muted} style={{ fontSize: 11 }} testID="growth-next">{next ? t('pg.grow.next', { n: STAGE_LEVEL[next] - lvl }) : t('pg.grow.last')}</Txt>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Wejście w nowy etap: poprzednia postać kurczy się i znika w błysku, nowa rośnie — bez przycisków w świecie gry poza „Super!”. */
export function GrowUp({ g, from, onDone }: { g: PetGame; from: Stage; onDone: () => void }) {
  const [k] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(k, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.cubic), useNativeDriver: ND }).start();
  }, [k]);
  const oldO = k.interpolate({ inputRange: [0, 0.35, 0.5], outputRange: [1, 1, 0] });
  const oldS = k.interpolate({ inputRange: [0, 0.35, 0.5], outputRange: [1, 1.06, 0.7] });
  const newO = k.interpolate({ inputRange: [0, 0.45, 0.6], outputRange: [0, 0, 1] });
  const newS = k.interpolate({ inputRange: [0.45, 0.75, 1], outputRange: [0.7, 1.08, 1], extrapolate: 'clamp' });
  const burst = k.interpolate({ inputRange: [0.35, 0.5, 0.85], outputRange: [0, 1, 0], extrapolate: 'clamp' });
  const burstS = k.interpolate({ inputRange: [0.35, 0.85], outputRange: [0.4, 1.5], extrapolate: 'clamp' });
  const text = k.interpolate({ inputRange: [0.6, 0.85], outputRange: [0, 1], extrapolate: 'clamp' });
  const tricks = tricksOf(g, g.stage);
  const S = 230;
  return (
    <View testID="grow-up" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(251,246,236,0.97)', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }}>
      <View style={{ width: S, height: S }}>
        <Animated.View style={{ position: 'absolute', opacity: oldO, transform: [{ scale: oldS }] }}>
          <PetRig species={g.species!} stage={from} look={g.look} outfit={g.outfit} pose={SIT} size={S} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: S, height: S, opacity: burst, transform: [{ scale: burstS }] }}>
          <Svg width={S} height={S} viewBox="0 0 100 100">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const a = (i / 8) * Math.PI * 2;
              const x = 50 + Math.cos(a) * 34;
              const y = 52 + Math.sin(a) * 34;
              return <Path key={i} d={`M ${x} ${y - 6} L ${x + 1.8} ${y - 1.8} L ${x + 6} ${y} L ${x + 1.8} ${y + 1.8} L ${x} ${y + 6} L ${x - 1.8} ${y + 1.8} L ${x - 6} ${y} L ${x - 1.8} ${y - 1.8} Z`} fill={i % 2 ? C.butter : '#FF9E8A'} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />;
            })}
          </Svg>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', opacity: newO, transform: [{ scale: newS }] }}>
          <PetRig species={g.species!} stage={g.stage} look={g.look} outfit={g.outfit} pose={JOY} size={S} />
        </Animated.View>
      </View>
      <Animated.View style={{ opacity: text, alignItems: 'center', gap: 8, maxWidth: 340 }}>
        <Txt v="small" color={C.muted}>{t('pg.grow.up', { pet: g.name })}</Txt>
        <Txt v="h2" style={{ textAlign: 'center' }} testID="grow-stage">{stageName(g, g.stage)}</Txt>
        <Txt v="body" style={{ textAlign: 'center' }}>{t(`pg.grow.d.${g.stage}` as Key)}</Txt>
        {tricks.length ? (
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Txt v="label" style={{ fontSize: 13 }}>{t('pg.grow.tricks')}</Txt>
            <Chips ids={tricks} />
          </View>
        ) : null}
        <Pressable onPress={onDone} testID="grow-ok" accessibilityRole="button" style={{ marginTop: 8, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 999, borderWidth: 3, borderColor: INK, backgroundColor: C.tomato }}>
          <Txt v="label" color={C.white}>{t('pg.grow.ok')}</Txt>
        </Pressable>
      </Animated.View>
    </View>
  );
}
