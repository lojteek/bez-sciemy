import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ApiError, patch, post, uuid } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { fmtNum, t, type Key } from '@/i18n';
import { act } from '@/ui/forms';
import { Btn, Card, errText, Field, Header, Progress, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { PetLive, type PetLiveHandle } from '@/ui/PetLive';
import { C, R, S } from '@/ui/theme';

type ShopItem = { id: string; slot: string; coins: number; level?: number; owned: boolean; locked: boolean; seasonal?: string; purchase_only?: boolean };
type Pet = {
  name: string;
  level: { level: number; progress: number };
  fullness: number;
  joy: number;
  outfit: Record<string, string>;
  home: Record<string, string>;
  version: number;
  coins: number;
  shop: ShopItem[];
  mood: 'happy' | 'calm';
};
const WEAR = ['hat', 'neck', 'face'];

export default function PetScreen() {
  const q = useQuery<Pet>('/pet');
  const [name, setName] = useState<string | null>(null);
  const put = (p?: Pet) => p && setData('/pet', () => p);
  const live = useRef<PetLiveHandle>(null);
  const doAct = async (a: 'feed' | 'play' | 'pet', food?: string) => {
    live.current?.cue(a);
    put(await act(() => post<Pet>('/pet/action', { act: a, food, idem: uuid() })));
  };
  // głaskanie palcem liczy się jak „Pogłaszcz”, ale bez komunikatów (serwer sam ogranicza XP)
  const pettedByHand = () => void post<Pet>('/pet/action', { act: 'pet', idem: uuid() }).then(put, () => {});
  const dress = async (p: Pet, slot: string, item: string | null) => {
    const field = WEAR.includes(slot) ? 'outfit' : 'home';
    const cur = { ...p[field] } as Record<string, string | null>;
    cur[slot] = cur[slot] === item ? null : item;
    try {
      put(await patch<Pet>('/pet', { [field]: cur, version: p.version }));
    } catch (e) {
      // ktoś inny właśnie dekorował — pobieramy świeży stan
      toast(errText(e as ApiError));
      void q.refetch();
    }
  };
  return (
    <Screen header={<Header title={t('feat.pet')} />}>
      <QueryView q={q}>
        {(p) => (
          <>
            <Card tint="powder" style={{ alignItems: 'center', gap: S.s }}>
              <PetLive ref={live} size={210} mood={p.mood} outfit={p.outfit} heart={p.joy >= 80} onPetted={pettedByHand} />
              <Txt v="h2">{p.name}</Txt>
              <Txt v="small" color={C.muted} center>
                {t('pet.touch_hint')}
              </Txt>
              <Txt>{t('us.level', { n: p.level.level })}</Txt>
              <View style={{ alignSelf: 'stretch', gap: S.s }}>
                <Txt v="small">{t('pet.fullness')}</Txt>
                <Progress value={p.fullness / 100} color={C.tomato} />
                <Txt v="small">{t('pet.joy')}</Txt>
                <Progress value={p.joy / 100} color={C.ink} />
              </View>
            </Card>
            <Txt v="small" color={C.muted}>
              {t('pet.no_penalty')}
            </Txt>
            <View style={{ flexDirection: 'row', gap: S.s }}>
              <Btn style={{ flex: 1 }} small kind="white" label={t('pet.feed')} onPress={() => void doAct('feed', 'cookie')} testID="pet-feed" />
              <Btn style={{ flex: 1 }} small kind="white" label={t('pet.play')} onPress={() => void doAct('play')} />
              <Btn style={{ flex: 1 }} small kind="white" label={t('pet.pet')} onPress={() => void doAct('pet')} />
            </View>
            <Field label={t('pet.name')} value={name ?? p.name} onChangeText={setName} maxLength={24} />
            {name !== null && name.trim() && name !== p.name ? (
              <Btn small label={t('common.save')} onPress={async () => (put(await act(() => patch<Pet>('/pet', { name: name.trim(), version: p.version }))), setName(null))} />
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt v="h3">{t('pet.shop')}</Txt>
              <Txt v="title">{t('pet.coins', { n: fmtNum(p.coins) })}</Txt>
            </View>
            <Txt v="small" color={C.muted}>
              {t('pet.coins_hint')}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
              {p.shop.map((it) => {
                const worn = p.outfit[it.slot] === it.id || p.home[it.slot] === it.id;
                return (
                  <View key={it.id} style={{ width: '48%', borderRadius: R.input, padding: S.m, gap: S.s, backgroundColor: worn ? C.butter : C.white }}>
                    <Txt v="title">{t(`pet.item.${it.id}` as Key)}</Txt>
                    <Txt v="small" color={C.muted}>
                      {it.purchase_only ? t('pet.store_only') : it.seasonal ? t('pet.seasonal') : it.owned ? t('pet.owned') : it.locked ? t('pet.level_req', { n: it.level ?? 1 }) : t('pet.price', { n: it.coins })}
                    </Txt>
                    {it.owned ? (
                      <Btn small kind={worn ? 'ink' : 'outline'} label={worn ? t('pet.take_off') : t('pet.wear')} onPress={() => void dress(p, it.slot, it.id)} />
                    ) : !it.purchase_only && !it.locked ? (
                      <Btn small kind="outline" label={t('pet.unlock')} onPress={async () => put(await act(() => post<Pet>(`/pet/unlock/${it.id}`)))} />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
