import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { post, uuid } from '@/api/client';
import { t } from '@/i18n';
import { Eyes, type Expression } from '@/ui/Eyes';
import { Btn, errText, Header, Progress, Txt, tap, toast } from '@/ui/kit';
import { C, R, S, TINT_BG, type Tint } from '@/ui/theme';

const KINDS: { k: 'kiss' | 'hug' | 'heart' | 'miss'; tint: Tint; ex: Expression }[] = [
  { k: 'kiss', tint: 'tomato', ex: 'love' },
  { k: 'hug', tint: 'butter', ex: 'happy' },
  { k: 'heart', tint: 'powder', ex: 'love' },
  { k: 'miss', tint: 'lavender', ex: 'worried' },
];
const HOLD = 700;

export default function React() {
  const ins = useSafeAreaInsets();
  const [hold, setHold] = useState(0);
  const start = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const send = async (kind: string, hold_ms?: number) => {
    try {
      await post('/reactions', { kind, idem: uuid(), ...(hold_ms ? { hold_ms } : {}) });
      toast(t('react.sent'));
      router.back();
    } catch (e) {
      toast(errText(e as never));
    }
  };
  const down = () => {
    start.current = Date.now();
    timer.current = setInterval(() => setHold(Math.min(1, (Date.now() - start.current) / HOLD)), 30);
  };
  const up = () => {
    if (timer.current) clearInterval(timer.current);
    const ms = Date.now() - start.current;
    setHold(0);
    if (ms >= HOLD) void send('miss', ms);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top }}>
      <Header title={t('react.title')} />
      <View style={{ padding: S.page, gap: S.m, flexDirection: 'row', flexWrap: 'wrap' }}>
        {KINDS.map((x) =>
          x.k === 'miss' ? (
            <Pressable
              key={x.k}
              accessibilityRole="button"
              accessibilityLabel={`${t('react.miss')}. ${t('react.hold')}`}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={() => void send('miss', HOLD)}
              onPressIn={down}
              onPressOut={up}
              style={{ width: '47%', aspectRatio: 1, backgroundColor: TINT_BG[x.tint], borderRadius: R.card, padding: S.m, justifyContent: 'space-between' }}
            >
              <Eyes expression={x.ex} heart width={120} />
              <View style={{ gap: S.s }}>
                <Txt v="title">{t('react.miss')}</Txt>
                <Txt v="small">{t('react.hold')}</Txt>
                <Progress value={hold} />
              </View>
            </Pressable>
          ) : (
            <Pressable
              key={x.k}
              accessibilityRole="button"
              accessibilityLabel={t(`react.${x.k}`)}
              onPress={() => {
                tap();
                void send(x.k);
              }}
              style={({ pressed }) => ({ width: '47%', aspectRatio: 1, backgroundColor: TINT_BG[x.tint], borderRadius: R.card, padding: S.m, justifyContent: 'space-between', transform: [{ scale: pressed ? 0.97 : 1 }] })}
            >
              <Eyes expression={x.ex} heart={x.k !== 'hug'} width={120} />
              <Txt v="title">{t(`react.${x.k}`)}</Txt>
            </Pressable>
          ),
        )}
      </View>
      <View style={{ paddingHorizontal: S.page }}>
        <Btn kind="tomato" icon="touch" label={t('react.love_touch')} onPress={() => router.replace('/love-touch')} />
      </View>
    </View>
  );
}
