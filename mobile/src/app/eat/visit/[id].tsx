import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ApiError, del, post, upload } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import type { Visit } from '@/features/eat';
import { t } from '@/i18n';
import { Icon } from '@/ui/icons';
import { Btn, Card, Chip, errText, Field, Header, QueryView, Screen, Toggle, Txt, toast } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery<{ items: Visit[] }>('/eat/visits');
  return (
    <Screen header={<Header title={t('eat.how_was')} />}>
      <QueryView q={q}>
        {(d) => {
          const v = d.items.find((x) => x.id === id);
          return v ? <Form v={v} /> : <Txt>{t('err.not_found')}</Txt>;
        }}
      </QueryView>
    </Screen>
  );
}

function Form({ v }: { v: Visit }) {
  const r = v.my_review;
  const cfg = useQuery<{ currency: string }>('/eat/config');
  const [rating, setRating] = useState(r?.rating ?? 0);
  const [comment, setComment] = useState(r?.comment ?? '');
  const [dish, setDish] = useState(r?.dish ?? '');
  const [cost, setCost] = useState(r?.cost_minor ? String(r.cost_minor / 100) : '');
  const [back, setBack] = useState<boolean>(r?.want_back ?? false);
  const [media, setMedia] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets[0]) return;
    setBusy(true);
    try {
      const m = await upload(res.assets[0].uri, 'photo');
      setMedia(m.id);
      toast(t('eat.photo_added'));
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const send = async (visited: boolean) => {
    setBusy(true);
    try {
      const amount = Number(cost.replace(',', '.'));
      await post(
        `/eat/visits/${v.id}/review`,
        visited
          ? { visited, rating, comment, dish, cost_minor: cost && !Number.isNaN(amount) ? Math.round(amount * 100) : null, currency: cfg.data?.currency ?? '', media_id: media, want_back: back }
          : { visited: false },
      );
      invalidate(['/eat/visits', '/eat/stats', '/space/timeline', '/space/memories']);
      toast(visited ? t('eat.review_saved') : t('common.saved'));
      router.back();
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      await del(`/eat/visits/${v.id}`);
      invalidate(['/eat/visits', '/eat/stats']);
      router.back();
    } catch (e) {
      toast(errText(e as ApiError));
    }
  };
  return (
    <>
      <Txt v="h3">{v.name}</Txt>
      <Txt v="small" color={C.muted}>
        {t('eat.review_private')}
      </Txt>
      {v.status !== 'visited' ? (
        <Card tint="butter" style={{ gap: S.s }}>
          <Txt>{t('eat.did_you_go')}</Txt>
          <Btn small kind="outline" label={t('eat.not_went')} onPress={() => send(false)} />
        </Card>
      ) : null}
      <View style={{ flexDirection: 'row', gap: S.s }} accessibilityRole="adjustable" accessibilityLabel={t('eat.rating_a11y', { n: rating })}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={String(n)}
            onPress={() => setRating(n)}
            style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
            testID={`rate-${n}`}
          >
            <Icon name="star" size={34} color={n <= rating ? C.tomato : C.muted} />
          </Pressable>
        ))}
      </View>
      <Field label={t('eat.dish')} value={dish} onChangeText={setDish} maxLength={80} />
      <Field label={t('eat.comment')} value={comment} onChangeText={setComment} maxLength={280} multiline />
      <Field label={t('eat.cost', { cur: cfg.data?.currency ?? '' })} value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
      <Toggle label={t('eat.want_back')} value={back} onChange={setBack} />
      <Chip label={media ? t('eat.photo_added') : t('eat.add_photo')} on={!!media} onPress={pick} />
      {v.partner_reviewed ? (
        <Txt v="small" color={C.muted}>
          {t('eat.partner_reviewed')}
        </Txt>
      ) : null}
      <Btn label={t('eat.save_review')} disabled={!rating} busy={busy} onPress={() => send(true)} testID="review-save" />
      <Btn kind="ghost" label={t('common.delete')} onPress={remove} />
    </>
  );
}
