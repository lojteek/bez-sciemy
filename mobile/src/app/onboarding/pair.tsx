import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { type ApiError, post } from '@/api/client';
import { useLive } from '@/api/live';
import { fetchKey } from '@/api/query';
import { fmtDate, t } from '@/i18n';
import { askPush } from '@/lib/push';
import { useCouple } from '@/state/session';
import { Avatar, Btn, Card, errText, Field, IconBtn, Segmented, Txt, toast } from '@/ui/kit';
import { Shell } from '@/ui/Shell';
import { C, F, S } from '@/ui/theme';

type Invite = { code: string; link: string; expires_at: string };

export default function Pair() {
  const params = useLocalSearchParams<{ token?: string; code?: string }>();
  const c = useCouple();
  const [tab, setTab] = useState<'show' | 'enter'>(params.token || params.code ? 'enter' : 'show');
  const [inv, setInv] = useState<Invite | null>(null);
  const [code, setCode] = useState(params.code ?? '');
  const [preview, setPreview] = useState<{ name: string; photo: string | null } | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);
  const [solo, setSolo] = useState(false);
  const goSolo = async () => {
    setSolo(true);
    try {
      await post('/couple/start');
      await fetchKey('/couple', true);
      router.replace('/today');
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setSolo(false);
    }
  };
  const [perm, requestPerm] = useCameraPermissions();

  const make = useCallback(async () => {
    try {
      const r = await post<Invite>('/couple/invite');
      setErr(null);
      setInv(r);
    } catch (e) {
      setErr(e as ApiError);
    }
  }, []);
  useEffect(() => {
    if (tab === 'show' && !inv) void Promise.resolve().then(make);
  }, [tab, inv, make]);

  const done = useCallback(async () => {
    await fetchKey('/couple', true);
    toast(t('ob.pair.done'));
    void askPush();
    router.replace('/today');
  }, []);
  useLive((e) => {
    if (e.type === 'paired') void done();
  });
  useEffect(() => {
    if (c.data?.partner) void done();
  }, [c.data?.partner, done]);

  const body = (v: string) => (v.startsWith('http') || params.token ? { token: params.token ?? v.split('/p/')[1] } : { code: v.trim().toUpperCase() });

  const check = async (v = code) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await post<{ inviter: { name: string; photo: string | null } }>('/couple/join/preview', body(v));
      setPreview(r.inviter);
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (params.token) void Promise.resolve().then(() => check(params.token));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.token]);

  const join = async () => {
    setBusy(true);
    setErr(null);
    try {
      await post('/couple/join', body(params.token ?? code));
      await done();
    } catch (e) {
      setErr(e as ApiError);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  if (preview) {
    return (
      <Shell
        title={t('ob.pair.confirm_title', { name: preview.name })}
        body={t('ob.pair.confirm_body')}
        eyes="love"
        footer={
          <>
            <Btn label={t('ob.pair.join')} busy={busy} onPress={join} testID="pair-confirm" />
            <Btn kind="ghost" label={t('common.cancel')} onPress={() => setPreview(null)} />
          </>
        }
      >
        <View style={{ alignItems: 'center' }}>
          <Avatar name={preview.name} photo={preview.photo} size={96} />
        </View>
      </Shell>
    );
  }

  return (
    <Shell
      title={t('ob.pair.title')}
      body={t('ob.pair.body')}
      eyes={null}
      step={[3, 3]}
      footer={
        <>
          <Btn kind="outline" label={t('ob.pair.solo_neutral')} busy={solo} onPress={goSolo} testID="pair-solo" />
          <Txt v="small" color={C.muted} center>
            {t('ob.pair.solo_hint')}
          </Txt>
        </>
      }
    >
      <Segmented value={tab} onChange={setTab} options={[{ v: 'show', label: t('ob.pair.my_code') }, { v: 'enter', label: t('ob.pair.enter') }]} />
      {tab === 'show' ? (
        <Card tint="powder" style={{ alignItems: 'center', gap: S.m }}>
          {inv ? (
            <>
              <Txt v="kicker">{t('ob.pair.my_code')}</Txt>
              <Txt testID="my-code" accessibilityLabel={inv.code.split('').join(' ')} style={{ fontFamily: F.display, fontSize: 44, letterSpacing: 6, color: C.ink }} selectable>
                {inv.code}
              </Txt>
              <View style={{ backgroundColor: C.white, padding: S.m, borderRadius: 16 }} accessibilityLabel="QR">
                <QRCode value={inv.link} size={160} color={C.ink} backgroundColor={C.white} />
              </View>
              <Txt v="small" color={C.muted}>
                {t('ob.pair.expires', { time: fmtDate(inv.expires_at, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) })}
              </Txt>
              <View style={{ flexDirection: 'row', gap: S.s, alignSelf: 'stretch' }}>
                <Btn
                  style={{ flex: 1 }}
                  icon="share"
                  label={t('ob.pair.share_link')}
                  onPress={() => {
                    const message = t('ob.pair.share_msg', { link: inv.link, code: inv.code });
                    if (Platform.OS === 'web') void Clipboard.setStringAsync(message).then(() => toast(t('common.saved')));
                    else void Share.share({ message });
                  }}
                />
                <IconBtn name="copy" label="Copy" bg={C.white} onPress={() => void Clipboard.setStringAsync(inv.code).then(() => toast(inv.code))} />
                <IconBtn name="refresh" label={t('ob.pair.new_code')} bg={C.white} onPress={make} />
              </View>
              <Txt v="small" color={C.muted} center>
                {t('ob.pair.waiting')}
              </Txt>
            </>
          ) : err ? (
            <Txt color={C.tomatoDark}>{errText(err)}</Txt>
          ) : (
            <Txt>{t('common.loading')}</Txt>
          )}
        </Card>
      ) : scan && perm?.granted ? (
        <View style={{ height: 320, borderRadius: 24, overflow: 'hidden' }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              setScan(false);
              if (data.includes('/p/')) void check(data);
            }}
          />
        </View>
      ) : (
        <View style={{ gap: S.m }}>
          <Field
            testID="pair-input"
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder={t('ob.pair.enter_placeholder')}
            autoCapitalize="characters"
            autoCorrect={false}
            style={{ fontFamily: F.display, fontSize: 28, letterSpacing: 6, textAlign: 'center' }}
            error={err ? errText(err) : undefined}
          />
          <Btn label={t('ob.pair.join')} busy={busy} disabled={code.length !== 6} onPress={() => check()} testID="pair-join" />
          {Platform.OS !== 'web' ? (
            <Btn
              kind="outline"
              icon="qr"
              label={t('ob.pair.scan')}
              onPress={async () => {
                const p = perm?.granted ? perm : await requestPerm();
                if (p.granted) setScan(true);
                else toast(t('common.permission_denied'));
              }}
            />
          ) : null}
        </View>
      )}
    </Shell>
  );
}
