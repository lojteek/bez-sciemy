import * as Location from 'expo-location';
import { useState } from 'react';
import { Linking } from 'react-native';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { ago, fmtNum, t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { act } from '@/ui/forms';
import { Btn, Card, Header, QueryView, Screen, Toggle, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type D = { my_consent: boolean; partner_consent: boolean; km: number | '<2' | null; updated_at: string | null };

export default function Distance() {
  const q = useQuery<D>('/distance');
  const pn = partnerName(useCouple().data);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (body: unknown) => {
    const r = await act(() => post<D>('/distance', body), { refresh: '/widgets' });
    if (r) setData('/distance', () => r);
    return r;
  };
  // jednorazowy odczyt przybliżonej pozycji (nie w tle, bez historii)
  const share = async () => {
    setBusy(true);
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) return setDenied(true);
      setDenied(false);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      await save({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      setDenied(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen header={<Header title={t('feat.distance')} />}>
      <Txt color={C.muted}>{t('distance.hint')}</Txt>
      <QueryView q={q}>
        {(d) => (
          <>
            <Card tint="lavender" style={{ alignItems: 'center', gap: S.s }}>
              <Eyes expression={d.km !== null ? 'open' : 'sleepy'} width={110} />
              {d.km !== null ? (
                <>
                  <Txt v="h1">{d.km === '<2' ? t('distance.close') : t('distance.km', { n: fmtNum(d.km) })}</Txt>
                  {d.updated_at ? <Txt v="small">{t('distance.updated', { ago: ago(d.updated_at) })}</Txt> : null}
                </>
              ) : (
                <Txt center>{!d.my_consent ? t('distance.need_you') : !d.partner_consent ? t('distance.need_partner', { name: pn }) : t('distance.need_share')}</Txt>
              )}
            </Card>
            <Toggle label={t('distance.consent')} sub={t('distance.consent_sub')} value={d.my_consent} onChange={(v) => void save({ consent: v })} />
            {d.my_consent ? <Btn label={t('distance.share_now')} busy={busy} onPress={share} /> : null}
            {denied ? (
              <>
                <Txt v="small" color={C.muted}>
                  {t('common.permission_denied')}
                </Txt>
                <Btn small kind="ghost" label={t('common.open_settings')} onPress={() => void Linking.openSettings()} />
              </>
            ) : null}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
