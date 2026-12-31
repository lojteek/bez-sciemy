import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Pattern, Rect, Path } from 'react-native-svg';

import { del, patch, post } from '@/api/client';
import { useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { pushSnapshot } from '@/lib/widgetBridge';
import { useCouple } from '@/state/session';
import { act, confirmAsk } from '@/ui/forms';
import { Icon } from '@/ui/icons';
import { Btn, Card, IconBtn, Segmented, Toggle, Txt } from '@/ui/kit';
import { C, R, S, TINT_BG, type Tint } from '@/ui/theme';
import { DIM, WidgetPreview, type Size, type Snapshot } from '@/ui/WidgetPreview';
import { WidgetImages } from '@/pet/WidgetImages';

type Kind = { id: string; free: boolean; sizes: Size[]; locked: boolean };
type Design = { id: string; kind: string; name: string; config: { bg?: Tint; size?: Size; names?: boolean }; updated_at: string };

/** Tło podglądu przypominające tapetę (lniana tekstura jak na wzorze). */
function Linen({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Defs>
        <Pattern id="ln" width="6" height="6" patternUnits="userSpaceOnUse">
          <Rect width="6" height="6" fill="#CFC3AE" />
          <Path d="M0 3h6M3 0v6" stroke="#BFB29B" strokeWidth={1} opacity={0.6} />
        </Pattern>
      </Defs>
      <Rect width={w} height={h} fill="url(#ln)" />
    </Svg>
  );
}

export default function WidgetsTab() {
  const ins = useSafeAreaInsets();
  const cat = useQuery<{ kinds: Kind[]; backgrounds: Tint[]; premium: boolean }>('/widgets/catalog');
  const mine = useQuery<{ items: Design[] }>('/widgets');
  const snap = useQuery<Snapshot>('/widgets/snapshot', { pollMs: 5 * 60000 });
  const hide = useCouple().data?.me.notif?.hide_lock !== false;
  const [kind, setKind] = useState('counter');
  const [bg, setBg] = useState<Tint>('cream');
  const [size, setSize] = useState<Size>('medium');
  const [names, setNames] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [how, setHow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const k = cat.data?.kinds.find((x) => x.id === kind);
  const sizes = k?.sizes ?? ['small', 'medium'];
  const sz = sizes.includes(size) ? size : sizes[0];

  // każda nowa migawka trafia do widżetów natywnych (jeśli są zainstalowane w buildzie)
  useEffect(() => {
    if (snap.data) void pushSnapshot(snap.data as unknown as Record<string, unknown>, mine.data?.items ?? [], hide);
  }, [snap.data, mine.data, hide]);

  const save = async () => {
    setBusy(true);
    const body = { kind, name: t(`widget.${kind}` as Key), config: { bg, size: sz, names } };
    const r = await act(() => (editing ? patch(`/widgets/${editing}`, body) : post('/widgets', body)), { refresh: '/widgets', ok: t('widgets.saved') });
    setBusy(false);
    if (r) setEditing(null);
  };
  const edit = (d: Design) => {
    setKind(d.kind);
    setBg(d.config.bg ?? 'cream');
    setSize(d.config.size ?? 'medium');
    setNames(d.config.names !== false);
    setEditing(d.id);
  };
  const ph = DIM[sz][1];

  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top }}>
      <WidgetImages night={!!snap.data?.pet?.night} plants={(snap.data?.garden?.plants ?? []).filter((p) => p.bloom).map((p) => p.species)} />
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.m, paddingBottom: S.xxl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt v="h1" accessibilityRole="header">
            {t('widgets.title')}
          </Txt>
          <Pressable accessibilityRole="button" onPress={() => setHow((v) => !v)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt v="title" style={{ textDecorationLine: 'underline' }}>
              {t('widgets.how')}
            </Txt>
          </Pressable>
        </View>
        {how ? (
          <Card tint="lavender" style={{ gap: S.s }}>
            <Txt>{t('widgets.how_ios')}</Txt>
            <Txt>{t('widgets.how_android')}</Txt>
            <Txt v="small">{t('widgets.refresh_note')}</Txt>
          </Card>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.m }} accessibilityRole="tablist">
          {(cat.data?.kinds ?? []).map((x) => (
            <Pressable
              key={x.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: kind === x.id }}
              onPress={() => setKind(x.id)}
              style={{
                minHeight: 48,
                justifyContent: 'center',
                borderBottomWidth: 3,
                borderBottomColor: kind === x.id ? C.ink : 'transparent',
                paddingHorizontal: S.s,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Txt v={kind === x.id ? 'title' : 'body'}>{t(`widget.${x.id}` as Key)}</Txt>
              {x.locked ? <Icon name="lock" size={14} color={C.muted} /> : null}
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ height: Math.max(ph + 64, 220), borderRadius: R.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }} onLayout={() => undefined}>
          <Linen w={500} h={Math.max(ph + 64, 220)} />
          <WidgetPreview kind={kind} size={sz} bg={bg} names={names} s={snap.data} now={now} />
        </View>
        {sz === 'lock' && hide ? (
          <Txt v="small" color={C.muted}>
            {t('widgets.private_lock')}
          </Txt>
        ) : null}
        <Txt v="title">{t('widgets.bg')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.m }} accessibilityRole="radiogroup">
          {(cat.data?.backgrounds ?? ['cream', 'powder', 'butter', 'tomato', 'ink', 'lavender']).map((b) => (
            <Pressable
              key={b}
              accessibilityRole="radio"
              accessibilityState={{ selected: bg === b }}
              accessibilityLabel={t(`color.${b}` as Key)}
              onPress={() => setBg(b)}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: TINT_BG[b], borderWidth: bg === b ? 3 : b === 'cream' ? 1.5 : 0, borderColor: C.ink }}
            />
          ))}
        </View>
        <Txt v="title">{t('widgets.size')}</Txt>
        <Segmented value={sz} onChange={setSize} options={sizes.map((x) => ({ v: x, label: t(x === 'lock' ? 'widgets.lock' : (`widgets.${x}` as Key)) }))} />
        <Toggle label={t('widgets.names')} value={names} onChange={setNames} />
        {k?.locked ? (
          <Card tint="butter" style={{ gap: S.s }}>
            <Txt>{t('widgets.premium_kind')}</Txt>
            <Btn small label={t('common.premium')} onPress={() => router.push('/premium')} />
          </Card>
        ) : (
          <Btn label={editing ? t('common.save') : t('widgets.save')} busy={busy} onPress={save} testID="widget-save" />
        )}
        {editing ? <Btn kind="ghost" label={t('common.cancel')} onPress={() => setEditing(null)} /> : null}

        <Txt v="h3" style={{ marginTop: S.m }}>
          {t('widgets.mine')}
        </Txt>
        {mine.data?.items.length ? (
          mine.data.items.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, backgroundColor: C.white, borderRadius: R.input, padding: S.m }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: TINT_BG[d.config.bg ?? 'cream'], borderWidth: 1, borderColor: C.line }} />
              <Pressable accessibilityRole="button" onPress={() => edit(d)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                <Txt v="title">{t(`widget.${d.kind}` as Key)}</Txt>
                <Txt v="small" color={C.muted}>
                  {t(d.config.size === 'lock' ? 'widgets.lock' : (`widgets.${d.config.size ?? 'medium'}` as Key))}
                </Txt>
              </Pressable>
              <IconBtn
                name="trash"
                label={t('common.delete')}
                onPress={async () => (await confirmAsk(t('widgets.delete_q'), t(`widget.${d.kind}` as Key), t('common.delete'))) && act(() => del(`/widgets/${d.id}`), { refresh: '/widgets' })}
              />
            </View>
          ))
        ) : (
          <Txt color={C.muted}>{t('widgets.none')}</Txt>
        )}
      </ScrollView>
    </View>
  );
}
