import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { Eyes, type Expression } from '@/ui/Eyes';
import { Btn, Logo, Txt } from '@/ui/kit';
import { C, R, S, TINT_BG, type Tint } from '@/ui/theme';

const SLIDES: { k: 'v1' | 'v2' | 'v3'; tint: Tint; ex: Expression; heart?: boolean }[] = [
  { k: 'v1', tint: 'powder', ex: 'happy', heart: true },
  { k: 'v2', tint: 'tomato', ex: 'side' },
  { k: 'v3', tint: 'lavender', ex: 'open', heart: true },
];

export default function Welcome() {
  const { width } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const list = useRef<FlatList<(typeof SLIDES)[number]>>(null);
  const next = () => {
    if (i < SLIDES.length - 1) {
      list.current?.scrollToIndex({ index: i + 1 });
      setI(i + 1);
    } else router.push('/onboarding/lang');
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top }}>
      <View style={{ paddingHorizontal: S.page, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Logo blink />
        <Btn small kind="ghost" label={t('ob.skip_tour')} onPress={() => router.push('/onboarding/lang')} />
      </View>
      <FlatList<(typeof SLIDES)[number]>
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.k}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }: { item: (typeof SLIDES)[number] }) => (
          <View style={{ width, padding: S.page, gap: S.l }}>
            <View style={{ backgroundColor: TINT_BG[item.tint], borderRadius: R.card, aspectRatio: 1.1, alignItems: 'center', justifyContent: 'center' }}>
              <Eyes expression={item.ex} heart={item.heart} width={Math.min(260, width * 0.6)} track />
            </View>
            <Txt v="h1" accessibilityRole="header">
              {t(`ob.${item.k}.title`)}
            </Txt>
            <Txt color={C.muted}>{t(`ob.${item.k}.body`)}</Txt>
          </View>
        )}
      />
      <View style={{ padding: S.page, paddingBottom: ins.bottom + S.m, gap: S.m }}>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }} accessibilityLabel={`${i + 1} / ${SLIDES.length}`}>
          {SLIDES.map((s, k) => (
            <View key={s.k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? C.ink : C.line }} />
          ))}
        </View>
        <Btn label={i < SLIDES.length - 1 ? t('common.next') : t('common.continue')} arrow onPress={next} testID="welcome-next" />
      </View>
    </View>
  );
}
