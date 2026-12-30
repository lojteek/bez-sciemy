// Nagrywanie i odtwarzanie wiadomości głosowych (Prywatne radio). Mikrofon działa wyłącznie podczas nagrania.
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { t } from '@/i18n';
import { Btn, IconBtn, Txt } from './kit';
import { C, S } from './theme';

const MAX_S = 120;

export function Recorder({ onDone }: { onDone: (uri: string, seconds: number) => void }) {
  const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const st = useAudioRecorderState(rec, 250);
  const [denied, setDenied] = useState(false);
  const start = async () => {
    const p = await requestRecordingPermissionsAsync();
    if (!p.granted) return setDenied(true);
    setDenied(false);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await rec.prepareToRecordAsync();
    rec.record({ forDuration: MAX_S });
  };
  const stop = async () => {
    await rec.stop();
    await setAudioModeAsync({ allowsRecording: false });
    if (rec.uri) onDone(rec.uri, Math.round(st.durationMillis / 1000));
  };
  const secs = Math.floor(st.durationMillis / 1000);
  return (
    <View style={{ gap: S.s }}>
      {st.isRecording ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: C.tomato }} />
          <Txt v="title" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {t('voice.recording', { s: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` })}
          </Txt>
          <Btn small kind="ink" label={t('voice.stop')} onPress={stop} testID="voice-stop" />
        </View>
      ) : (
        <Btn kind="tomato" icon="mic" label={t('voice.record')} onPress={start} testID="voice-record" />
      )}
      {denied ? (
        <View style={{ gap: S.s }}>
          <Txt v="small" color={C.muted}>
            {t('voice.denied')}
          </Txt>
          <Btn kind="ghost" small label={t('common.open_settings')} onPress={() => void Linking.openSettings()} />
        </View>
      ) : null}
    </View>
  );
}

export function Player({ uri }: { uri: string }) {
  const p = useAudioPlayer(uri);
  const s = useAudioPlayerStatus(p);
  const pos = Math.floor(s.currentTime);
  const dur = Math.floor(s.duration || 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
      <IconBtn
        name={s.playing ? 'pause' : 'play'}
        label={s.playing ? t('voice.pause') : t('voice.play')}
        bg={C.ink}
        color={C.cream}
        onPress={() => {
          if (s.playing) p.pause();
          else {
            if (s.didJustFinish || (dur && pos >= dur)) void p.seekTo(0);
            p.play();
          }
        }}
      />
      <Txt v="small">
        {pos}s / {dur}s
      </Txt>
    </View>
  );
}
