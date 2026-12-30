import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { del, post, upload } from '@/api/client';
import { useQuery } from '@/api/query';
import { ago, fmtDate, t, type Key } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { act, confirmAsk, DateField, isoDay, validDay } from '@/ui/forms';
import { Btn, Card, Chip, Empty, Field, Header, IconBtn, QueryView, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';
import { Player, Recorder } from '@/ui/Voice';

type Kind = 'voice' | 'open_when' | 'capsule' | 'note';
type Letter = { id: string; kind: Kind; occasion: string; mine: boolean; deliver_at: string | null; opened_at: string | null; created_at: string; locked: boolean; sealed: boolean; body?: string; audio?: string | null };
const TABS: { v: Kind; k: Key }[] = [
  { v: 'voice', k: 'feat.radio' },
  { v: 'open_when', k: 'feat.open_when' },
  { v: 'capsule', k: 'feat.capsule' },
  { v: 'note', k: 'letters.notes' },
];
const OCCASIONS: Key[] = ['letters.occ.sad', 'letters.occ.miss', 'letters.occ.angry', 'letters.occ.cant_sleep', 'letters.occ.need_laugh', 'letters.occ.doubt'];

export default function Letters() {
  const p = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Kind>(TABS.some((x) => x.v === p.tab) ? (p.tab as Kind) : 'voice');
  const key = `/space/letters?kind=${tab}`;
  const q = useQuery<{ items: Letter[] }>(key);
  const pn = partnerName(useCouple().data);
  const [body, setBody] = useState('');
  const [occasion, setOccasion] = useState('');
  const [now] = useState(() => Date.now());
  const [deliver, setDeliver] = useState(() => isoDay(new Date(Date.now() + 365 * 864e5)));
  const [audio, setAudio] = useState<{ uri: string; s: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<Record<string, Letter>>({});

  const future = validDay(deliver) && new Date(deliver + 'T09:00:00').getTime() > now + 3600e3;
  const ok = tab === 'voice' ? !!audio : body.trim() && (tab !== 'open_when' || occasion.trim()) && (tab !== 'capsule' || future);
  const send = async () => {
    setBusy(true);
    const r = await act(
      async () => {
        let media_id: string | undefined;
        if (tab === 'voice' && audio) media_id = (await upload(audio.uri, 'audio', 'voice.m4a', Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4')).id;
        return post('/space/letters', { kind: tab, body, occasion, media_id, deliver_at: tab === 'capsule' ? new Date(deliver + 'T09:00:00').toISOString() : undefined });
      },
      { refresh: '/space', ok: tab === 'capsule' ? t('letters.capsule_sealed') : t('letters.sent') },
    );
    setBusy(false);
    if (r) {
      setBody('');
      setOccasion('');
      setAudio(null);
    }
  };
  const open = async (l: Letter) => {
    const r = await act(() => post<Letter>(`/space/letters/${l.id}/open`), { refresh: '/space' });
    if (r) setOpened((o) => ({ ...o, [l.id]: r }));
  };

  return (
    <Screen header={<Header title={t(TABS.find((x) => x.v === tab)!.k)} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
        {TABS.map((x) => (
          <Chip key={x.v} label={t(x.k)} on={tab === x.v} onPress={() => setTab(x.v)} />
        ))}
      </View>
      <Txt v="small" color={C.muted}>
        {t(`letters.hint.${tab}` as Key, { name: pn })}
      </Txt>
      <Card tint="cream" border style={{ gap: S.m }}>
        {tab === 'voice' ? (
          audio ? (
            <View style={{ gap: S.s }}>
              <Player uri={audio.uri} />
              <Btn kind="ghost" small label={t('voice.again')} onPress={() => setAudio(null)} />
            </View>
          ) : (
            <Recorder onDone={(uri, s) => setAudio({ uri, s })} />
          )
        ) : null}
        {tab === 'open_when' ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
              {OCCASIONS.map((o) => (
                <Chip key={o} label={t(o)} tint="lavender" on={occasion === t(o)} onPress={() => setOccasion(t(o))} />
              ))}
            </View>
            <Field label={t('letters.occasion')} value={occasion} onChangeText={setOccasion} maxLength={80} />
          </>
        ) : null}
        {tab !== 'voice' ? <Field label={t('letters.body')} value={body} onChangeText={setBody} multiline maxLength={8000} testID="letter-body" /> : null}
        {tab === 'capsule' ? <DateField label={t('letters.deliver')} value={deliver} onChange={setDeliver} /> : null}
        {tab === 'capsule' && validDay(deliver) && !future ? <Txt color={C.tomatoDark}>{t('letters.deliver_future')}</Txt> : null}
        <Btn label={tab === 'capsule' ? t('letters.seal') : t('today.send')} disabled={!ok} busy={busy} onPress={send} testID="letter-send" />
        {tab === 'capsule' ? <Btn kind="ghost" small label={t('common.premium')} onPress={() => router.push('/premium')} a11y={t('letters.capsule_limit')} /> : null}
      </Card>
      <QueryView q={q}>
        {(d) =>
          d.items.length ? (
            <View style={{ gap: S.s }}>
              {d.items.map((raw) => {
                const l = opened[raw.id] ?? raw;
                return (
                  <Card key={l.id} tint={l.locked ? 'lavender' : l.sealed ? 'powder' : l.mine ? 'cream' : 'butter'} border={l.mine} style={{ gap: S.s }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
                      <Txt v="kicker" style={{ flex: 1 }}>
                        {(l.mine ? t('common.you') : pn) + ' · ' + ago(l.created_at)}
                      </Txt>
                      {l.mine ? (
                        <IconBtn
                          name="trash"
                          label={t('common.delete')}
                          onPress={async () => (await confirmAsk(t('letters.delete_q'), l.occasion || '', t('common.delete'))) && act(() => del(`/space/letters/${l.id}`), { refresh: '/space' })}
                        />
                      ) : null}
                    </View>
                    {l.occasion ? <Txt v="title">{t('letters.open_when_x', { x: l.occasion })}</Txt> : null}
                    {l.locked ? (
                      <Txt>{t('letters.locked_until', { date: fmtDate(l.deliver_at!, { day: 'numeric', month: 'long', year: 'numeric' }) })}</Txt>
                    ) : l.sealed ? (
                      <Btn small kind="ink" label={t('letters.open')} onPress={() => open(l)} testID="letter-open" />
                    ) : (
                      <>
                        {l.body ? <Txt>{l.body}</Txt> : null}
                        {l.audio ? <Player uri={l.audio} /> : null}
                      </>
                    )}
                  </Card>
                );
              })}
            </View>
          ) : (
            <Empty text={t('common.empty')} />
          )
        }
      </QueryView>
    </Screen>
  );
}
