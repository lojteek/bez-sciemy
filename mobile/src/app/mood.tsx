import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, post } from '@/api/client';
import { invalidate, setData, useQuery } from '@/api/query';
import type { Mood, Today } from '@/api/types';
import { t } from '@/i18n';
import { Eyes, MOOD_EYES } from '@/ui/Eyes';
import { Btn, Chip, errText, Field, Header, Segmented, Txt, tap, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

const NEEDS = ['talk', 'space', 'hug', 'closeness', 'food', 'rest', 'fun'] as const;

export default function MoodScreen() {
  const ins = useSafeAreaInsets();
  const q = useQuery<{ expressions: string[]; mine: Mood | null }>('/mood');
  const today = useQuery<Today>('/today');
  const cur = today.data?.moods.me;
  const [ex, setEx] = useState<string>(cur?.active ? cur.expression : 'calm');
  const [msg, setMsg] = useState(cur?.active ? cur.message : '');
  const [need, setNeed] = useState<string | null>(cur?.active ? cur.need : null);
  const [hours, setHours] = useState<'3' | '6' | '12' | '24'>('12');
  const [busy, setBusy] = useState(false);
  const list = q.data?.expressions ?? Object.keys(MOOD_EYES);

  const save = async () => {
    setBusy(true);
    const prev = today.data;
    const opt: Mood = { expression: ex, message: msg.trim(), need, set_at: new Date().toISOString(), expires_at: new Date(Date.now() + +hours * 3600e3).toISOString(), active: true };
    setData<Today>('/today', (d) => (d ? { ...d, moods: { ...d.moods, me: opt } } : d)); // optymistycznie
    try {
      await post('/mood', { expression: ex, message: msg.trim(), need, hours: +hours });
      invalidate(['/today', '/mood']);
      router.back();
    } catch (e) {
      setData<Today>('/today', () => prev);
      toast(errText(e as never));
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    try {
      await del('/mood');
      invalidate(['/today', '/mood']);
      router.back();
    } catch (e) {
      toast(errText(e as never));
    }
  };
  const e = MOOD_EYES[ex] ?? MOOD_EYES.calm;
  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <View style={{ paddingTop: ins.top }}>
        <Header title={t('mood.title')} />
      </View>
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.l, paddingBottom: ins.bottom + 120 }}>
        <View style={{ backgroundColor: C.powder, borderRadius: 24, padding: S.l, alignItems: 'center', gap: S.s }}>
          <Eyes expression={e.ex} heart={e.heart} rays={e.rays} width={180} track />
          <Txt v="h3">{t(`mood.${ex}` as 'mood.joy')}</Txt>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }} accessibilityRole="radiogroup">
          {list.map((k) => {
            const on = k === ex;
            const me = MOOD_EYES[k] ?? MOOD_EYES.calm;
            return (
              <Pressable
                key={k}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t(`mood.${k}` as 'mood.joy')}
                onPress={() => {
                  tap();
                  setEx(k);
                }}
                style={{ width: '23%', minHeight: 96, borderRadius: R.input, backgroundColor: on ? C.ink : C.white, alignItems: 'center', justifyContent: 'center', gap: S.x, paddingHorizontal: S.x, paddingVertical: S.s }}
              >
                <Eyes expression={me.ex} heart={me.heart} rays={me.rays} width={60} color={on ? C.cream : C.ink} blink={false} />
                <Txt v="small" center color={on ? C.cream : C.ink} numberOfLines={2} style={{ fontSize: 11, lineHeight: 14 }}>
                  {t(`mood.${k}` as 'mood.joy')}
                </Txt>
              </Pressable>
            );
          })}
        </View>
        <Field label={t('mood.message')} value={msg} onChangeText={setMsg} maxLength={140} />
        <View style={{ gap: S.s }}>
          <Txt v="label">{t('mood.need')}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
            {NEEDS.map((n) => (
              <Chip key={n} label={t(`need.${n}`)} on={need === n} onPress={() => setNeed(need === n ? null : n)} />
            ))}
          </View>
        </View>
        <View style={{ gap: S.s }}>
          <Txt v="label">{t('mood.hours')}</Txt>
          <Segmented value={hours} onChange={setHours} options={(['3', '6', '12', '24'] as const).map((h) => ({ v: h, label: `${h} h` }))} />
        </View>
        {cur?.active ? <Btn kind="ghost" label={t('mood.clear')} onPress={clear} /> : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: S.page, paddingBottom: ins.bottom + S.m, backgroundColor: C.cream }}>
        <Btn label={t('mood.save')} busy={busy} onPress={save} testID="mood-save" />
      </View>
    </View>
  );
}
