// Zakupy w App Store / Google Play przez expo-iap (StoreKit 2 / Play Billing).
// Uprawnienie przyznaje wyłącznie serwer po weryfikacji: iOS — podpisany JWS transakcji, Android — purchaseToken
// sprawdzany w Google Play Developer API. Transakcję kończymy (finishTransaction) dopiero po odpowiedzi serwera,
// więc zakup przerwany zamknięciem aplikacji lub brakiem internetu sklep dostarczy ponownie przy następnym starcie.
import { Platform } from 'react-native';

import { ApiError, post } from './client';
import { invalidate } from './query';

type IAP = typeof import('expo-iap');
type Purchase = import('expo-iap').Purchase;
type Waiter = { resolve: (ok: boolean) => void; reject: (e: unknown) => void };

const platform = Platform.OS === 'android' ? 'android' : 'ios';
let ready: Promise<IAP> | null = null;
const waiting = new Map<string, Waiter>();

export const storeSupported = Platform.OS === 'ios' || Platform.OS === 'android';

function iap(): Promise<IAP> {
  if (!storeSupported) return Promise.reject(new Error('store_unsupported'));
  ready ??= (async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- moduł natywny ładowany tylko na urządzeniu
    const m = require('expo-iap') as IAP;
    await m.initConnection();
    m.purchaseUpdatedListener((p) => void handle(m, p));
    m.purchaseErrorListener((e) => {
      const cancelled = e.code === 'user-cancelled';
      for (const [id, w] of waiting) {
        if (!e.productId || e.productId === id) {
          if (cancelled) w.resolve(false);
          else w.reject(new ApiError(0, 'store_error'));
          waiting.delete(id);
        }
      }
    });
    return m;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

async function handle(m: IAP, p: Purchase) {
  if (p.purchaseState !== 'purchased' || !p.purchaseToken) return; // np. „Ask to Buy” / płatność odroczona
  const w = waiting.get(p.productId);
  try {
    await post('/premium/verify', { platform, receipt: p.purchaseToken, product_id: p.productId });
    await m.finishTransaction({ purchase: p, isConsumable: false });
    invalidate('/premium');
    w?.resolve(true);
  } catch (e) {
    // zakup przypisany do innego konta też kończymy — inaczej sklep dostarczałby go w nieskończoność
    if (e instanceof ApiError && e.code === 'receipt_owned_by_other') await m.finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
    w?.reject(e);
  } finally {
    waiting.delete(p.productId);
  }
}

/** Włącza nasłuch sklepu po zalogowaniu: dokończy zakupy przerwane w poprzedniej sesji. */
export function startStore() {
  if (storeSupported) void iap().catch(() => {});
}

export async function storePrices(ids: string[]): Promise<Record<string, string>> {
  const m = await iap();
  const list = (await m.fetchProducts({ skus: ids, type: 'all' })) ?? [];
  return Object.fromEntries(list.map((p) => [p.id, p.displayPrice]));
}

/** true — kupione i zweryfikowane przez serwer; false — użytkownik anulował. */
export async function buy(sku: string, type: 'subs' | 'in-app', accountToken: string): Promise<boolean> {
  const m = await iap();
  const found = (await m.fetchProducts({ skus: [sku], type })) ?? [];
  const product = found.find((p) => p.id === sku);
  if (!product) throw new ApiError(0, 'store_product_missing');
  const done = new Promise<boolean>((resolve, reject) => waiting.set(sku, { resolve, reject }));
  if (type === 'subs') {
    const offers =
      'subscriptionOffers' in product && Array.isArray(product.subscriptionOffers)
        ? product.subscriptionOffers.filter((o) => o.offerTokenAndroid).map((o) => ({ sku, offerToken: o.offerTokenAndroid as string }))
        : [];
    await m.requestPurchase({
      type: 'subs',
      request: { apple: { sku, appAccountToken: accountToken }, google: { skus: [sku], obfuscatedAccountId: accountToken, subscriptionOffers: offers.slice(0, 1) } },
    });
  } else {
    await m.requestPurchase({ type: 'in-app', request: { apple: { sku, appAccountToken: accountToken }, google: { skus: [sku], obfuscatedAccountId: accountToken } } });
  }
  return done;
}

/** Przywracanie: wszystkie zakupy konta sklepu (także z innego urządzenia) weryfikuje serwer. */
export async function restoreStore(): Promise<{ restored: { product?: string; error?: unknown }[] }> {
  const m = await iap();
  const list = await m.getAvailablePurchases();
  const receipts = list.filter((p) => p.purchaseToken).map((p) => ({ receipt: p.purchaseToken as string, product_id: p.productId }));
  return post('/premium/restore', { platform, receipts: receipts.slice(0, 50) });
}
