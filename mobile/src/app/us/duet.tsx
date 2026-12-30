import { useState } from 'react';
import { Image, View } from 'react-native';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { act, PhotoPick, type Picked } from '@/ui/forms';
import { Btn, Card, Header, QueryView, Screen, Toggle, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Duet = { day: string; moment_at: string | null; open: boolean; sent: boolean; partner_sent: boolean; collage_consent: boolean; both_consent: boolean; photos?: Record<string, string | null> };

export default function DuetScreen() {
  const q = useQuery<Duet>('/duet', { pollMs: 30000 });
  const c = useCouple().data;
  const pn = partnerName(c);
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const sendIt = async (body: Record<string, unknown>) => {
    setBusy(true);
    const r = await act(() => post<Duet>('/duet', body));
    setBusy(false);
    if (r) setData<Duet>('/duet', () => r);
  };
  return (
    <Screen header={<Header title={t('feat.duet')} />}>
      <Txt color={C.muted}>{t('duet.hint')}</Txt>
      <QueryView q={q}>
        {(d) => (
          <>
            {!d.open ? (
              <Card tint="lavender" style={{ alignItems: 'center', gap: S.m }}>
                <Eyes expression="sleepy" width={120} />
                <Txt v="title" center>
                  {t('duet.not_yet')}
                </Txt>
              </Card>
            ) : d.photos && c ? (
              <>
                <View style={{ flexDirection: 'row', gap: S.s }}>
                  {[c.me.id, c.partner?.id ?? ''].map((uid, i) => (
                    <View key={uid} style={{ flex: 1, gap: S.x }}>
                      <Image
                        source={{ uri: d.photos?.[uid] ?? undefined }}
                        style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: R.card, backgroundColor: C.line, transform: [{ rotate: i ? '2deg' : '-2deg' }] }}
                        accessibilityLabel={i ? pn : t('common.you')}
                      />
                      <Txt v="small" center>
                        {i ? pn : t('common.you')}
                      </Txt>
                    </View>
                  ))}
                </View>
                <Toggle label={t('duet.collage')} sub={d.both_consent ? t('duet.collage_ok') : t('duet.collage_sub', { name: pn })} value={d.collage_consent} onChange={(v) => void sendIt({ collage_consent: v })} />
              </>
            ) : d.sent ? (
              <Card tint="butter" style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
                <Eyes expression="side" width={80} />
                <Txt style={{ flex: 1 }}>{t('duet.waiting', { name: pn })}</Txt>
              </Card>
            ) : (
              <Card tint="tomato" style={{ gap: S.m }}>
                <Txt v="h3" color={C.cream}>
                  {t('duet.now')}
                </Txt>
                {d.partner_sent ? <Txt color={C.cream}>{t('duet.partner_sent', { name: pn })}</Txt> : null}
                <PhotoPick value={photo} onChange={setPhoto} aspect={[3, 4]} />
                <Btn kind="ink" label={t('today.send')} busy={busy} disabled={!photo} onPress={() => void sendIt({ media_id: photo!.id })} testID="duet-send" />
              </Card>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
