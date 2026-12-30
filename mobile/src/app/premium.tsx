// Paywall. Cena pokazywana ze sklepu (StoreKit / Play Billing) — tu: adapter deweloperski (sandbox) bez płatności.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { post } from '@/api/client';
import { useFlags } from '@/api/flags';
import { invalidate, useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { Eyes } from '@/ui/Eyes';
import { Icon } from '@/ui/icons';
import { act } from '@/ui/forms';
import { Btn, Card, Header, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type St = { premium: boolean; owner: boolean; via_partner: boolean; product: string | null; expires_at: string | null; status: string | null; products: { id: string; suggested_price: string }[] };
const PNAME: Record<string, Key> = { premium_month: 'premium.month', premium_year: 'premium.year', premium_life: 'premium.life' };
// W buildzie z kluczami sklepu cena przychodzi z react-native-iap; bez nich — sandbox (tylko poza produkcją).
// O tym, czy zakup jest w ogóle możliwy, decyduje serwer (flaga `purchases`).

export default function Premium() {
  const q = useQuery<St>('/premium/status');
  const flags = useFlags();
  const [pick, setPick] = useState('premium_year');
  const [busy, setBusy] = useState(false);
  const platform = Platform.OS === 'android' ? 'android' : 'ios';
  const refresh = ['/premium', '/games', '/today', '/widgets', '/dates'];
  const buy = async () => {
    setBusy(true);
    // sandbox: paragon testowy weryfikowany po stronie serwera tak samo jak prawdziwy
    const r = await act(() => post('/premium/verify', { platform, receipt: `sandbox:${pick}:${Date.now()}` }), { refresh, ok: t('premium.active') });
    setBusy(false);
    if (r) router.back();
  };
  const restore = async () => {
    setBusy(true);
    // w sandboxie nie ma historii sklepu — przywracanie wymaga konta sklepu (urządzenie)
    const r = await act(() => post<{ restored: unknown[] }>('/premium/restore', { platform, receipts: [] }), { refresh });
    setBusy(false);
    if (r) toast(r.restored.length ? t('premium.restored') : t('premium.nothing_to_restore'));
    invalidate('/premium');
  };
  return (
    <Screen header={<Header title={t('premium.title')} />}>
      <Card tint="tomato" style={{ gap: S.m, alignItems: 'flex-start' }}>
        <Eyes expression="excited" width={120} color={C.ink} fill={C.powder} rays />
        <Txt v="h2" color={C.cream}>
          {t('premium.body')}
        </Txt>
      </Card>
      {(['premium.f1', 'premium.f2', 'premium.f3', 'premium.f4'] as Key[]).map((k) => (
        <View key={k} style={{ flexDirection: 'row', gap: S.m, alignItems: 'center' }}>
          <Icon name="check" color={C.tomato} />
          <Txt style={{ flex: 1 }}>{t(k)}</Txt>
        </View>
      ))}
      <QueryView q={q}>
        {(d) =>
          d.premium ? (
            <Card tint="butter" style={{ gap: S.s }}>
              <Txt v="h3">{d.via_partner ? t('premium.via_partner') : t('premium.active')}</Txt>
              {d.product ? <Txt>{t(PNAME[d.product] ?? 'premium.title')}</Txt> : null}
              {d.status === 'cancelled' ? <Txt v="small">{t('premium.cancelled_until')}</Txt> : null}
              <Txt v="small" color={C.muted}>
                {t('premium.manage')}
              </Txt>
            </Card>
          ) : (
            <>
              <View style={{ gap: S.s }} accessibilityRole="radiogroup">
                {d.products.map((p) => (
                  <View key={p.id} style={{ borderRadius: R.card, borderWidth: pick === p.id ? 3 : 1.5, borderColor: pick === p.id ? C.ink : C.line, backgroundColor: C.white }}>
                    <Btn kind="ghost" label={`${t(PNAME[p.id])} · ${p.suggested_price}`} onPress={() => setPick(p.id)} a11y={`${t(PNAME[p.id])}, ${p.suggested_price}`} testID={`plan-${p.id}`} />
                  </View>
                ))}
              </View>
              <Txt v="small" color={C.muted}>
                {t('premium.store_price')}
              </Txt>
              {flags.purchases_sandbox ? <Txt v="small">{t('premium.sandbox')}</Txt> : null}
              {flags.purchases ? (
                <Btn label={t('premium.buy')} busy={busy} onPress={buy} testID="premium-buy" />
              ) : (
                <Card tint="lavender" style={{ gap: S.x }}>
                  <Txt v="h3">{t('premium.soon')}</Txt>
                  <Txt v="small">{t('premium.soon_body')}</Txt>
                </Card>
              )}
              <Txt v="small" color={C.muted}>
                {t('premium.free_limits')}
              </Txt>
            </>
          )
        }
      </QueryView>
      {flags.purchases ? <Btn kind="ghost" label={t('settings.restore')} busy={busy} onPress={restore} /> : null}
      <Txt v="small" color={C.muted}>
        {t('premium.legal')}
      </Txt>
    </Screen>
  );
}
