import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useState } from 'react';
import { Platform } from 'react-native';

import { get, post } from '@/api/client';
import { clearAll, useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { logout, useCouple } from '@/state/session';
import { act, confirmAsk } from '@/ui/forms';
import { Btn, Card, Field, Header, Screen, Toggle, Txt, toast } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function Privacy() {
  const me = useCouple().data?.me;
  const ret = useQuery<{ policy: Record<string, number | string | null> }>('/privacy/retention');
  const [incl, setIncl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState('');
  const adult = !!me?.adult;

  const exportData = async () => {
    setBusy(true);
    const data = await act(() => get<unknown>(`/privacy/export?include_private=${incl}`));
    setBusy(false);
    if (!data) return;
    const json = JSON.stringify(data, null, 2);
    try {
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        a.download = 'bez-sciemy-export.json';
        a.click();
      } else {
        const f = new File(Paths.cache, 'bez-sciemy-export.json');
        f.write(json);
        await Sharing.shareAsync(f.uri, { mimeType: 'application/json' });
      }
    } catch {
      toast(t('common.error'));
    }
  };
  return (
    <Screen header={<Header title={t('settings.privacy')} />}>
      <Card tint="lavender" style={{ gap: S.s }}>
        <Txt v="title">{t('settings.adult')}</Txt>
        <Txt v="small">{t('settings.adult_body')}</Txt>
        {adult ? (
          <Btn small kind="outline" label={t('settings.adult_off')} onPress={() => void act(() => post('/me/adult-consent', { withdraw: true }), { refresh: ['/couple', '/me', '/games'] })} />
        ) : (
          <Btn
            small
            label={t('settings.adult_on')}
            onPress={async () =>
              (await confirmAsk(t('settings.adult'), t('settings.adult_body'), t('common.confirm'), false)) &&
              act(() => post('/me/adult-consent', { confirm: true, age_confirmed: true }), { refresh: ['/couple', '/me', '/games'] })
            }
          />
        )}
      </Card>
      <Card tint="cream" border style={{ gap: S.s }}>
        <Txt v="title">{t('settings.export')}</Txt>
        <Txt v="small" color={C.muted}>
          {t('settings.export_body')}
        </Txt>
        <Toggle label={t('settings.export_include')} sub={t('settings.export_include_sub')} value={incl} onChange={setIncl} />
        <Btn label={t('settings.export')} busy={busy} onPress={exportData} />
      </Card>
      <Card tint="cream" border style={{ gap: S.s }}>
        <Txt v="title">{t('settings.retention')}</Txt>
        <Txt v="small">{t('settings.retention_body')}</Txt>
        {Object.entries(ret.data?.policy ?? {}).map(([k, v]) => (
          <Txt key={k + String(v)} v="small" color={C.muted}>
            {'• ' + t(`retention.${k}` as Key)}
          </Txt>
        ))}
      </Card>
      <Card tint="powder" style={{ gap: S.s }}>
        <Txt v="title">{t('settings.delete')}</Txt>
        <Txt v="small">{t('settings.delete_body')}</Txt>
        <Field label={t('settings.delete_type')} value={del} onChangeText={setDel} autoCapitalize="characters" />
        <Btn
          kind="tomato"
          label={t('settings.delete')}
          disabled={del.trim().toUpperCase() !== 'DELETE'}
          onPress={async () => {
            if (!(await confirmAsk(t('settings.delete'), t('settings.delete_body'), t('settings.delete')))) return;
            if (await act(() => post('/privacy/delete-account', { confirm: 'DELETE' }))) {
              clearAll();
              await logout();
              router.replace('/welcome');
            }
          }}
          testID="delete-account"
        />
      </Card>
    </Screen>
  );
}
