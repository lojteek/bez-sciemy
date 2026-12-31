// Niespodzianka od zwierzaka: prezent w salonie. Odpakowuje się go, ciągnąc wstążkę palcem w górę
// (wieczko unosi się razem z palcem). Zawartość i jednorazową nagrodę wyznacza serwer.
import * as Haptics from 'expo-haptics';
import { sfx } from '../sfx';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { openSurprise, type Gift, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { FoodArt } from '../FoodArt';
import { INK } from '../palette';

const PULL = 90; // tyle trzeba pociągnąć wstążkę w górę

export function Surprise({ g, brain, x, y }: { g: PetGame; brain: PetBrain; x: number; y: number }) {
  const [lift] = useState(() => new Animated.Value(0));
  const [gift, setGift] = useState<Gift | null | undefined>(undefined);
  const busy = useRef(false);
  const open = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await openSurprise();
      setGift(r.gift ?? null);
      if (!r.gift) toast(t('pg.sur.taken'));
      brain.play(g.species === 'dog' ? 'hop' : 'slow_blink');
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      sfx('surprise');
    } catch (e) {
      busy.current = false;
      Animated.spring(lift, { toValue: 0, useNativeDriver: false }).start();
      toast((e as ApiError).offline ? t('pg.offline') : t('common.error'));
    }
  };
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  // Handlery gestu czytają ref wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gs) => lift.setValue(Math.max(0, Math.min(PULL * 1.2, -gs.dy))),
      onPanResponderRelease: (_, gs) => {
        if (-gs.dy >= PULL) void openRef.current();
        else Animated.spring(lift, { toValue: 0, useNativeDriver: false }).start();
      },
    }),
  );
  if (gift !== undefined) {
    return (
      <Pressable onPress={() => setGift(undefined)} testID="surprise-result" accessibilityRole="button" style={{ position: 'absolute', left: 20, right: 20, top: y - 210, alignItems: 'center' }}>
        <View style={{ backgroundColor: C.white, borderRadius: 22, borderWidth: 3, borderColor: INK, padding: 14, alignItems: 'center', gap: 6 }}>
          <Txt v="title">{t('pg.sur.title', { name: g.name })}</Txt>
          {gift?.food ? <FoodArt id={gift.food} size={54} /> : null}
          <Txt v="body">{!gift ? t('pg.sur.taken') : gift.coins ? t('pg.sur.coins', { n: gift.coins }) : t('pg.sur.food', { food: t(`food.${gift.food}` as Key), n: gift.n ?? 1 })}</Txt>
        </View>
      </Pressable>
    );
  }
  if (g.surprise?.opened) return null; // otwarty (tu albo na drugim telefonie) i karta zamknięta
  const lidY = lift.interpolate({ inputRange: [0, PULL], outputRange: [0, -PULL * 0.7], extrapolate: 'clamp' });
  return (
    <View style={{ position: 'absolute', left: x - 40, top: y - 86, width: 80, height: 100 }} {...pan.panHandlers} testID="surprise-gift" accessibilityRole="button" accessibilityLabel={t('pg.sur.hint', { name: g.name })}>
      <Svg width={80} height={100} style={{ position: 'absolute', top: 0 }}>
        <Rect x={8} y={44} width={64} height={52} rx={6} fill={C.lavender} stroke={INK} strokeWidth={3} />
        <Rect x={34} y={44} width={12} height={52} fill={C.tomato} stroke={INK} strokeWidth={2.4} />
      </Svg>
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, transform: [{ translateY: lidY }] }}>
        <Svg width={80} height={50}>
          <Path d="M 40 30 C 22 8 12 26 40 30 C 68 26 58 8 40 30" fill={C.tomato} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          <Rect x={4} y={30} width={72} height={16} rx={5} fill={C.lavender} stroke={INK} strokeWidth={3} />
          <Rect x={34} y={30} width={12} height={16} fill={C.tomato} stroke={INK} strokeWidth={2.4} />
        </Svg>
      </Animated.View>
    </View>
  );
}
