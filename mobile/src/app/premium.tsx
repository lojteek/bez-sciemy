// Paywall. Cena i płatność ze sklepu (StoreKit 2 / Play Billing przez expo-iap); poza produkcją — adapter sandbox.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { post } from '@/api/client';
import { useFlags } from '@/api/flags';
import { invalidate, useQuery } from '@/api/query';
import { buy as storeBuy, restoreStore, storePrices, storeSupported } from '@/api/store';
import { t, type Key } from '@/i18n';
import { Eyes } from '@/ui/Eyes';
import { Icon } from '@/ui/icons';
import { act } from '@/ui/forms';
import { Btn, Card, Header, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Prod = { id: string; store_id: string; type: 'subs' | 'in-app'; suggested_price: string };
type St = { premium: boolean; owner: boolean; via_partner: boolean; product: string | null; expires_at: string | null; status: string | null; products: Prod[]; account_token: string };
const PNAME: Record<string, Key> = { premium_month: 'premium.month', premium_year: 'premium.year', premium_life: 'premium.life' };
// O tym, czy zakup jest w ogóle możliwy, decyduje serwer (flagi `purchases_ios` / `purchases_android`).

export default function Premium() {
  const q = useQuery<St>('/premium/status');
  const flags = useFlags();
  const [pick, setPick] = useState('premium_year');
  const [busy, setBusy] = useState(false);
  // blokada synchroniczna: stan `busy` zmienia się dopiero po renderze, a szybkie kliknięcia przychodzą wcześniej
  const lock = useRef(false);
  const once = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const platform = Platform.OS === 'android' ? 'android' : 'ios';
  const sandbox = flags.purchases_sandbox;
  const store = !sandbox && storeSupported && (platform === 'ios' ? flags.purchases_ios : flags.purchases_android);
  const canBuy = sandbox || store;
  const [prices, setPrices] = useState<Record<string, string>>({});
  const ids = q.data?.products.map((p) => p.store_id).join(',') ?? '';
  useEffect(() => {
    if (store && ids)
      void storePrices(ids.split(','))
        .then(setPrices)
        .catch(() => {});
  }, [store, ids]);
  const price = (p: Prod) => prices[p.store_id] ?? (store ? '' : p.suggested_price);
  const refresh = ['/premium', '/games', '/today', '/widgets', '/dates'];
  const buy = () =>
    once(async () => {
      const d = q.data;
      const p = d?.products.find((x) => x.id === pick);
      if (!d || !p) return;
      // sandbox: paragon testowy weryfikowany po stronie serwera tak samo jak prawdziwy
      const r = await act(() => (store ? storeBuy(p.store_id, p.type, d.account_token) : post('/premium/verify', { platform, receipt: `sandbox:${pick}:${Date.now()}` }).then(() => true)), { refresh });
      if (r) {
        toast(t('premium.active'));
        router.back();
      }
    });
  const restore = () =>
    once(async () => {
      // sandbox nie ma historii sklepu; w sklepie — wszystkie zakupy konta Apple / Google, weryfikowane przez serwer
      const r = await act(() => (store ? restoreStore() : post<{ restored: { product?: string }[] }>('/premium/restore', { platform, receipts: [] })), { refresh });
      if (r) toast(r.restored.some((x) => x.product) ? t('premium.restored') : t('premium.nothing_to_restore'));
      invalidate('/premium');
    });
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
                    <Btn
                      kind="ghost"
                      label={price(p) ? `${t(PNAME[p.id])} · ${price(p)}` : t(PNAME[p.id])}
                      onPress={() => setPick(p.id)}
                      a11y={price(p) ? `${t(PNAME[p.id])}, ${price(p)}` : t(PNAME[p.id])}
                      testID={`plan-${p.id}`}
                    />
                  </View>
                ))}
              </View>
              <Txt v="small" color={C.muted}>
                {t('premium.store_price')}
              </Txt>
              {flags.purchases_sandbox ? <Txt v="small">{t('premium.sandbox')}</Txt> : null}
              {canBuy ? (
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
      {canBuy ? <Btn kind="ghost" label={t('settings.restore')} busy={busy} onPress={restore} /> : null}
      <Txt v="small" color={C.muted}>
        {t('premium.legal')}
      </Txt>
    </Screen>
  );
}
