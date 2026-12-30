import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { del, patch, post } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import { t } from '@/i18n';
import { act, confirmAsk, DateField, isoDay, PhotoPick, validDay, type Picked } from '@/ui/forms';
import { Btn, Field, Header, Loading, Screen, Toggle, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';
import type { Memory } from '../timeline';

const REFRESH = ['/space'];

export default function MemoryEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const list = useQuery<{ items: Memory[] }>(isNew ? null : '/space/memories?limit=500');
  const m = list.data?.items.find((x) => x.id === id);
  if (!isNew && !m) return <Screen header={<Header title={t('feat.memories')} />}>{list.data ? <Txt>{t('err.not_found')}</Txt> : <Loading />}</Screen>;
  return <MemoryForm id={id} m={m} />;
}

function MemoryForm({ id, m }: { id: string; m?: Memory }) {
  const isNew = !m;
  const [f, setF] = useState(() =>
    m
      ? { title: m.title, body: m.body, day: m.day, album: m.album, place_label: m.place_label, lat: m.lat?.toString() ?? '', lng: m.lng?.toString() ?? '', milestone: m.milestone, in_quiz: m.in_quiz }
      : { title: '', body: '', day: isoDay(), album: '', place_label: '', lat: '', lng: '', milestone: false, in_quiz: true },
  );
  const [photo, setPhoto] = useState<Picked | null>(m?.photo && m.media_id ? { id: m.media_id, uri: m.photo } : null);
  const [photoTouched, setPhotoTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const lat = f.lat.trim() ? Number(f.lat.replace(',', '.')) : null;
  const lng = f.lng.trim() ? Number(f.lng.replace(',', '.')) : null;
  const coordsBad = (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) || (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) || (lat === null) !== (lng === null);
  const ok = f.title.trim() && validDay(f.day) && !coordsBad;
  const set = (k: keyof typeof f) => (v: string | boolean) => setF((o) => ({ ...o, [k]: v }));

  const save = async () => {
    setBusy(true);
    const body = { title: f.title.trim(), body: f.body, day: f.day, album: f.album.trim(), place_label: f.place_label.trim(), lat, lng, milestone: f.milestone, in_quiz: f.in_quiz, ...(isNew || photoTouched ? { media_id: photo?.id ?? null } : {}) };
    const r = await act(() => (isNew ? post('/space/memories', body) : patch(`/space/memories/${id}`, { ...body, clear_place: lat === null && !f.place_label.trim() })), { refresh: REFRESH, ok: t('common.saved') });
    setBusy(false);
    if (r) router.back();
  };
  const remove = async () => {
    if (!(await confirmAsk(t('memory.delete_q'), f.title, t('common.delete')))) return;
    const r = await act(() => del(`/space/memories/${id}`), { refresh: REFRESH });
    if (r) {
      invalidate('/space');
      router.back();
    }
  };
  return (
    <Screen header={<Header title={isNew ? t('memory.add') : t('common.edit')} />}>
      <Field label={t('memory.title')} value={f.title} onChangeText={set('title')} maxLength={120} testID="memory-title" />
      <DateField label={t('memory.day')} value={f.day} onChange={set('day')} />
      <PhotoPick value={photo} onChange={(p) => (setPhoto(p), setPhotoTouched(true))} />
      <Field label={t('memory.body')} value={f.body} onChangeText={set('body')} multiline maxLength={4000} />
      <Field label={t('memory.album')} value={f.album} onChangeText={set('album')} maxLength={60} placeholder={t('memory.album_ph')} />
      <Field label={t('memory.place')} value={f.place_label} onChangeText={set('place_label')} maxLength={120} />
      <Txt v="small" color={C.muted}>
        {t('memory.coords_hint')}
      </Txt>
      <View style={{ flexDirection: 'row', gap: S.s }}>
        <View style={{ flex: 1 }}>
          <Field label={t('memory.lat')} value={f.lat} onChangeText={set('lat')} keyboardType="numbers-and-punctuation" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t('memory.lng')} value={f.lng} onChangeText={set('lng')} keyboardType="numbers-and-punctuation" error={coordsBad ? t('err.validation') : undefined} />
        </View>
      </View>
      <Toggle label={t('memory.milestone')} value={f.milestone} onChange={set('milestone')} />
      <Toggle label={t('memory.in_quiz')} sub={t('memory.in_quiz_sub')} value={f.in_quiz} onChange={set('in_quiz')} />
      <Btn label={t('common.save')} disabled={!ok} busy={busy} onPress={save} testID="memory-save" />
      {!isNew ? <Btn kind="ghost" icon="trash" label={t('common.delete')} onPress={remove} /> : null}
    </Screen>
  );
}
