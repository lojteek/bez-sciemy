// Wspólne elementy ekranów „My”: wykonanie akcji z błędem/cofnięciem, potwierdzenie, wybór zdjęcia, pola daty i kwoty.
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Image, Linking, Platform, Pressable, View } from 'react-native';

import { ApiError, upload } from '@/api/client';
import { invalidate } from '@/api/query';
import { t } from '@/i18n';
import { Icon } from './icons';
import { Btn, errText, Field, Txt, toast } from './kit';
import { C, R, S } from './theme';

/** Uruchamia akcję; przy błędzie pokazuje komunikat (z ponowieniem), przy sukcesie odświeża klucze. */
export async function act<R>(fn: () => Promise<R>, o: { refresh?: string | string[]; ok?: string; undo?: () => Promise<unknown> } = {}): Promise<R | undefined> {
  try {
    const r = await fn();
    if (o.refresh) invalidate(o.refresh);
    if (o.ok) toast(o.ok, o.undo ? () => void o.undo!().then(() => o.refresh && invalidate(o.refresh)) : undefined);
    return r;
  } catch (e) {
    toast(errText(e instanceof ApiError ? e : new ApiError(0, 'offline')));
    return undefined;
  }
}

export function confirmAsk(title: string, body: string, yes: string, destructive = true): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm ? globalThis.confirm(`${title}\n\n${body}`) : true);
  return new Promise((res) =>
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel', onPress: () => res(false) },
      { text: yes, style: destructive ? 'destructive' : 'default', onPress: () => res(true) },
    ]),
  );
}

export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + 'T12:00:00').getTime()) && new Date(s + 'T12:00:00').toISOString().slice(0, 10) === s;

export function DateField({ label, value, onChange, testID }: { label: string; value: string; onChange: (v: string) => void; testID?: string }) {
  const bad = !!value && !validDay(value);
  return <Field label={label} value={value} onChangeText={onChange} placeholder="RRRR-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} error={bad ? t('form.date_invalid') : undefined} testID={testID} />;
}

/** Kwota w jednostkach głównych → grosze. Akceptuje przecinek. */
export const toMinor = (s: string) => {
  const n = Number(s.replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

export type Picked = { id: string; uri: string };

/** Wybór zdjęcia z galerii z obsługą odmowy uprawnienia; wysyła na serwer (EXIF usuwany po stronie serwera). */
export function PhotoPick({ value, onChange, label = t('form.add_photo'), aspect }: { value: Picked | null; onChange: (p: Picked | null) => void; label?: string; aspect?: [number, number] }) {
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setDenied(true);
    setDenied(false);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: !!aspect, aspect, quality: 0.8, exif: false });
    if (r.canceled) return;
    setBusy(true);
    try {
      const m = await upload(r.assets[0].uri, 'photo');
      onChange({ id: m.id, uri: r.assets[0].uri });
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: S.s }}>
      {value ? (
        <View>
          <Image source={{ uri: value.uri }} style={{ width: '100%', aspectRatio: aspect ? aspect[0] / aspect[1] : 4 / 3, borderRadius: R.card, backgroundColor: C.line }} accessibilityIgnoresInvertColors />
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.delete')} onPress={() => onChange(null)} style={{ position: 'absolute', top: S.s, right: S.s, width: 44, height: 44, borderRadius: 22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" color={C.cream} size={20} />
          </Pressable>
        </View>
      ) : (
        <Btn kind="ghost" icon="photo" label={label} busy={busy} onPress={pick} />
      )}
      {denied ? (
        <View style={{ gap: S.s }}>
          <Txt v="small" color={C.muted}>
            {t('common.permission_denied')}
          </Txt>
          <Btn kind="ghost" small label={t('common.open_settings')} onPress={() => void Linking.openSettings()} />
        </View>
      ) : null}
    </View>
  );
}
