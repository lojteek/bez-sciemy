import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { del, post } from '@/api/client';
import { useQuery } from '@/api/query';
import { fmtDate, lang, t, type Key } from '@/i18n';
import { act, confirmAsk, DateField, isoDay, validDay } from '@/ui/forms';
import { Btn, Card, Chip, Field, Header, IconBtn, QueryView, Screen, Segmented, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Ev = { id: string; kind: string; title: string; day: string; origin: string; time: string | null; repeat: string; remind_days: number | null; note: string; virtual?: boolean };
const KINDS = ['plan', 'date', 'trip', 'anniversary', 'birthday', 'other'] as const;
const REPEATS = ['none', 'weekly', 'monthly', 'yearly'] as const;
const KCOL: Record<string, string> = { plan: C.butter, date: C.powder, trip: C.lavender, anniversary: C.tomato, birthday: C.powder, other: C.line };

const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const daysTo = (day: string) => Math.round((new Date(day + 'T12:00:00').getTime() - new Date(isoDay() + 'T12:00:00').getTime()) / 864e5);

export default function Calendar() {
  const [month, setMonth] = useState(() => addMonths(new Date(), 0));
  const from = isoDay(month);
  const to = isoDay(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const q = useQuery<{ items: Ev[] }>(`/space/calendar?from=${from}&to=${to}`);
  const [upTo] = useState(() => isoDay(new Date(Date.now() + 365 * 864e5)));
  const up = useQuery<{ items: Ev[] }>(`/space/calendar?from=${isoDay()}&to=${upTo}`);
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<null | { title: string; kind: string; day: string; time: string; repeat: string; remind: string; note: string }>(null);
  const [busy, setBusy] = useState(false);
  const byDay = useMemo(() => {
    const m: Record<string, Ev[]> = {};
    for (const e of q.data?.items ?? []) (m[e.day] ??= []).push(e);
    return m;
  }, [q.data]);
  const title = (e: Ev) => (e.id === 'anniversary' ? t('cal.anniversary') : e.kind === 'birthday' && e.virtual ? t('cal.birthday_of', { name: e.title }) : e.title);
  const first = (month.getDay() + 6) % 7; // poniedziałek jako pierwszy dzień
  const nDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: nDays }, (_, i) => i + 1)];
  const wk = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(lang(), { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)));
  const next = up.data?.items[0];
  const timeOk = !form?.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(form.time);
  const remindN = form?.remind.trim() ? Number(form.remind) : null;
  const remindOk = remindN === null || (Number.isInteger(remindN) && remindN >= 0 && remindN <= 60);

  const save = async () => {
    if (!form) return;
    setBusy(true);
    const r = await act(() => post('/space/calendar', { title: form.title.trim(), kind: form.kind, day: form.day, time: form.time || null, repeat: form.repeat, remind_days: remindN, note: form.note }), {
      refresh: '/space',
      ok: t('common.saved'),
    });
    setBusy(false);
    if (r) setForm(null);
  };
  const remove = async (e: Ev) => {
    if (!(await confirmAsk(t('cal.delete_q'), title(e), t('common.delete')))) return;
    await act(() => del(`/space/calendar/${e.id}`), { refresh: '/space' });
  };

  return (
    <Screen
      header={
        <Header
          title={t('feat.calendar')}
          right={<IconBtn name="plus" label={t('cal.add')} onPress={() => setForm({ title: '', kind: 'plan', day: sel ?? isoDay(), time: '', repeat: 'none', remind: '1', note: '' })} />}
        />
      }
    >
      {next ? (
        <Card tint="tomato" style={{ gap: S.x }}>
          <Txt v="kicker" color={C.cream}>
            {t('cal.next')}
          </Txt>
          <Txt v="h3" color={C.cream}>
            {title(next)}
          </Txt>
          <Txt color={C.cream}>{daysTo(next.day) === 0 ? t('cal.today') : t('cal.in_days', { n: daysTo(next.day) })}</Txt>
        </Card>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconBtn name="back" label={t('cal.prev_month')} onPress={() => setMonth((m) => addMonths(m, -1))} />
        <Txt v="h3">{new Intl.DateTimeFormat(lang(), { month: 'long', year: 'numeric' }).format(month)}</Txt>
        <View style={{ transform: [{ scaleX: -1 }] }}>
          <IconBtn name="back" label={t('cal.next_month')} onPress={() => setMonth((m) => addMonths(m, 1))} />
        </View>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {wk.map((w, i) => (
          <Txt key={i} v="small" color={C.muted} center style={{ flex: 1 }}>
            {w}
          </Txt>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (!d) return <View key={'e' + i} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
          const day = isoDay(new Date(month.getFullYear(), month.getMonth(), d));
          const evs = byDay[day] ?? [];
          const isSel = sel === day;
          const isToday = day === isoDay();
          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel }}
              accessibilityLabel={`${fmtDate(day, { day: 'numeric', month: 'long' })}${evs.length ? ', ' + evs.map(title).join(', ') : ''}`}
              onPress={() => setSel(isSel ? null : day)}
              style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}
            >
              <View style={{ flex: 1, borderRadius: R.input, alignItems: 'center', justifyContent: 'center', backgroundColor: isSel ? C.ink : isToday ? C.butter : 'transparent', minHeight: 40 }}>
                <Txt v="title" color={isSel ? C.cream : C.ink}>
                  {d}
                </Txt>
                <View style={{ flexDirection: 'row', gap: 2, height: 6 }}>
                  {evs.slice(0, 3).map((e) => (
                    <View
                      key={e.id + e.day}
                      style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isSel ? C.cream : KCOL[e.kind] === C.line ? C.ink : KCOL[e.kind], borderWidth: 1, borderColor: isSel ? C.cream : C.ink }}
                    />
                  ))}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>

      {form ? (
        <Card tint="cream" border style={{ gap: S.m }}>
          <Field label={t('memory.title')} value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} maxLength={120} testID="cal-title" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
            {KINDS.map((k) => (
              <Chip key={k} label={t(`cal.kind.${k}` as Key)} on={form.kind === k} onPress={() => setForm({ ...form, kind: k })} />
            ))}
          </View>
          <DateField label={t('memory.day')} value={form.day} onChange={(v) => setForm({ ...form, day: v })} />
          <Field
            label={t('cal.time')}
            value={form.time}
            onChangeText={(v) => setForm({ ...form, time: v })}
            placeholder="19:30"
            maxLength={5}
            keyboardType="numbers-and-punctuation"
            error={timeOk ? undefined : t('err.validation')}
          />
          <Txt v="small" color={C.muted}>
            {t('cal.repeat')}
          </Txt>
          <Segmented value={form.repeat} onChange={(v) => setForm({ ...form, repeat: v })} options={REPEATS.map((r) => ({ v: r, label: t(`cal.repeat.${r}` as Key) }))} />
          <Field
            label={t('cal.remind')}
            value={form.remind}
            onChangeText={(v) => setForm({ ...form, remind: v.replace(/\D/g, '') })}
            keyboardType="number-pad"
            maxLength={2}
            error={remindOk ? undefined : t('err.validation')}
          />
          <Field label={t('cal.note')} value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} maxLength={500} multiline />
          <Btn label={t('common.save')} busy={busy} disabled={!form.title.trim() || !validDay(form.day) || !timeOk || !remindOk} onPress={save} testID="cal-save" />
          <Btn kind="ghost" label={t('common.cancel')} onPress={() => setForm(null)} />
        </Card>
      ) : null}

      <QueryView q={q}>
        {(d) => {
          const list = sel ? d.items.filter((e) => e.day === sel) : d.items;
          return list.length ? (
            <View style={{ gap: S.s }}>
              {list.map((e) => (
                <View key={e.id + e.day} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, backgroundColor: C.white, borderRadius: R.input, padding: S.m, minHeight: 56 }}>
                  <View style={{ width: 8, alignSelf: 'stretch', borderRadius: 4, backgroundColor: KCOL[e.kind] ?? C.line }} />
                  <View style={{ flex: 1 }}>
                    <Txt v="title">{title(e)}</Txt>
                    <Txt v="small" color={C.muted}>
                      {fmtDate(e.day, { weekday: 'short', day: 'numeric', month: 'short' })}
                      {e.time ? ` · ${e.time}` : ''}
                      {e.repeat !== 'none' ? ` · ${t(`cal.repeat.${e.repeat}` as Key)}` : ''}
                      {e.remind_days !== null ? ` · ${t('cal.remind_short', { n: e.remind_days })}` : ''}
                    </Txt>
                    {e.note ? <Txt v="small">{e.note}</Txt> : null}
                  </View>
                  {!e.virtual ? <IconBtn name="trash" label={t('common.delete')} onPress={() => remove(e)} /> : null}
                </View>
              ))}
            </View>
          ) : (
            <Txt color={C.muted}>{t('cal.none')}</Txt>
          );
        }}
      </QueryView>
    </Screen>
  );
}
