import { useState } from 'react';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { act, confirmAsk } from '@/ui/forms';
import { Btn, Card, Field, Header, QueryView, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type Ans = { hurt: string; need: string; better: string };
type Sess = { id: string; status: 'open' | 'revealed' | 'aborted'; mine?: Ans; partner_answered: boolean; confirmed: boolean; partner_confirmed: boolean; partner?: Ans };

export default function Makeup() {
  const q = useQuery<{ session: Sess | null }>('/makeup', { pollMs: 15000 });
  const pn = partnerName(useCouple().data);
  const [a, setA] = useState<Ans>({ hurt: '', need: '', better: '' });
  const [busy, setBusy] = useState(false);
  const run = async (path: string, body?: unknown) => {
    setBusy(true);
    const r = await act(() => post<{ session: Sess }>(path, body));
    setBusy(false);
    if (r) setData('/makeup', () => r);
  };
  const s = q.data?.session;
  const open = s?.status === 'open';
  return (
    <Screen header={<Header title={t('feat.makeup')} />}>
      <Card tint="lavender" style={{ gap: S.s }}>
        <Eyes expression="side" width={100} />
        <Txt>{t('makeup.intro')}</Txt>
      </Card>
      <QueryView q={q}>
        {() =>
          !open ? (
            <>
              {s?.status === 'revealed' && s.partner && s.mine ? (
                <>
                  {(['hurt', 'need', 'better'] as const).map((k) => (
                    <Card key={k} tint="powder" style={{ gap: S.s }}>
                      <Txt v="kicker">{t(`makeup.q.${k}`)}</Txt>
                      <Txt v="small" color={C.muted}>
                        {t('common.you')}
                      </Txt>
                      <Txt>{s.mine?.[k]}</Txt>
                      <Txt v="small" color={C.muted}>
                        {pn}
                      </Txt>
                      <Txt v="title">{s.partner?.[k]}</Txt>
                    </Card>
                  ))}
                  <Txt color={C.muted}>{t('makeup.after')}</Txt>
                </>
              ) : s?.status === 'aborted' ? (
                <Txt color={C.muted}>{t('makeup.aborted')}</Txt>
              ) : null}
              <Btn label={t('makeup.start')} busy={busy} onPress={() => void run('/makeup/start')} testID="makeup-start" />
            </>
          ) : !s?.mine ? (
            <>
              {(['hurt', 'need', 'better'] as const).map((k) => (
                <Field key={k} label={t(`makeup.q.${k}`)} value={a[k]} onChangeText={(v) => setA({ ...a, [k]: v })} multiline maxLength={1000} />
              ))}
              <Txt v="small" color={C.muted}>
                {t('makeup.private', { name: pn })}
              </Txt>
              <Btn label={t('common.save')} busy={busy} disabled={!a.hurt.trim() || !a.need.trim() || !a.better.trim()} onPress={() => void run('/makeup/answer', a)} />
            </>
          ) : (
            <>
              <Card tint="butter" style={{ gap: S.s }}>
                <Txt>{s.partner_answered ? t('makeup.partner_answered', { name: pn }) : t('makeup.waiting', { name: pn })}</Txt>
                <Txt v="small">{s.confirmed ? t('makeup.you_confirmed') : t('makeup.confirm_hint')}</Txt>
              </Card>
              {!s.confirmed ? <Btn label={t('makeup.confirm')} busy={busy} onPress={() => void run('/makeup/confirm')} /> : null}
            </>
          )
        }
      </QueryView>
      {open ? <Btn kind="ghost" label={t('makeup.abort')} onPress={async () => (await confirmAsk(t('makeup.abort'), t('makeup.abort_body'), t('makeup.abort'))) && run('/makeup/abort')} /> : null}
    </Screen>
  );
}
