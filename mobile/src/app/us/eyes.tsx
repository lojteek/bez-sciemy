import { useState } from 'react';
import { View } from 'react-native';

import { patch } from '@/api/client';
import { t, type Key } from '@/i18n';
import { useCouple } from '@/state/session';
import { Eyes, type EyeConfig } from '@/ui/Eyes';
import { act } from '@/ui/forms';
import { Btn, Card, Chip, Header, Screen, Toggle, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const OPTIONS: Record<string, string[]> = {
  shape: ['round', 'almond', 'sleepy', 'wide'],
  pupil: ['dot', 'big', 'side'],
  brows: ['none', 'soft', 'arched', 'bold', 'worried'],
  lashes: ['none', 'short', 'long', 'flutter'],
  glasses: ['none', 'round', 'square', 'sun'],
  accessory: ['none', 'heart', 'sparkle', 'bow', 'freckles', 'blush'],
  color: ['ink', 'tomato', 'lavender', 'powder', 'butter'],
};
const EXPR = ['open', 'side', 'excited', 'sleepy'] as const;

export default function EyesEditor() {
  const me = useCouple().data?.me;
  const [cfg, setCfg] = useState<Record<string, string | boolean>>(() => ({
    shape: 'round',
    pupil: 'dot',
    brows: 'soft',
    lashes: 'short',
    glasses: 'none',
    accessory: 'none',
    color: 'ink',
    gaze_share: false,
    ...(me?.eyes ?? {}),
  }));
  const [ex, setEx] = useState<(typeof EXPR)[number]>('open');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    await act(() => patch('/me', { eyes: cfg }), { refresh: ['/couple', '/me', '/today'], ok: t('common.saved') });
    setBusy(false);
  };
  return (
    <Screen header={<Header title={t('feat.eyes')} />}>
      <Card tint="powder" style={{ alignItems: 'center', gap: S.m, paddingVertical: S.xl }}>
        <Eyes expression={ex} width={220} config={cfg as EyeConfig} blink track label={t('eyes.preview')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.s }}>
          {EXPR.map((e) => (
            <Chip key={e} label={t(`eyes.ex.${e}` as Key)} on={ex === e} tint="butter" onPress={() => setEx(e)} />
          ))}
        </View>
      </Card>
      {Object.entries(OPTIONS).map(([k, vs]) => (
        <View key={k} style={{ gap: S.s }}>
          <Txt v="kicker" color={C.muted}>
            {t(`eyes.${k}` as Key)}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
            {vs.map((v) => (
              <Chip key={v} label={t(`eyes.${k}.${v}` as Key)} on={cfg[k] === v} onPress={() => setCfg({ ...cfg, [k]: v })} />
            ))}
          </View>
        </View>
      ))}
      <Toggle label={t('eyes.gaze_share')} sub={t('eyes.gaze_share_sub')} value={!!cfg.gaze_share} onChange={(v) => setCfg({ ...cfg, gaze_share: v })} />
      <Btn label={t('common.save')} busy={busy} onPress={save} testID="eyes-save" />
      <Btn kind="ghost" label={t('eyes.reset')} onPress={() => setCfg({ shape: 'round', pupil: 'dot', brows: 'soft', lashes: 'short', glasses: 'none', accessory: 'none', color: 'ink', gaze_share: false })} />
    </Screen>
  );
}
