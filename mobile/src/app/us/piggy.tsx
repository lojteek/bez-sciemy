import { useState } from 'react';
import { View } from 'react-native';

import { del, post, uuid } from '@/api/client';
import { useQuery } from '@/api/query';
import { fmtDate, fmtMoney, t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { act, confirmAsk, toMinor } from '@/ui/forms';
import { Btn, Card, Chip, Empty, Field, Header, IconBtn, Progress, QueryView, Screen, Segmented, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Goal = { id: string; title: string; target_minor: number; currency: string; saved_minor: number; progress: number };
type Entry = { id: string; kind: 'deposit' | 'expense'; amount_minor: number; currency: string; title: string; goal_id: string | null; user_id: string; at: string };
type P = { goals: Goal[]; entries: Entry[]; balance: Record<string, Record<string, number>> };
const CUR = ['PLN', 'EUR', 'USD', 'GBP'];

export default function Piggy() {
  const q = useQuery<P>('/space/piggy');
  const c = useCouple().data;
  const pn = partnerName(c);
  const [mode, setMode] = useState<'goal' | 'deposit' | 'expense'>('deposit');
  const [f, setF] = useState({ title: '', amount: '', currency: 'PLN', goal: '' as string, mySplit: 50 });
  const [busy, setBusy] = useState(false);
  // klucz idempotencji trzymany do udanego zapisu — podwójne kliknięcie nie dubluje wpisu
  const [idem, setIdem] = useState(uuid);
  const minor = toMinor(f.amount);
  const goal = q.data?.goals.find((g) => g.id === f.goal);
  const curMismatch = mode === 'deposit' && goal && goal.currency !== f.currency;

  const submit = async () => {
    setBusy(true);
    let r;
    if (mode === 'goal') r = await act(() => post('/space/piggy/goals', { title: f.title.trim(), target_minor: minor, currency: f.currency }), { refresh: '/space' });
    else {
      const split = mode === 'expense' && c?.partner && f.mySplit !== 50 ? { [c.me.id]: f.mySplit, [c.partner.id]: 100 - f.mySplit } : undefined;
      r = await act(() => post('/space/piggy/entries', { kind: mode, amount_minor: minor, currency: f.currency, title: f.title.trim(), goal_id: mode === 'deposit' ? f.goal || null : null, split, idem }), {
        refresh: '/space',
        ok: t('common.saved'),
      });
    }
    setBusy(false);
    if (r) {
      setIdem(uuid());
      setF((o) => ({ ...o, title: '', amount: '' }));
    }
  };
  const name = (uid: string) => (uid === c?.me.id ? t('common.you') : pn);
  const ok = minor > 0 && (mode !== 'goal' || f.title.trim()) && (mode !== 'deposit' || f.goal) && !curMismatch;

  return (
    <Screen header={<Header title={t('feat.piggy')} />}>
      <Txt v="small" color={C.muted}>
        {t('piggy.hint')}
      </Txt>
      <QueryView q={q}>
        {(d) => (
          <>
            {d.goals.length ? (
              d.goals.map((g) => (
                <Card key={g.id} tint="butter" style={{ gap: S.s }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Txt v="h3" style={{ flex: 1 }}>
                      {g.title}
                    </Txt>
                    <IconBtn
                      name="trash"
                      label={t('common.delete')}
                      onPress={async () => (await confirmAsk(t('piggy.delete_goal'), g.title, t('common.delete'))) && act(() => del(`/space/piggy/goals/${g.id}`), { refresh: '/space' })}
                    />
                  </View>
                  <Progress value={g.progress / 100} color={C.tomato} h={10} />
                  <Txt>
                    {fmtMoney(g.saved_minor, g.currency)} / {fmtMoney(g.target_minor, g.currency)} · {g.progress}%
                  </Txt>
                </Card>
              ))
            ) : (
              <Empty text={t('piggy.no_goals')} />
            )}
            {Object.keys(d.balance).length ? (
              <Card tint="lavender" style={{ gap: S.s }}>
                <Txt v="kicker">{t('piggy.balance')}</Txt>
                {Object.entries(d.balance).map(([cur, b]) => {
                  const mine = b[c?.me.id ?? ''] ?? 0;
                  return (
                    <Txt key={cur} v="title">
                      {mine === 0 ? t('piggy.even', { cur }) : mine > 0 ? t('piggy.owes_you', { name: pn, amount: fmtMoney(mine, cur) }) : t('piggy.you_owe', { name: pn, amount: fmtMoney(-mine, cur) })}
                    </Txt>
                  );
                })}
                <Txt v="small" color={C.muted}>
                  {t('piggy.no_transfers')}
                </Txt>
              </Card>
            ) : null}

            <Card tint="cream" border style={{ gap: S.m }}>
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { v: 'deposit', label: t('piggy.deposit') },
                  { v: 'expense', label: t('piggy.expense') },
                  { v: 'goal', label: t('piggy.new_goal') },
                ]}
              />
              {mode === 'deposit' ? (
                d.goals.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
                    {d.goals.map((g) => (
                      <Chip key={g.id} label={g.title} on={f.goal === g.id} onPress={() => setF({ ...f, goal: g.id, currency: g.currency })} />
                    ))}
                  </View>
                ) : (
                  <Btn small kind="outline" icon="plus" label={t('piggy.new_goal')} onPress={() => setMode('goal')} style={{ alignSelf: 'flex-start' }} />
                )
              ) : null}
              <Field label={mode === 'goal' ? t('memory.title') : t('piggy.what')} value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={mode === 'goal' ? 80 : 120} />
              <Field
                label={mode === 'goal' ? t('piggy.target') : t('piggy.amount')}
                value={f.amount}
                onChangeText={(v) => setF({ ...f, amount: v.replace(/[^\d.,]/g, '') })}
                keyboardType="decimal-pad"
                testID="piggy-amount"
              />
              <View style={{ flexDirection: 'row', gap: S.s }}>
                {CUR.map((x) => (
                  <Chip key={x} label={x} on={f.currency === x} onPress={() => setF({ ...f, currency: x })} />
                ))}
              </View>
              {curMismatch ? <Txt color={C.tomatoDark}>{t('piggy.currency_mismatch')}</Txt> : null}
              {mode === 'expense' && c?.partner ? (
                <View style={{ gap: S.s }}>
                  <Txt v="small">{t('piggy.split', { me: f.mySplit, name: pn, other: 100 - f.mySplit })}</Txt>
                  <View style={{ flexDirection: 'row', gap: S.s }}>
                    {[0, 25, 50, 75, 100].map((v) => (
                      <Chip key={v} label={`${v}/${100 - v}`} on={f.mySplit === v} onPress={() => setF({ ...f, mySplit: v })} />
                    ))}
                  </View>
                </View>
              ) : null}
              <Btn label={t('common.save')} busy={busy} disabled={!ok} onPress={submit} testID="piggy-save" />
            </Card>

            {d.entries.length ? (
              <View style={{ gap: S.s }}>
                <Txt v="kicker" color={C.muted}>
                  {t('piggy.history')}
                </Txt>
                {d.entries.map((e) => (
                  <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: R.input, padding: S.m, gap: S.m }}>
                    <View style={{ flex: 1 }}>
                      <Txt v="title">
                        {e.kind === 'deposit' ? '+' : '−'} {fmtMoney(e.amount_minor, e.currency)}
                      </Txt>
                      <Txt v="small" color={C.muted}>
                        {e.title || (e.kind === 'deposit' ? t('piggy.deposit') : t('piggy.expense'))} · {name(e.user_id)} · {fmtDate(e.at)}
                      </Txt>
                    </View>
                    {e.user_id === c?.me.id ? <IconBtn name="trash" label={t('common.delete')} onPress={() => void act(() => del(`/space/piggy/entries/${e.id}`), { refresh: '/space' })} /> : null}
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
