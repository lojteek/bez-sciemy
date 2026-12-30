import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect, G } from 'react-native-svg';

import { del, post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { fmtDate, t, tn, type Key } from '@/i18n';
import { ornamentSpots, TreeArt } from '@/ui/garden/art';
import { Btn, Card, Chip, errText, Field, Header, QueryView, Screen, Segmented, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Orn = { id: string; kind: 'memory' | 'date' | 'note'; slot: number; text: string; title?: string; day?: string; photo?: string | null; link?: string };
type Tree = { days: number; start: string; start_known: boolean; stage: string; stage_idx: number; next: { stage: string; in_days: number } | null; slots: number; ornaments: Orn[] };

const ORN_COLOR = { memory: C.tomato, date: C.butter, note: C.powder };

export default function TreeScreen() {
  const q = useQuery<Tree>('/garden/tree');
  return (
    <Screen header={<Header title={t('feat.tree')} />}>
      <QueryView q={q}>{(d) => <Body d={d} />}</QueryView>
    </Screen>
  );
}

function Body({ d }: { d: Tree }) {
  const { width } = useWindowDimensions();
  const W = Math.min(width, 560) - S.page * 2;
  const H = W * 1.05;
  const [open, setOpen] = useState<Orn | null>(null);
  const [adding, setAdding] = useState(false);
  const spots = ornamentSpots(d.slots);
  const crownY = H * 0.55;
  const r = W * 0.3;
  return (
    <>
      <View style={{ backgroundColor: '#E8F3FB', borderRadius: R.card, overflow: 'hidden' }} accessible accessibilityLabel={t('tree.a11y', { stage: t(`tree.stage.${d.stage}` as Key), n: d.ornaments.length })}>
        <Svg width={W} height={H}>
          <Rect x={0} y={H * 0.86} width={W} height={H * 0.14} fill="#A8D08D" />
          <TreeArt stage={d.stage_idx} cx={W / 2} by={H * 0.9} s={W * 0.95} />
          {d.ornaments.map((o) => {
            const sp = spots[o.slot] ?? [0, -0.8];
            const x = W / 2 + sp[0] * r;
            const y = crownY + (sp[1] + 0.8) * r - r * 0.2;
            return (
              <G key={o.id} onPress={() => setOpen(o)}>
                <Path d={`M${x} ${y - 18} V${y - 8}`} stroke={C.ink} strokeWidth={1.5} />
                <Circle cx={x} cy={y} r={11} fill={ORN_COLOR[o.kind]} stroke={C.ink} strokeWidth={2} />
              </G>
            );
          })}
        </Svg>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} pointerEvents="box-none">
          {d.ornaments.map((o) => {
            const sp = spots[o.slot] ?? [0, -0.8];
            const x = W / 2 + sp[0] * r;
            const y = crownY + (sp[1] + 0.8) * r - r * 0.2;
            return <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={o.title ?? o.text} onPress={() => setOpen(o)} style={{ position: 'absolute', left: x - 22, top: y - 22, width: 44, height: 44 }} />;
          })}
        </View>
      </View>
      <View style={{ gap: 2 }}>
        <Txt v="h3">{t(`tree.stage.${d.stage}` as Key)}</Txt>
        <Txt color={C.muted}>
          {tn('tree.days', d.days)}
          {d.next ? ' · ' + t('tree.next', { stage: t(`tree.stage.${d.next.stage}` as Key), n: d.next.in_days }) : ''}
        </Txt>
        {!d.start_known ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/settings/couple')} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt v="label" style={{ textDecorationLine: 'underline' }}>
              {t('tree.set_date')}
            </Txt>
          </Pressable>
        ) : null}
      </View>
      {open ? <OrnView o={open} onClose={() => setOpen(null)} /> : null}
      {adding ? (
        <AddOrn onDone={() => setAdding(false)} />
      ) : (
        <Btn icon="plus" label={t('tree.add', { n: d.ornaments.length, of: d.slots })} disabled={d.ornaments.length >= d.slots} onPress={() => setAdding(true)} testID="tree-add" />
      )}
      {d.ornaments.length >= d.slots ? (
        <Txt v="small" color={C.muted}>
          {t('tree.full')}
        </Txt>
      ) : null}
    </>
  );
}

function OrnView({ o, onClose }: { o: Orn; onClose: () => void }) {
  const remove = async () => {
    try {
      const d = await del<Tree>(`/garden/tree/ornaments/${o.id}`);
      setData('/garden/tree', () => d);
      onClose();
    } catch (e) {
      toast(errText(e as never));
    }
  };
  return (
    <Card tint={o.kind === 'memory' ? 'powder' : o.kind === 'date' ? 'butter' : 'white'} style={{ gap: S.s, borderWidth: 2, borderColor: C.ink }}>
      <Txt v="kicker">{t(`tree.kind.${o.kind}` as Key)}</Txt>
      <Txt v="h3">{o.title || o.text}</Txt>
      {o.day ? <Txt v="small">{fmtDate(o.day)}</Txt> : null}
      {o.title && o.text ? <Txt>{o.text}</Txt> : null}
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        {o.link ? <Btn small label={t('common.open')} onPress={() => router.push(o.link as never)} /> : null}
        <Btn small kind="outline" label={t('tree.take_off')} onPress={remove} />
        <Btn small kind="ghost" label={t('common.close')} onPress={onClose} />
      </View>
    </Card>
  );
}

function AddOrn({ onDone }: { onDone: () => void }) {
  const [kind, setKind] = useState<'memory' | 'date' | 'note'>('memory');
  const [text, setText] = useState('');
  const mem = useQuery<{ items: { id: string; title: string; day: string }[] }>(kind === 'memory' ? '/space/memories' : null);
  const cal = useQuery<{ items: { id: string; title: string; day: string; virtual?: boolean }[] }>(kind === 'date' ? '/space/calendar' : null);
  const add = async (body: Record<string, unknown>) => {
    try {
      const d = await post<Tree>('/garden/tree/ornaments', { kind, text, ...body });
      setData('/garden/tree', () => d);
      toast(t('tree.added'));
      onDone();
    } catch (e) {
      toast(errText(e as never));
    }
  };
  const list = kind === 'memory' ? mem.data?.items : cal.data?.items.filter((e) => !e.virtual);
  return (
    <Card tint="white" style={{ gap: S.s, borderWidth: 2, borderColor: C.ink }}>
      <Segmented
        value={kind}
        options={[
          { v: 'memory', label: t('tree.kind.memory') },
          { v: 'date', label: t('tree.kind.date') },
          { v: 'note', label: t('tree.kind.note') },
        ]}
        onChange={setKind}
      />
      {kind === 'note' ? (
        <>
          <Field label={t('tree.note')} value={text} onChangeText={setText} maxLength={80} />
          <Btn label={t('common.add')} disabled={!text.trim()} onPress={() => add({})} />
        </>
      ) : (
        <View style={{ gap: S.s }}>
          {(list ?? []).slice(0, 12).map((m) => (
            <Chip key={m.id} label={`${m.title} · ${fmtDate(m.day)}`} onPress={() => add(kind === 'memory' ? { memory_id: m.id } : { event_id: m.id })} />
          ))}
          {list && !list.length ? (
            <Txt v="small" color={C.muted}>
              {kind === 'memory' ? t('garden.no_memories') : t('tree.no_dates')}
            </Txt>
          ) : null}
        </View>
      )}
      <Btn small kind="ghost" label={t('common.cancel')} onPress={onDone} />
    </Card>
  );
}
