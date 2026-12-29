import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  type TextProps,
  TextInput,
  type TextInputProps,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ApiError } from '@/api/client';
import { type Key, t } from '@/i18n';
import { Eyes } from './Eyes';
import { Icon, type IconName } from './icons';
import { C, F, HIT, R, S, T, TINT_BG, TINT_FG, type Tint } from './theme';

export const tap = () => {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
};

type TP = TextProps & { v?: keyof typeof T; color?: string; center?: boolean; style?: TextStyle | TextStyle[] };
export function Txt({ v = 'body', color = C.ink, center, style, ...p }: TP) {
  return <Text maxFontSizeMultiplier={1.8} {...p} style={[T[v], { color }, center && { textAlign: 'center' }, style]} />;
}

export function Logo({ color = C.ink }: { color?: string }) {
  return (
    <Text accessibilityRole="header" accessibilityLabel="Bez ściemy" style={[T.logo, { color }]} maxFontSizeMultiplier={1.4}>
      bez ściemy<Text style={{ color: C.tomato }}>.</Text>
    </Text>
  );
}

type BtnKind = 'ink' | 'tomato' | 'cream' | 'outline' | 'ghost' | 'white';
export function Btn({
  label,
  onPress,
  kind = 'ink',
  icon,
  arrow,
  busy,
  disabled,
  style,
  small,
  a11y,
  testID,
}: {
  label: string;
  onPress?: () => void;
  kind?: BtnKind;
  icon?: IconName;
  arrow?: boolean;
  busy?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  small?: boolean;
  a11y?: string;
  testID?: string;
}) {
  const bg = { ink: C.ink, tomato: C.tomato, cream: C.cream, outline: 'transparent', ghost: 'transparent', white: C.white }[kind];
  const fg = kind === 'ink' ? C.cream : C.ink;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          minHeight: small ? 44 : 56,
          paddingHorizontal: small ? S.m : S.l,
          borderRadius: R.pill,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: S.s,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        kind === 'outline' && { borderWidth: 2, borderColor: C.ink },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <Text style={[small ? T.label : T.title, { color: fg, fontFamily: F.heavy }]} maxFontSizeMultiplier={1.5}>
            {label}
          </Text>
          {arrow ? <Icon name="arrow" size={20} color={fg} /> : null}
        </>
      )}
    </Pressable>
  );
}

export function IconBtn({ name, onPress, label, color = C.ink, bg, size = 24, style }: { name: IconName; onPress: () => void; label: string; color?: string; bg?: string; size?: number; style?: ViewStyle }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ width: HIT, height: HIT, borderRadius: HIT / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: pressed ? 0.6 : 1 }, style]}
    >
      <Icon name={name} size={size} color={color} />
    </Pressable>
  );
}

export function Card({ tint = 'cream', children, style, onPress, a11y, border, testID }: { tint?: Tint; children: ReactNode; style?: ViewStyle; onPress?: () => void; a11y?: string; border?: boolean; testID?: string }) {
  const s: ViewStyle = { backgroundColor: TINT_BG[tint], borderRadius: R.card, padding: S.page, ...(border ? { borderWidth: 1.5, borderColor: C.line } : null) };
  if (!onPress) return <View testID={testID} style={[s, style]}>{children}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s, style, { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

export const fg = (tint: Tint) => TINT_FG[tint];

export function Screen({
  children,
  scroll = true,
  bg = C.cream,
  pad = true,
  header,
  refresh,
  bottom = true,
}: {
  children: ReactNode;
  scroll?: boolean;
  bg?: string;
  pad?: boolean;
  header?: ReactNode;
  refresh?: () => void;
  bottom?: boolean;
}) {
  const ins = useSafeAreaInsets();
  const inner = { paddingHorizontal: pad ? S.page : 0, paddingBottom: bottom ? ins.bottom + S.xl : S.m, gap: S.m };
  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: ins.top }}>
      {header}
      {scroll ? (
        <ScrollView contentContainerStyle={[inner, { paddingTop: S.s }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
      {refresh ? null : null}
    </View>
  );
}

export function Header({ title, back = true, right, color = C.ink, onBack }: { title?: string; back?: boolean; right?: ReactNode; color?: string; onBack?: () => void }) {
  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.s, gap: S.s }}>
      {back ? <IconBtn name="back" label={t('common.back')} color={color} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} /> : <View style={{ width: S.m }} />}
      <Txt v="title" color={color} style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
        {title ?? ''}
      </Txt>
      {right}
    </View>
  );
}

export function Loading({ label, color = C.ink }: { label?: string; color?: string }) {
  return (
    <View style={{ padding: S.xl, alignItems: 'center', gap: S.m }} accessibilityLiveRegion="polite" accessibilityLabel={label ?? t('common.loading')}>
      <Eyes expression="side" width={96} color={color} />
      <Txt v="small" color={color}>
        {label ?? t('common.loading')}
      </Txt>
    </View>
  );
}

export const errText = (e?: ApiError | null) => {
  if (!e) return '';
  const k = ('err.' + e.code) as Key;
  const s = t(k);
  return s === k ? t('err.default') : s;
};

export function ErrorView({ error, onRetry, color = C.ink }: { error?: ApiError | null; onRetry?: () => void; color?: string }) {
  return (
    <View style={{ padding: S.l, alignItems: 'center', gap: S.m }} accessibilityLiveRegion="assertive">
      <Eyes expression="worried" width={110} color={color} blink={false} />
      <Txt center color={color}>
        {error?.offline ? t('err.offline') : errText(error)}
      </Txt>
      {onRetry ? <Btn small kind="outline" label={t('common.retry')} onPress={onRetry} /> : null}
    </View>
  );
}

export function Empty({ text, cta, onPress, expression = 'side' }: { text: string; cta?: string; onPress?: () => void; expression?: 'side' | 'open' | 'sleepy' }) {
  return (
    <View style={{ padding: S.l, alignItems: 'center', gap: S.m }}>
      <Eyes expression={expression} width={110} />
      <Txt center color={C.muted}>
        {text}
      </Txt>
      {cta && onPress ? <Btn small label={cta} onPress={onPress} /> : null}
    </View>
  );
}

export function OfflineBanner({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.butter, borderRadius: R.input, padding: S.m, flexDirection: 'row', gap: S.s, alignItems: 'center' }}>
      <Icon name="cloud" size={20} color={C.ink} />
      <Txt v="small" style={{ flex: 1 }}>
        {t('common.offline')}
      </Txt>
    </View>
  );
}

/** Async stan zapytania: ładowanie / błąd / pusto / dane. */
export function QueryView<T>({ q, children, empty, color }: { q: { data?: T; error?: ApiError; loading: boolean; refetch: () => void; offline?: boolean }; children: (d: T) => ReactNode; empty?: (d: T) => boolean; color?: string }) {
  if (q.loading) return <Loading color={color} />;
  if (q.error && !q.data) return <ErrorView error={q.error} onRetry={q.refetch} color={color} />;
  if (!q.data) return <Loading color={color} />;
  if (empty?.(q.data)) return <Empty text={t('common.empty')} />;
  return (
    <>
      <OfflineBanner show={!!q.offline} />
      {children(q.data)}
    </>
  );
}

export function Row({ icon, label, sub, onPress, right, tint, a11y, chevron = true }: { icon?: IconName; label: string; sub?: string; onPress?: () => void; right?: ReactNode; tint?: string; a11y?: string; chevron?: boolean }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={a11y ?? (sub ? `${label}, ${sub}` : label)}
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.s, opacity: pressed ? 0.6 : 1 })}
    >
      {icon ? (
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint ?? C.white, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={22} color={C.ink} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt v="title">{label}</Txt>
        {sub ? (
          <Txt v="small" color={C.muted}>
            {sub}
          </Txt>
        ) : null}
      </View>
      {right ?? (onPress && chevron ? <Icon name="chevron" size={20} color={C.muted} /> : null)}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: 1.5, backgroundColor: C.line }} />;
}

export function Segmented<V extends string>({ value, options, onChange, a11y }: { value: V; options: { v: V; label: string }[]; onChange: (v: V) => void; a11y?: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={a11y} style={{ flexDirection: 'row', backgroundColor: C.white, borderRadius: R.pill, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable
            key={o.v}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => {
              tap();
              onChange(o.v);
            }}
            style={{ flex: 1, minHeight: 44, borderRadius: R.pill, backgroundColor: on ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.s }}
          >
            <Txt v="label" color={on ? C.cream : C.ink} style={{ fontFamily: F.bodySemi }} numberOfLines={1}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, value, onChange, sub }: { label: string; value: boolean; onChange: (v: boolean) => void; sub?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: S.m }}>
      <View style={{ flex: 1 }}>
        <Txt v="title">{label}</Txt>
        {sub ? (
          <Txt v="small" color={C.muted}>
            {sub}
          </Txt>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={(v) => {
          tap();
          onChange(v);
        }}
        trackColor={{ true: C.tomato, false: C.line }}
        thumbColor={C.white}
        {...(Platform.OS === 'web' ? { activeThumbColor: C.white } : {})}
      />
    </View>
  );
}

export function Field(p: TextInputProps & { label?: string; error?: string }) {
  const { label, error, style, ...rest } = p;
  return (
    <View style={{ gap: S.s }}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <TextInput
        placeholderTextColor={C.dim}
        accessibilityLabel={label ?? p.placeholder}
        maxFontSizeMultiplier={1.6}
        {...rest}
        style={[
          { minHeight: 56, borderRadius: R.input, backgroundColor: C.white, paddingHorizontal: S.m, fontFamily: F.bodyMed, fontSize: 17, color: C.ink, borderWidth: 2, borderColor: error ? C.tomato : 'transparent' },
          p.multiline && { minHeight: 120, paddingTop: S.m, textAlignVertical: 'top' },
          style as TextStyle,
        ]}
      />
      {error ? (
        <Txt v="small" color={C.tomatoDark} accessibilityLiveRegion="polite">
          {error}
        </Txt>
      ) : null}
    </View>
  );
}

export function Chip({ label, on, onPress, tint = 'powder' }: { label: string; on?: boolean; onPress?: () => void; tint?: Tint }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={{ minHeight: 40, paddingHorizontal: S.m, borderRadius: R.pill, justifyContent: 'center', backgroundColor: on ? C.ink : TINT_BG[tint] }}
    >
      <Txt v="label" color={on ? C.cream : C.ink} style={{ fontFamily: F.bodySemi }}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function Progress({ value, color = C.ink, bg = 'rgba(20,20,20,0.12)', h = 8 }: { value: number; color?: string; bg?: string; h?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={{ height: h, backgroundColor: bg, borderRadius: h }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: h, backgroundColor: color, borderRadius: h }} />
    </View>
  );
}

export function Segments({ n, at, color = C.ink, dim = 'rgba(20,20,20,0.18)' }: { n: number; at: number; color?: string; dim?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: n, now: at + 1 }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= at ? color : dim }} />
      ))}
    </View>
  );
}

export function Avatar({ name, photo, size = 40, tint = C.powder }: { name: string; photo?: string | null; size?: number; tint?: string }) {
  return (
    <View accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {photo ? <Image source={{ uri: photo }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors /> : <Txt v="title" style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }}>{(name || '?').slice(0, 1).toUpperCase()}</Txt>}
    </View>
  );
}

// ---- Toast z opcjonalnym Cofnij ----
type ToastMsg = { text: string; undo?: () => void; id: number };
let toastSet: ((m: ToastMsg | null) => void) | null = null;
let tid = 0;
export function toast(text: string, undo?: () => void) {
  toastSet?.({ text, undo, id: ++tid });
}
export function ToastHost() {
  const [m, setM] = useState<ToastMsg | null>(null);
  const ins = useSafeAreaInsets();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    toastSet = setM;
    return () => void (toastSet = null);
  }, []);
  useEffect(() => {
    if (!m) return;
    Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
    const to = setTimeout(() => setM((c) => (c?.id === m.id ? null : c)), m.undo ? 5000 : 2500);
    return () => clearTimeout(to);
  }, [m, a]);
  if (!m) return null;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', left: S.page, right: S.page, bottom: ins.bottom + 96, opacity: a, backgroundColor: C.ink, borderRadius: R.input, padding: S.m, flexDirection: 'row', alignItems: 'center', gap: S.m }}
    >
      <Txt color={C.cream} style={{ flex: 1 }}>
        {m.text}
      </Txt>
      {m.undo ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            m.undo?.();
            setM(null);
          }}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: S.s }}
        >
          <Txt v="title" color={C.butter}>
            {t('common.undo')}
          </Txt>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

export const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.m },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.m },
});
