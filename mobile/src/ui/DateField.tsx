import { useState } from 'react';
import { View } from 'react-native';

import { lang } from '@/i18n';
import { Field, Txt } from './kit';
import { C, S } from './theme';

function parse(d: string, m: string, y: string, max?: string): { iso: string | null; bad: boolean } {
  if (!d && !m && !y) return { iso: null, bad: false };
  const dd = +d, mm = +m, yy = +y;
  const dt = new Date(Date.UTC(yy, mm - 1, dd));
  const ok = y.length === 4 && dt.getUTCFullYear() === yy && dt.getUTCMonth() === mm - 1 && dt.getUTCDate() === dd;
  const iso = ok ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : null;
  const late = !!(iso && max && iso > max);
  return { iso: ok && !late ? iso : null, bad: y.length === 4 && (!ok || late) };
}

/** Data jako trzy pola (kolejność wg języka). Zwraca ISO yyyy-mm-dd albo null. Działa z VoiceOver/TalkBack. */
export function DateField({ value, onChange, label, max }: { value: string | null; onChange: (iso: string | null) => void; label?: string; max?: string }) {
  const [v, setV] = useState({ d: value?.slice(8, 10) ?? '', m: value?.slice(5, 7) ?? '', y: value?.slice(0, 4) ?? '' });
  const set = (k: 'd' | 'm' | 'y', raw: string) => {
    const n = { ...v, [k]: raw.replace(/\D/g, '').slice(0, k === 'y' ? 4 : 2) };
    setV(n);
    onChange(parse(n.d, n.m, n.y, max).iso);
  };
  const { bad } = parse(v.d, v.m, v.y, max);
  const us = lang() === 'en';
  const fD = <Field key="d" value={v.d} onChangeText={(x) => set('d', x)} placeholder="DD" keyboardType="number-pad" accessibilityLabel="Day" style={{ textAlign: 'center' }} />;
  const fM = <Field key="m" value={v.m} onChangeText={(x) => set('m', x)} placeholder="MM" keyboardType="number-pad" accessibilityLabel="Month" style={{ textAlign: 'center' }} />;
  const fY = <Field key="y" value={v.y} onChangeText={(x) => set('y', x)} placeholder="YYYY" keyboardType="number-pad" accessibilityLabel="Year" style={{ textAlign: 'center' }} />;
  return (
    <View style={{ gap: S.s }}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <View style={{ flexDirection: 'row', gap: S.s }}>
        <View style={{ flex: 1 }}>{us ? fM : fD}</View>
        <View style={{ flex: 1 }}>{us ? fD : fM}</View>
        <View style={{ flex: 1.4 }}>{fY}</View>
      </View>
      {bad ? (
        <Txt v="small" color={C.tomatoDark} accessibilityLiveRegion="polite">
          ✕ {value ?? ''}
        </Txt>
      ) : null}
    </View>
  );
}
