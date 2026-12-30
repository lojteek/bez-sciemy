import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { del, patch, post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { act, confirmAsk } from '@/ui/forms';
import { Icon } from '@/ui/icons';
import { Btn, Card, Empty, Field, Header, IconBtn, Progress, QueryView, Screen, Segmented, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Item = { id: string; list: string; title: string; note: string; progress: number; status: string; mine: boolean; to_id: string | null; bought?: boolean; bought_by_me?: boolean };
type L = 'dream' | 'gift' | 'coupon' | 'later';
const TITLE: Record<L, Key> = { dream: 'feat.dreams', gift: 'feat.gifts', coupon: 'feat.coupons', later: 'feat.later' };

export default function ListScreen() {
  const p = useLocalSearchParams<{ list: string }>();
  const lst = (['dream', 'gift', 'coupon', 'later'].includes(p.list) ? p.list : 'later') as L;
  const key = `/space/lists/${lst}`;
  const q = useQuery<{ items: Item[] }>(key);
  const pn = partnerName(useCouple().data);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'mine' | 'partner'>('mine');

  const add = async () => {
    setBusy(true);
    const r = await act(() => post(key, { title: title.trim(), note }), { refresh: [key, '/space'] });
    setBusy(false);
    if (r) {
      setTitle('');
      setNote('');
    }
  };
  const upd = (i: Item, body: Record<string, unknown>) => {
    // optymistycznie, z przywróceniem przy błędzie
    const prev = q.data;
    setData<{ items: Item[] }>(key, (d) => d && { items: d.items.map((x) => (x.id === i.id ? { ...x, ...body } : x)) });
    void act(() => patch(`/space/lists/item/${i.id}`, body), { refresh: key }).then((r) => r === undefined && setData(key, () => prev));
  };
  const remove = async (i: Item) => {
    if (lst === 'coupon' || lst === 'gift') {
      if (!(await confirmAsk(t('list.delete_q'), i.title, t('common.delete')))) return;
    }
    await act(() => del(`/space/lists/item/${i.id}`), { refresh: [key, '/space'], ok: t('list.deleted'), undo: () => post(key, { title: i.title, note: i.note }) });
  };

  const hint: Record<L, Key> = { dream: 'list.hint.dream', gift: 'list.hint.gift', coupon: 'list.hint.coupon', later: 'list.hint.later' };
  return (
    <Screen header={<Header title={t(TITLE[lst])} />}>
      <Txt color={C.muted}>{t(hint[lst], { name: pn })}</Txt>
      {lst === 'gift' || lst === 'coupon' ? (
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { v: 'mine', label: lst === 'gift' ? t('list.my_wishes') : t('list.coupons_for_me') },
            { v: 'partner', label: lst === 'gift' ? t('list.partner_wishes', { name: pn }) : t('list.coupons_i_gave') },
          ]}
        />
      ) : null}
      {(lst !== 'gift' || view === 'mine') && (lst !== 'coupon' || view === 'partner') ? (
        <Card tint="cream" border style={{ gap: S.s }}>
          <Field value={title} onChangeText={setTitle} placeholder={t(`list.ph.${lst}` as Key)} maxLength={160} accessibilityLabel={t('common.add')} testID="list-title" />
          <Field value={note} onChangeText={setNote} placeholder={t('cal.note')} maxLength={500} />
          <Btn label={t('common.add')} icon="plus" disabled={!title.trim()} busy={busy} onPress={add} testID="list-add" />
        </Card>
      ) : null}
      <QueryView q={q}>
        {(d) => {
          const items = d.items.filter((i) => (lst === 'gift' ? (view === 'mine' ? i.mine : !i.mine) : lst === 'coupon' ? (view === 'mine' ? !i.mine : i.mine) : true));
          if (!items.length) return <Empty text={t('common.empty')} />;
          return (
            <View style={{ gap: S.s }}>
              {items.map((i) => {
                const done = i.status === 'done' || i.status === 'redeemed';
                return (
                  <View key={i.id} style={{ backgroundColor: lst === 'coupon' ? C.butter : C.white, borderRadius: R.input, padding: S.m, gap: S.s, opacity: done ? 0.6 : 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
                      {lst === 'dream' || lst === 'later' ? (
                        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={i.title} onPress={() => upd(i, { status: done ? 'open' : 'done', ...(lst === 'dream' && !done ? { progress: 100 } : {}) })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                          <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2.5, borderColor: C.ink, backgroundColor: done ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{done ? <Icon name="check" size={16} color={C.cream} /> : null}</View>
                        </Pressable>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Txt v="title" style={done ? { textDecorationLine: 'line-through' } : undefined}>
                          {i.title}
                        </Txt>
                        {i.note ? <Txt v="small" color={C.muted}>{i.note}</Txt> : null}
                        {lst === 'coupon' ? <Txt v="small">{i.status === 'redeemed' ? t('list.redeemed') : t('list.valid')}</Txt> : null}
                      </View>
                      {i.mine || lst === 'dream' || lst === 'later' ? <IconBtn name="trash" label={t('common.delete')} onPress={() => remove(i)} /> : null}
                    </View>
                    {lst === 'dream' && !done ? (
                      <View style={{ gap: S.s }}>
                        <Progress value={i.progress / 100} color={C.tomato} />
                        <View style={{ flexDirection: 'row', gap: S.s }}>
                          {[0, 25, 50, 75, 100].map((v) => (
                            <Pressable key={v} accessibilityRole="button" accessibilityLabel={`${v}%`} onPress={() => upd(i, { progress: v, ...(v === 100 ? { status: 'done' } : {}) })} style={{ flex: 1, minHeight: 44, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: i.progress === v ? C.ink : C.cream }}>
                              <Txt v="small" color={i.progress === v ? C.cream : C.ink}>
                                {v}%
                              </Txt>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    ) : null}
                    {lst === 'gift' && !i.mine ? (
                      <Btn small kind={i.bought ? 'ink' : 'outline'} disabled={i.bought && !i.bought_by_me} label={i.bought ? (i.bought_by_me ? t('list.bought_me') : t('list.bought')) : t('list.mark_bought')} onPress={() => upd(i, { bought: !i.bought_by_me })} />
                    ) : null}
                    {lst === 'coupon' && !i.mine && i.status !== 'redeemed' ? <Btn small kind="ink" label={t('list.redeem')} onPress={() => void act(() => post(`/space/lists/item/${i.id}/redeem`), { refresh: [key, '/space'], ok: t('list.redeemed') })} testID="coupon-redeem" /> : null}
                  </View>
                );
              })}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
