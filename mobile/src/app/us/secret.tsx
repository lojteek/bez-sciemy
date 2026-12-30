import { useState } from 'react';
import { Image, View } from 'react-native';

import { post } from '@/api/client';
import { useQuery } from '@/api/query';
import { ago, t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { act, confirmAsk, PhotoPick, type Picked } from '@/ui/forms';
import { Btn, Card, Empty, Field, Header, QueryView, Screen, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Sec = { id: string; task: string; status: 'locked' | 'claimed' | 'unlocked'; mine: boolean; created_at: string; preview: string | null; photo?: string | null };

export default function Secret() {
  const q = useQuery<{ items: Sec[] }>('/space/secret');
  const pn = partnerName(useCouple().data);
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [task, setTask] = useState('');
  const [busy, setBusy] = useState(false);
  const run = (s: Sec, a: string) => act(() => post(`/space/secret/${s.id}/${a}`), { refresh: '/space' });
  const send = async () => {
    setBusy(true);
    const r = await act(() => post('/space/secret', { media_id: photo!.id, task: task.trim() }), { refresh: '/space', ok: t('secret.sent') });
    setBusy(false);
    if (r) {
      setPhoto(null);
      setTask('');
    }
  };
  return (
    <Screen header={<Header title={t('feat.secret_photo')} />}>
      <Txt color={C.muted}>{t('secret.hint', { name: pn })}</Txt>
      <Card tint="cream" border style={{ gap: S.m }}>
        <PhotoPick value={photo} onChange={setPhoto} />
        <Field label={t('secret.task')} value={task} onChangeText={setTask} maxLength={200} placeholder={t('secret.task_ph')} />
        <Btn label={t('today.send')} disabled={!photo || !task.trim()} busy={busy} onPress={send} />
      </Card>
      <QueryView q={q}>
        {(d) =>
          d.items.length ? (
            <View style={{ gap: S.m }}>
              {d.items.map((s) => (
                <Card key={s.id} tint={s.mine ? 'lavender' : 'powder'} style={{ gap: S.s }}>
                  <Txt v="kicker">{(s.mine ? t('secret.from_you') : t('secret.from', { name: pn })) + ' · ' + ago(s.created_at)}</Txt>
                  <Image
                    source={{ uri: (s.photo ?? s.preview) || undefined }}
                    style={{ width: '100%', aspectRatio: 1, borderRadius: R.card, backgroundColor: C.line }}
                    accessibilityLabel={s.photo ? t('secret.photo') : t('secret.blurred')}
                  />
                  <Txt v="title">{t('secret.task_is', { task: s.task })}</Txt>
                  <Txt v="small">{t(`secret.status.${s.status}` as never, { name: pn })}</Txt>
                  {!s.mine && s.status === 'locked' ? <Btn small label={t('secret.claim')} onPress={() => void run(s, 'claim')} /> : null}
                  {s.mine && s.status === 'claimed' ? (
                    <View style={{ flexDirection: 'row', gap: S.s }}>
                      <Btn small style={{ flex: 1 }} label={t('secret.unlock')} onPress={() => void run(s, 'unlock')} />
                      <Btn small style={{ flex: 1 }} kind="outline" label={t('secret.decline')} onPress={() => void run(s, 'decline')} />
                    </View>
                  ) : null}
                  {s.mine && s.status === 'locked' ? <Btn small kind="outline" label={t('secret.unlock_now')} onPress={() => void run(s, 'unlock')} /> : null}
                  {s.mine ? <Btn small kind="ghost" icon="trash" label={t('common.delete')} onPress={async () => (await confirmAsk(t('secret.delete_q'), s.task, t('common.delete'))) && run(s, 'delete')} /> : null}
                </Card>
              ))}
            </View>
          ) : (
            <Empty text={t('common.empty')} expression="side" />
          )
        }
      </QueryView>
    </Screen>
  );
}
