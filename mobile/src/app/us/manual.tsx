import { useState } from 'react';

import { api } from '@/api/client';
import { useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { act } from '@/ui/forms';
import { Btn, Card, Empty, Field, Header, QueryView, Screen, Segmented, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type M = {
  fields: string[];
  me: Record<string, string>;
  partner: Record<string, string> | null;
};

export default function Manual() {
  const q = useQuery<M>('/space/manual');
  const pn = partnerName(useCouple().data);
  return (
    <Screen header={<Header title={t('feat.manual')} />}>
      <QueryView q={q}>{(d) => <ManualBody d={d} pn={pn} />}</QueryView>
    </Screen>
  );
}

function ManualBody({ d, pn }: { d: M; pn: string }) {
  const [tab, setTab] = useState<'partner' | 'me'>(() => (d.partner && Object.keys(d.partner).length ? 'partner' : 'me'));
  const [f, setF] = useState<Record<string, string>>(d.me);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    await act(() => api('/space/manual', { method: 'PUT', body: { fields: f } }), { refresh: '/space/manual', ok: t('common.saved') });
    setBusy(false);
  };
  return (
    <>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { v: 'partner', label: t('manual.of', { name: pn }) },
          { v: 'me', label: t('manual.mine') },
        ]}
      />
      {tab === 'partner' ? (
        d.partner && Object.keys(d.partner).length ? (
          d.fields
            .filter((k) => d.partner?.[k])
            .map((k) => (
              <Card key={k} tint="powder" style={{ gap: S.x }}>
                <Txt v="kicker">{t(`manual.f.${k}` as Key)}</Txt>
                <Txt>{d.partner?.[k]}</Txt>
              </Card>
            ))
        ) : (
          <Empty text={t('manual.partner_empty', { name: pn })} expression="sleepy" />
        )
      ) : (
        <>
          <Txt v="small" color={C.muted}>
            {t('manual.hint')}
          </Txt>
          {d.fields.map((k) => (
            <Field key={k} label={t(`manual.f.${k}` as Key)} value={f[k] ?? ''} onChangeText={(v) => setF({ ...f, [k]: v })} multiline maxLength={600} />
          ))}
          <Btn label={t('common.save')} busy={busy} onPress={save} testID="manual-save" />
        </>
      )}
    </>
  );
}
