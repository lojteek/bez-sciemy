import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { patch } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import { LANGS, LANG_NAMES, setLang, t, useLang, type Key } from '@/i18n';
import { logout, useCouple } from '@/state/session';
import { act, DateField, PhotoPick, validDay, type Picked } from '@/ui/forms';
import { Avatar, Btn, Card, Chip, Divider, Field, Header, Row, Screen, Toggle, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const CATS = ['reaction', 'mood', 'game', 'daily', 'calendar', 'letter', 'coupon', 'secret', 'capsule', 'thought', 'eat', 'garden', 'pet'] as const;

export default function Settings() {
  const c = useCouple().data;
  const me = c?.me;
  const prem = useQuery<{ premium: boolean; owner: boolean; via_partner: boolean }>('/premium/status');
  const cur = useLang();
  const [name, setName] = useState<string | null>(null);
  const [bday, setBday] = useState<string | null>(null);
  const [photo, setPhoto] = useState<Picked | null>(null);
  const n = me?.notif ?? {};
  const [quiet, setQuiet] = useState<{ from: string; to: string } | null>(null);
  const saveMe = (body: Record<string, unknown>) => act(() => patch('/me', body), { refresh: ['/couple', '/me', '/today'], ok: t('common.saved') });
  const notif = (k: string, v: unknown) => saveMe({ notif: { ...n, [k]: v } });
  const muted = new Set(n.muted ?? []);
  const qf = quiet?.from ?? String(n.quiet_from ?? 23);
  const qt = quiet?.to ?? String(n.quiet_to ?? 8);
  const hourOk = (s: string) => /^\d{1,2}$/.test(s) && Number(s) <= 23;

  return (
    <Screen header={<Header title={t('settings.title')} />}>
      <Txt v="kicker" color={C.muted}>
        {t('settings.profile')}
      </Txt>
      <Card tint="cream" border style={{ gap: S.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
          <Avatar name={me?.name ?? ''} photo={photo?.uri ?? me?.photo} size={64} tint={C.butter} />
          <View style={{ flex: 1 }}>
            <PhotoPick value={null} onChange={(p) => p && (setPhoto(p), void saveMe({ photo_media_id: p.id }))} label={t('settings.change_photo')} aspect={[1, 1]} />
          </View>
        </View>
        <Field label={t('settings.name')} value={name ?? me?.name ?? ''} onChangeText={setName} maxLength={40} />
        <DateField label={t('settings.birthday')} value={bday ?? me?.birthday ?? ''} onChange={setBday} />
        {(name !== null && name.trim() && name !== me?.name) || (bday !== null && validDay(bday) && bday !== me?.birthday) ? (
          <Btn small label={t('common.save')} onPress={async () => (await saveMe({ ...(name ? { name: name.trim() } : {}), ...(bday && validDay(bday) ? { birthday: bday } : {}) })) && (setName(null), setBday(null))} />
        ) : null}
        <Row icon="eye" label={t('feat.eyes')} onPress={() => router.push('/us/eyes')} />
        <Row icon="brush" label={t('season.title')} onPress={() => router.push('/settings/theme')} />
      </Card>

      <Txt v="kicker" color={C.muted}>
        {t('settings.couple')}
      </Txt>
      <Card tint="cream" border style={{ gap: 0 }}>
        <Row icon="heart" label={c?.partner ? t('settings.couple_with', { name: c.partner.name }) : t('common.waiting_partner')} onPress={() => router.push('/settings/couple')} />
        <Row icon="star" label={t('settings.premium')} sub={prem.data?.premium ? (prem.data.via_partner ? t('premium.via_partner') : t('premium.active')) : undefined} onPress={() => router.push('/premium')} />
      </Card>

      <Txt v="kicker" color={C.muted}>
        {t('settings.language')}
      </Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
        {LANGS.map((l) => (
          <Chip
            key={l}
            label={LANG_NAMES[l]}
            on={cur === l}
            onPress={async () => {
              setLang(l);
              await saveMe({ locale: l });
              invalidate(['/games', '/today', '/daily', '/dates']);
            }}
          />
        ))}
      </View>

      <Txt v="kicker" color={C.muted}>
        {t('settings.notifications')}
      </Txt>
      <Card tint="cream" border style={{ gap: S.s }}>
        <Txt v="title">{t('settings.quiet')}</Txt>
        <View style={{ flexDirection: 'row', gap: S.s, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Field label={t('settings.from_h')} value={qf} onChangeText={(v) => setQuiet({ from: v.replace(/\D/g, ''), to: qt })} keyboardType="number-pad" maxLength={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('settings.to_h')} value={qt} onChangeText={(v) => setQuiet({ from: qf, to: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={2} />
          </View>
          <Btn small label={t('common.save')} disabled={!quiet || !hourOk(qf) || !hourOk(qt)} onPress={async () => (await saveMe({ notif: { ...n, quiet_from: Number(qf), quiet_to: Number(qt) } })) && setQuiet(null)} />
        </View>
        <Txt v="small" color={C.muted}>
          {t('settings.quiet_range', { from: qf, to: qt })}
        </Txt>
        <Divider />
        <Toggle label={t('settings.hide_lock')} sub={t('settings.hide_lock_sub')} value={n.hide_lock !== false} onChange={(v) => void notif('hide_lock', v)} />
        <Divider />
        <Txt v="title">{t('settings.muted')}</Txt>
        {CATS.map((k) => (
          <Toggle key={k} label={t(`notif.${k}` as Key)} value={!muted.has(k)} onChange={(v) => void notif('muted', v ? [...muted].filter((x) => x !== k) : [...muted, k])} />
        ))}
      </Card>

      <Txt v="kicker" color={C.muted}>
        {t('settings.privacy')}
      </Txt>
      <Card tint="cream" border style={{ gap: 0 }}>
        <Row icon="lock" label={t('settings.privacy_center')} onPress={() => router.push('/settings/privacy')} />
      </Card>

      <Btn
        kind="outline"
        label={t('settings.logout')}
        onPress={async () => {
          await logout();
          router.replace('/welcome');
        }}
      />
      {me?.is_demo ? (
        <Txt v="small" color={C.muted} center>
          {t('settings.demo')}
        </Txt>
      ) : null}
      <Txt v="small" color={C.muted} center>
        {t('settings.version', { v: Constants.expoConfig?.version ?? '0.1.0' })}
      </Txt>
    </Screen>
  );
}
