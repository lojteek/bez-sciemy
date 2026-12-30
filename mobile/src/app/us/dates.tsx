import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError, post } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { Eyes } from '@/ui/Eyes';
import { act, DateField, isoDay, validDay } from '@/ui/forms';
import { Btn, Card, Chip, errText, Field, Header, IconBtn, Screen, Segmented, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Idea = { card: { id: string; q: string; tags: string[] }; draws_left: number | null };
type Item = { id: string; slot: string; title: string; start: string; end: string; minutes: number; cost: [number, number]; outdoor: boolean; place: string };
type Plan = { items: Item[]; cost: { min: number; max: number; currency: string }; over_budget: boolean; rain_plan: (Item & { replaces: number })[]; draws_left: number | null };
const BUDGETS = ['0-50', '50-150', '150-300', 'none', 'custom'] as const;

export default function Dates() {
  const f = useQuery<{ draws_left: number | null; cats: string[] }>('/dates/filters');
  const [mode, setMode] = useState<'plan' | 'idea'>('plan');
  // pomysł
  const [place, setPlace] = useState<'any' | 'home' | 'out'>('any');
  const [budgetI, setBudgetI] = useState<'any' | 'low' | 'free'>('any');
  const [idea, setIdea] = useState<Idea | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  // plan
  const [p, setP] = useState({
    start: '18:00',
    hours: 3 as 2 | 3 | 4 | 6,
    place: 'mix' as 'home' | 'out' | 'mix',
    budget: '50-150' as (typeof BUDGETS)[number],
    budget_max: '',
    energy: 'any' as 'any' | 'calm' | 'active',
    weather: 'any' as 'any' | 'dry' | 'rain',
  });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [rain, setRain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(isoDay());
  const [limit, setLimit] = useState(false);

  const left = plan?.draws_left ?? idea?.draws_left ?? f.data?.draws_left ?? null;
  const fail = (e: unknown) => {
    const er = e as ApiError;
    if (er.code === 'date_limit') setLimit(true);
    else toast(errText(er));
  };
  const body = () => ({ start: p.start, hours: p.hours, place: p.place, budget: p.budget, budget_max: p.budget === 'custom' ? Number(p.budget_max) || 0 : undefined, energy: p.energy, weather: p.weather });
  const draw = async () => {
    setBusy(true);
    try {
      const r = await post<Idea>('/dates/draw', { place, budget: budgetI, exclude: seen.slice(-40) });
      setIdea(r);
      setSeen((s) => [...s, r.card.id]);
      invalidate('/dates/filters');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const makePlan = async () => {
    setBusy(true);
    try {
      setPlan(await post<Plan>('/dates/plan', body()));
      setRain(false);
      invalidate('/dates/filters');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const swap = async (idx: number) => {
    if (!plan) return;
    const r = await act(() => post<Plan>('/dates/plan/swap', { ...body(), current: plan.items.map((x) => x.id), idx }));
    if (r) setPlan({ ...r, draws_left: plan.draws_left });
  };
  const shown = plan ? plan.items.map((it, i) => (rain ? (plan.rain_plan.find((r) => r.replaces === i) ?? it) : it)) : [];
  const savePlan = async () => {
    if (!plan) return;
    const note = shown.map((x) => `${x.start}–${x.end} ${x.title}`).join('\n');
    await act(() => post('/space/calendar', { kind: 'date', title: t('dates.plan_title'), day, time: shown[0]?.start, remind_days: 1, note: note.slice(0, 500) }), { refresh: '/space', ok: t('dates.saved_cal') });
  };
  const timeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(p.start);

  return (
    <Screen header={<Header title={t('feat.date_gen')} />}>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { v: 'plan', label: t('dates.plan') },
          { v: 'idea', label: t('dates.idea') },
        ]}
      />
      <Txt v="small" color={C.muted}>
        {t('dates.disclaimer')}
      </Txt>
      {left !== null ? <Txt v="small">{t('dates.left', { n: left })}</Txt> : null}
      {limit ? (
        <Card tint="butter" style={{ gap: S.s }}>
          <Txt v="title">{t('dates.limit')}</Txt>
          <Btn small label={t('common.premium')} onPress={() => router.push('/premium')} />
        </Card>
      ) : null}

      {mode === 'idea' ? (
        <>
          <Txt v="kicker" color={C.muted}>
            {t('dates.where')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: S.s }}>
            {(['any', 'home', 'out'] as const).map((x) => (
              <Chip key={x} label={t(`dates.place.${x}` as Key)} on={place === x} onPress={() => setPlace(x)} />
            ))}
          </View>
          <Txt v="kicker" color={C.muted}>
            {t('dates.budget')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: S.s }}>
            {(['any', 'low', 'free'] as const).map((x) => (
              <Chip key={x} label={t(`dates.bi.${x}` as Key)} on={budgetI === x} tint="butter" onPress={() => setBudgetI(x)} />
            ))}
          </View>
          {idea ? (
            <Card tint="tomato" style={{ gap: S.m }}>
              <Txt v="h2" color={C.cream}>
                {idea.card.q}
              </Txt>
              <Eyes expression="excited" width={100} color={C.cream} style={{ alignSelf: 'flex-end' }} />
              <DateField label={t('memory.day')} value={day} onChange={setDay} />
              <View style={{ flexDirection: 'row', gap: S.s }}>
                <Btn
                  style={{ flex: 1 }}
                  small
                  kind="cream"
                  label={t('dates.to_calendar')}
                  disabled={!validDay(day)}
                  onPress={() => void act(() => post('/dates/save', { card_id: idea.card.id, to: 'calendar', day }), { refresh: '/space', ok: t('dates.saved_cal') })}
                />
                <Btn
                  style={{ flex: 1 }}
                  small
                  kind="outline"
                  label={t('dates.to_later')}
                  onPress={() => void act(() => post('/dates/save', { card_id: idea.card.id, to: 'later' }), { refresh: '/space', ok: t('dates.saved_later') })}
                />
              </View>
            </Card>
          ) : null}
          <Btn icon="dice" label={idea ? t('dates.another') : t('dates.draw')} busy={busy} onPress={draw} testID="date-draw" />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: S.s }}>
            <View style={{ flex: 1 }}>
              <Field label={t('dates.start')} value={p.start} onChangeText={(v) => setP({ ...p, start: v })} maxLength={5} keyboardType="numbers-and-punctuation" error={timeOk ? undefined : t('err.validation')} />
            </View>
            <View style={{ flex: 1, gap: S.s }}>
              <Txt v="small">{t('dates.hours')}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.x }}>
                {([2, 3, 4, 6] as const).map((h) => (
                  <Chip key={h} label={`${h} h`} on={p.hours === h} onPress={() => setP({ ...p, hours: h })} />
                ))}
              </View>
            </View>
          </View>
          <Txt v="kicker" color={C.muted}>
            {t('dates.where')}
          </Txt>
          <Segmented value={p.place} onChange={(v) => setP({ ...p, place: v })} options={(['mix', 'home', 'out'] as const).map((x) => ({ v: x, label: t(`dates.pp.${x}` as Key) }))} />
          <Txt v="kicker" color={C.muted}>
            {t('dates.budget')}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
            {BUDGETS.map((x) => (
              <Chip key={x} label={x === 'none' ? t('dates.no_limit') : x === 'custom' ? t('dates.custom') : `${x} zł`} on={p.budget === x} tint="butter" onPress={() => setP({ ...p, budget: x })} />
            ))}
          </View>
          {p.budget === 'custom' ? <Field label={t('dates.budget_max')} value={p.budget_max} onChangeText={(v) => setP({ ...p, budget_max: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={6} /> : null}
          <Txt v="kicker" color={C.muted}>
            {t('dates.energy')}
          </Txt>
          <Segmented value={p.energy} onChange={(v) => setP({ ...p, energy: v })} options={(['any', 'calm', 'active'] as const).map((x) => ({ v: x, label: t(`dates.en.${x}` as Key) }))} />
          <Txt v="kicker" color={C.muted}>
            {t('dates.weather')}
          </Txt>
          <Segmented value={p.weather} onChange={(v) => setP({ ...p, weather: v })} options={(['any', 'dry', 'rain'] as const).map((x) => ({ v: x, label: t(`dates.w.${x}` as Key) }))} />
          <Txt v="small" color={C.muted}>
            {t('dates.weather_note')}
          </Txt>
          <Btn icon="dice" label={plan ? t('dates.new_plan') : t('dates.make_plan')} busy={busy} disabled={!timeOk || (p.budget === 'custom' && !p.budget_max)} onPress={makePlan} testID="date-plan" />
          {plan ? (
            <Card tint="cream" border style={{ gap: S.m }}>
              {plan.rain_plan.length ? (
                <Segmented
                  value={rain ? 'rain' : 'dry'}
                  onChange={(v) => setRain(v === 'rain')}
                  options={[
                    { v: 'dry', label: t('dates.plan_main') },
                    { v: 'rain', label: t('dates.plan_rain') },
                  ]}
                />
              ) : null}
              {shown.map((it, i) => (
                <View key={it.id + i} style={{ flexDirection: 'row', gap: S.m, alignItems: 'center', backgroundColor: C.white, borderRadius: R.input, padding: S.m }}>
                  <View style={{ width: 64 }}>
                    <Txt v="title">{it.start}</Txt>
                    <Txt v="small" color={C.muted}>
                      {it.end}
                    </Txt>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt v="title">{it.title}</Txt>
                    <Txt v="small" color={C.muted}>
                      {t(`dates.slot.${it.slot}` as Key)} · {it.cost[1] ? t('dates.cost', { a: it.cost[0], b: it.cost[1] }) : t('dates.free')}
                      {it.outdoor ? ' · ' + t('dates.outdoor') : ''}
                    </Txt>
                  </View>
                  {!rain ? <IconBtn name="refresh" label={t('dates.swap')} onPress={() => void swap(i)} /> : null}
                </View>
              ))}
              <Txt v="title">{t('dates.total', { a: plan.cost.min, b: plan.cost.max })}</Txt>
              {plan.over_budget ? <Txt color={C.tomatoDark}>{t('dates.over_budget')}</Txt> : null}
              <DateField label={t('memory.day')} value={day} onChange={setDay} />
              <Btn label={t('dates.to_calendar')} disabled={!validDay(day)} onPress={savePlan} />
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}
