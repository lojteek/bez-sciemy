import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { type ApiError, patch, post, upload } from '@/api/client';
import { fetchKey } from '@/api/query';
import { t } from '@/i18n';
import { useCouple } from '@/state/session';
import { Avatar, Btn, errText, Field, Txt } from '@/ui/kit';
import { Shell } from '@/ui/Shell';
import { C, S } from '@/ui/theme';

export default function Profile() {
  const c = useCouple();
  const [name, setName] = useState(c.data?.me.name ?? '');
  const [photo, setPhoto] = useState<string | null>(c.data?.me.photo ?? null);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [denied, setDenied] = useState(false);

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setDenied(true);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8, exif: false });
    if (r.canceled) return;
    setPhoto(r.assets[0].uri);
    try {
      const m = await upload(r.assets[0].uri, 'avatar');
      setMediaId(m.id);
    } catch (e) {
      setErr(e as ApiError);
    }
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await patch('/me', { name: name.trim(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(mediaId ? { photo_media_id: mediaId } : {}) });
      await post('/couple/start'); // zapewnia przestrzeń (tryb solo) przed sparowaniem
      await fetchKey('/couple', true);
      router.replace('/onboarding/date');
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={t('ob.name.title')} eyes="happy" back={false} step={[1, 3]} footer={<Btn label={t('common.next')} arrow busy={busy} disabled={!name.trim()} onPress={save} testID="profile-next" />}>
      <Field testID="name-input" value={name} onChangeText={setName} placeholder={t('ob.name.placeholder')} autoComplete="given-name" textContentType="givenName" maxLength={40} autoFocus error={err ? errText(err) : undefined} />
      <View style={{ gap: S.s }}>
        <Txt v="title">{t('ob.photo.title')}</Txt>
        <Txt v="small" color={C.muted}>
          {t('ob.photo.body')}
        </Txt>
        <Pressable accessibilityRole="button" accessibilityLabel={t('ob.photo.pick')} onPress={pick} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, minHeight: 64 }}>
          <Avatar name={name || '?'} photo={photo} size={64} />
          <Txt v="label" style={{ textDecorationLine: 'underline' }}>
            {t('ob.photo.pick')}
          </Txt>
        </Pressable>
        {denied ? (
          <Txt v="small" color={C.tomatoDark}>
            {t('common.permission_denied')}
          </Txt>
        ) : null}
      </View>
    </Shell>
  );
}
