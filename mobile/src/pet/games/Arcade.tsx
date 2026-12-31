// Salon gier (pokój „Gry”): 10 minigier z rekordami — moim, drugiej osoby (przyjazna rywalizacja, bez
// rankingu) i wspólnym w grach na dwóch telefonach. Gry wspólne mają wybór „Sam” albo „Razem”.
// Pasek u góry pokazuje, ile monet z minigier zostało na dziś.
import { ScrollView, View, Pressable } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import type { PetGame } from '../api';
import { FoodArt } from '../FoodArt';
import { NeedIcon } from '../icons';
import { INK } from '../palette';
import { ToyArt } from '../rooms/ToyArt';
import { Hurdle, Ledge, Star } from './art';
import { GAME_IDS, type GameId, type GamesInfo } from './kit';

function Icon({ id }: { id: GameId }) {
  const s = 46;
  switch (id) {
    case 'snack':
      return <FoodArt id="chicken" size={s} />;
    case 'jump':
      return (
        <View style={{ gap: 6, alignItems: 'center' }}>
          <Ledge w={30} kind="plank" />
          <Ledge w={40} kind="move" />
        </View>
      );
    case 'runner':
      return <Hurdle kind="fence" w={34} h={44} />;
    case 'bubbles':
      return (
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={s} height={s} style={{ position: 'absolute' }}>
            <Circle cx={s / 2} cy={s / 2} r={s / 2 - 2} fill="#FFFFFF" fillOpacity={0.6} stroke={INK} strokeWidth={2.6} />
          </Svg>
          <ToyArt id="yarn" size={28} />
        </View>
      );
    case 'keepy':
      return <ToyArt id="ball" size={s} />;
    case 'memory':
      return (
        <Svg width={s} height={s} viewBox="0 0 46 46">
          <Rect x={3} y={8} width={22} height={30} rx={5} fill={C.lavender} stroke={INK} strokeWidth={2.6} transform="rotate(-10 14 23)" />
          <Rect x={20} y={6} width={22} height={30} rx={5} fill={C.white} stroke={INK} strokeWidth={2.6} transform="rotate(8 31 21)" />
          <Circle cx={31} cy={21} r={5} fill={C.tomato} stroke={INK} strokeWidth={2} />
        </Svg>
      );
    case 'hide':
      return (
        <Svg width={s} height={s} viewBox="0 0 100 90">
          <Path d="M 8 84 L 18 16 Q 50 4 82 16 L 92 84 Z" fill="#E8B36A" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
          <Path d="M 40 50 a 4 4 0 1 0 0.1 0 M 60 50 a 4 4 0 1 0 0.1 0" stroke={INK} strokeWidth={6} />
        </Svg>
      );
    case 'cook':
      return (
        <Svg width={s} height={s} viewBox="0 0 46 46">
          <Path d="M 4 20 Q 6 42 23 42 Q 40 42 42 20 Z" fill={C.tomato} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          <Path d="M 14 16 q 2 -6 0 -10 M 23 16 q 2 -6 0 -10 M 32 16 q 2 -6 0 -10" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />
        </Svg>
      );
    case 'course':
      return <Star size={s} />;
    case 'tower':
      return (
        <Svg width={s} height={s} viewBox="0 0 46 46">
          <Rect x={6} y={32} width={34} height={11} rx={3} fill={C.tomato} stroke={INK} strokeWidth={2.4} />
          <Rect x={10} y={20} width={28} height={11} rx={3} fill={C.butter} stroke={INK} strokeWidth={2.4} />
          <Rect x={13} y={8} width={22} height={11} rx={3} fill={C.lavender} stroke={INK} strokeWidth={2.4} />
        </Svg>
      );
  }
}

export function Arcade({ g, w, h, partnerName, onPlay, busy }: { g: PetGame; w: number; h: number; partnerName?: string; onPlay: (id: GameId, coop: boolean) => void; busy: GameId | null }) {
  const q = useQuery<GamesInfo>('/pet/games');
  const info = q.data;
  const byId = Object.fromEntries((info?.games ?? []).map((x) => [x.id, x]));
  const col = w > 520 ? 2 : 1;
  return (
    <View style={{ width: w, height: h, backgroundColor: '#F3EBDD' }} testID="room-games-view">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 }}>
        <Txt v="title" style={{ flex: 1 }}>{t('pg.mg.title')}</Txt>
        {info ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} testID="mg-coins-left" accessibilityLabel={t('pg.mg.coinsLeft', { n: info.coins_left, max: info.daily_coins })}>
            <NeedIcon k="coin" size={16} />
            <Txt v="small" color={C.muted}>{t('pg.mg.coinsLeft', { n: info.coins_left, max: info.daily_coins })}</Txt>
          </View>
        ) : null}
      </View>
      {g.asleep ? (
        <Txt v="small" color={C.tomato} style={{ paddingHorizontal: 14 }} testID="mg-asleep">{t('pg.mg.asleep', { name: g.name })}</Txt>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: 12, paddingTop: 4, gap: 10, flexDirection: 'row', flexWrap: 'wrap' }}>
        {GAME_IDS.map((id) => {
          const it = byId[id];
          const best = it?.best;
          const coopOk = !!it?.coop && !!info?.partner;
          return (
            <View key={id} testID={`mg-card-${id}`}
              style={{ width: (w - 24 - (col - 1) * 10) / col, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 3, borderColor: INK, backgroundColor: C.white }}>
              <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: C.cream, alignItems: 'center', justifyContent: 'center' }}>
                <Icon id={id} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="label" numberOfLines={1}>{t(`pg.mg.${id}.name` as Key, { name: g.name })}</Txt>
                <Txt v="small" color={C.muted} numberOfLines={2}>{t(`pg.mg.${id}.short` as Key)}</Txt>
                <Txt v="small" testID={`mg-best-${id}`} numberOfLines={2}>
                  {best?.me != null ? t('pg.mg.myBest', { n: best.me }) : t('pg.mg.noBest')}
                  {best?.partner != null && partnerName ? ` · ${t('pg.mg.theirBest', { name: partnerName, n: best.partner })}` : ''}
                  {best?.coop != null ? ` · ${t('pg.mg.coopBest', { n: best.coop })}` : ''}
                </Txt>
              </View>
              <View style={{ gap: 6 }}>
                <PlayBtn label={t('pg.mg.solo')} onPress={() => onPlay(id, false)} disabled={!!busy || !!g.asleep} testID={`mg-play-${id}`} />
                {it?.coop ? <PlayBtn label={t('pg.mg.together')} onPress={() => onPlay(id, true)} disabled={!!busy || !!g.asleep || !coopOk} testID={`mg-coop-${id}`} alt /> : null}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function PlayBtn({ label, onPress, disabled, testID, alt }: { label: string; onPress: () => void; disabled?: boolean; testID: string; alt?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} testID={testID} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => ({ minWidth: 72, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 2.6, borderColor: INK, opacity: disabled ? 0.4 : 1, backgroundColor: pressed ? C.butter : alt ? C.lavender : C.tomato })}>
      <Txt v="small" color={alt ? C.ink : C.white}>{label}</Txt>
    </Pressable>
  );
}
