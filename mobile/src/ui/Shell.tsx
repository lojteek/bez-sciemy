import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { Eyes, type Expression } from './Eyes';
import { IconBtn, Txt } from './kit';
import { C, S } from './theme';

/** Rama ekranu onboardingu: nagłówek, oczy, tytuł, treść, przycisk na dole. */
export function Shell({
  title,
  body,
  children,
  footer,
  eyes = 'open',
  back = true,
  step,
  bg = C.cream,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
  footer?: ReactNode;
  eyes?: Expression | null;
  back?: boolean;
  step?: [number, number];
  bg?: string;
}) {
  const ins = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: ins.top, height: ins.top + 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.s }}>
        {back ? <IconBtn name="back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} /> : null}
        <View style={{ flex: 1 }} />
        {step ? (
          <Txt v="small" color={C.muted} style={{ marginRight: S.m }}>
            {step[0]} / {step[1]}
          </Txt>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.l, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {eyes ? <Eyes expression={eyes} width={150} track /> : null}
        <View style={{ gap: S.s }}>
          <Txt v="h1" accessibilityRole="header">
            {title}
          </Txt>
          {body ? <Txt color={C.muted}>{body}</Txt> : null}
        </View>
        {children}
      </ScrollView>
      {footer ? <View style={{ padding: S.page, paddingBottom: ins.bottom + S.m, gap: S.s }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}
