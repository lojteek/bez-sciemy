import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import { gardenAct, moveObjects, RARITY_TINT, visitKey, type Garden, type ItemT, type PlantT } from '@/features/garden';
import { fmtDate, t, type Key } from '@/i18n';
import { DecoArt, PlantArt, TreeArt } from '@/ui/garden/art';
import { Icon } from '@/ui/icons';
import { Btn, Card, Chip, errText, Field, Header, IconBtn, Progress, QueryView, Screen, Segmented, Txt, toast } from '@/ui/kit';
import { PetView } from '@/ui/Pet';
import { C, R, S } from '@/ui/theme';

type Sel = { type: 'plant'; id: string } | { type: 'item'; id: string } | { type: 'cell'; x: number; y: number } | null;

const SKY = (h: number, bg: string) => {
  if (bg === 'night_garden' || h >= 22 || h < 5) return ['#26304F', '#3B4670'];
  if (h < 10) return ['#FCE3B0', '#FFF4DA'];
  if (h < 17) return ['#BFDCF2', '#E8F3FB'];
  return ['#F3B79A', '#FCE0CF'];
};
const GROUND: Record<string, [string, string]> = {
  meadow: ['#A8D08D', '#97C47C'],
  seaside: ['#EBD9A8', '#E0CB92'],
  mountains: ['#9CC58A', '#8BB57A'],
  night_garden: ['#4F6E5A', '#46634F'],
  japanese: ['#C9D9B0', '#BACB9F'],
};

export default function GardenScreen() {
  const q = useQuery<Garden>('/garden');
  const visited = useRef(false);
  useEffect(() => {
    if (!q.data || visited.current || q.data.visited_today) return;
    visited.current = true;
    gardenAct('visit', { idem: visitKey() }).catch(() => {});
  }, [q.data]);
  return (
    <Screen header={<Header title={t('feat.garden')} right={<IconBtn name="leaf" label={t('feat.tree')} onPress={() => router.push('/us/tree')} />} />}>
      <QueryView q={q}>{(g) => <Body g={g} />}</QueryView>
    </Screen>
  );
}

function Body({ g }: { g: Garden }) {
  const { width } = useWindowDimensions();
  const [area, setArea] = useState(1);
  // widżet rośliny otwiera ?water=1 — od razu pokazujemy roślinę, która czeka na wodę (podlewa osoba, nie widżet)
  const { water } = useLocalSearchParams<{ water?: string }>();
  const [sel, setSel] = useState<Sel>(() => {
    const p = water === '1' ? g.plants.find((x) => !x.archived && x.needs_water) : undefined;
    return p ? { type: 'plant', id: p.id } : null;
  });
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const W = Math.min(width, 640) - S.page * 2;
  const tree = useQuery<{ stage_idx: number }>('/garden/tree');
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (ok) toast(ok);
    } catch (e) {
      toast(errText(e as ApiError));
      if ((e as ApiError).code === 'version_conflict') invalidate('/garden');
    } finally {
      setBusy(false);
    }
  };
  const used = g.plants.filter((p) => !p.archived && p.area === area).length;
  const selPlant = sel?.type === 'plant' ? g.plants.find((p) => p.id === sel.id) : undefined;
  const selItem = sel?.type === 'item' ? g.items.find((i) => i.id === sel.id) : undefined;
  return (
    <>
      <StatusRow g={g} />
      {g.slots['2'] > 0 ? (
        <Segmented
          value={String(area) as '1' | '2'}
          options={[
            { v: '1', label: t('garden.area1') },
            { v: '2', label: t('garden.area2') },
          ]}
          onChange={(v) => setArea(Number(v))}
        />
      ) : null}
      <Scene g={g} W={W} treeIdx={tree.data?.stage_idx ?? 0} area={area} sel={sel} edit={edit} onSelect={setSel} onMove={(type, id, x, y) => run(() => moveObjects(g.version, [{ type, id, area, x, y }]))} />
      <View style={{ flexDirection: 'row', gap: S.s, alignItems: 'center' }}>
        <Txt v="small" color={C.muted} style={{ flex: 1 }}>
          {edit ? t('garden.edit_hint') : t('garden.slots', { n: used, of: g.slots[String(area)] })}
        </Txt>
        <Btn
          small
          kind={edit ? 'ink' : 'outline'}
          icon="pencil"
          label={edit ? t('common.done') : t('garden.edit')}
          onPress={() => {
            setEdit(!edit);
            setSel(null);
          }}
          testID="garden-edit"
        />
      </View>
      {selPlant ? <PlantSheet key={selPlant.id} p={selPlant} g={g} run={run} onClose={() => setSel(null)} /> : null}
      {selItem && edit ? (
        <Card tint="white" style={{ gap: S.s }}>
          <Txt v="title">{t(`garden.item.${selItem.item_id}` as Key)}</Txt>
          <Txt v="small" color={C.muted}>
            {t('garden.drag_hint')}
          </Txt>
          <Btn small kind="outline" label={t('garden.to_storage')} onPress={() => run(() => moveObjects(g.version, [{ type: 'item', id: selItem.id, area, x: null, y: null }]))} />
        </Card>
      ) : null}
      {sel?.type === 'cell' && !edit ? <PlantPicker g={g} area={area} cell={sel} run={run} onDone={() => setSel(null)} full={used >= g.slots[String(area)]} /> : null}
      <Tasks g={g} run={run} />
      <Storage g={g} area={area} run={run} />
      <Shop g={g} run={run} />
      <Collection plants={g.plants.filter((p) => p.archived)} />
      <Txt v="small" color={C.muted}>
        {t('garden.no_pressure')}
      </Txt>
    </>
  );
}

function StatusRow({ g }: { g: Garden }) {
  return (
    <View style={{ flexDirection: 'row', gap: S.s }}>
      <View style={pill} accessible accessibilityLabel={t('garden.coins_a11y', { n: g.coins })}>
        <Icon name="coin" size={20} />
        <Txt v="title">{g.coins}</Txt>
      </View>
      <View style={[pill, { flex: 1 }]} accessible accessibilityLabel={t('garden.water_a11y', { n: g.water, cap: g.water_cap })}>
        <Icon name="drop" size={20} color="#3D8BC9" />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="small">
            {g.water}/{g.water_cap} · {t('garden.water_today', { n: g.water_today, max: g.water_daily_max })}
          </Txt>
          <Progress value={g.water / g.water_cap} color="#3D8BC9" />
        </View>
      </View>
      <View style={pill} accessible accessibilityLabel={t('us.level', { n: g.level.level })}>
        <Txt v="title">{t('garden.lvl', { n: g.level.level })}</Txt>
      </View>
    </View>
  );
}
const pill = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, backgroundColor: C.white, borderRadius: R.pill, paddingHorizontal: S.m, minHeight: 44 };

/** Scena: siatka izometryczna, obiekty sortowane po głębokości, zwierzak pary, drzewo związku w rogu. */
function Scene({
  g,
  W,
  treeIdx,
  area,
  sel,
  edit,
  onSelect,
  onMove,
}: {
  g: Garden;
  W: number;
  treeIdx: number;
  area: number;
  sel: Sel;
  edit: boolean;
  onSelect: (s: Sel) => void;
  onMove: (type: 'plant' | 'item', id: string, x: number, y: number) => void;
}) {
  const GW = g.grid.w;
  const GH = g.grid.h;
  const TW = (W * 2) / (GW + GH);
  const ox = (GH * TW) / 2;
  const top = TW * 1.6; // miejsce na drzewo i niebo
  const H = top + ((GW + GH) * TW) / 4 + TW * 0.4;
  const toScreen = (gx: number, gy: number) => [ox + ((gx - gy) * TW) / 2, top + ((gx + gy) * TW) / 4] as const;
  const toCell = (sx: number, sy: number) => {
    const a = (sx - ox) / (TW / 2);
    const b = (sy - top) / (TW / 4);
    return [Math.floor((a + b) / 2), Math.floor((b - a) / 2)] as const;
  };
  const [drag, setDrag] = useState<{ type: 'plant' | 'item'; id: string; x: number; y: number; w: number; h: number } | null>(null);
  const objs = useMemo(() => {
    const list: { key: string; type: 'plant' | 'item'; id: string; x: number; y: number; w: number; h: number; depth: number; p?: PlantT; i?: ItemT }[] = [];
    g.plants.forEach((p) => p.area === area && !p.archived && p.x !== null && p.y !== null && list.push({ key: 'p' + p.id, type: 'plant', id: p.id, x: p.x, y: p.y, w: 1, h: 1, depth: p.x + p.y, p }));
    g.items.forEach(
      (i) => i.kind === 'deco' && i.area === area && i.x !== null && i.y !== null && list.push({ key: 'i' + i.id, type: 'item', id: i.id, x: i.x, y: i.y, w: i.w, h: i.h, depth: i.x + i.y + (i.w + i.h) / 2 - 1, i }),
    );
    return list.sort((a, b) => a.depth - b.depth);
  }, [g, area]);
  const occupied = (x: number, y: number, w: number, h: number, skip?: string) => {
    if (x < 0 || y < 0 || x + w > GW || y + h > GH) return true;
    return objs.some((o) => o.id !== skip && x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  };
  const live = useRef({ objs, edit, toCell, drag, occupied, onMove, onSelect });
  useEffect(() => {
    live.current = { objs, edit, toCell, drag, occupied, onMove, onSelect };
  });
  // Handlery gestów wywoływane są wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => live.current.edit,
      onPanResponderGrant: (e) => {
        const L = live.current;
        const [cx, cy] = L.toCell(e.nativeEvent.locationX, e.nativeEvent.locationY);
        const hit = [...L.objs].reverse().find((o) => cx >= o.x && cx < o.x + o.w && cy >= o.y && cy < o.y + o.h);
        if (L.edit && hit) setDrag({ type: hit.type, id: hit.id, x: hit.x, y: hit.y, w: hit.w, h: hit.h });
      },
      onPanResponderMove: (e) => {
        const L = live.current;
        if (!L.drag) return;
        const [cx, cy] = L.toCell(e.nativeEvent.locationX, e.nativeEvent.locationY);
        if (cx !== L.drag.x || cy !== L.drag.y) setDrag({ ...L.drag, x: cx, y: cy });
      },
      onPanResponderRelease: (e) => {
        const L = live.current;
        const [cx, cy] = L.toCell(e.nativeEvent.locationX, e.nativeEvent.locationY);
        if (L.drag) {
          const orig = L.objs.find((o) => o.id === L.drag!.id);
          if (orig && (orig.x !== L.drag.x || orig.y !== L.drag.y)) {
            if (!L.occupied(L.drag.x, L.drag.y, L.drag.w, L.drag.h, L.drag.id)) L.onMove(L.drag.type, L.drag.id, L.drag.x, L.drag.y);
            else toast(t('err.collision'));
          } else L.onSelect({ type: L.drag.type, id: L.drag.id });
          setDrag(null);
          return;
        }
        const hit = [...L.objs].reverse().find((o) => cx >= o.x && cx < o.x + o.w && cy >= o.y && cy < o.y + o.h);
        if (hit) L.onSelect({ type: hit.type, id: hit.id });
        else if (cx >= 0 && cy >= 0 && cx < GW && cy < GH) L.onSelect({ type: 'cell', x: cx, y: cy });
        else L.onSelect(null);
      },
      onPanResponderTerminate: () => setDrag(null),
    }),
  );
  const sky = SKY(g.local_hour, g.background);
  const ground = GROUND[g.background] ?? GROUND.meadow;
  const night = sky[0] === '#26304F';
  const tileFor = (x: number, y: number) => {
    const [ax, ay] = toScreen(x, y);
    const [bx, by] = toScreen(x + 1, y);
    const [cx2, cy2] = toScreen(x + 1, y + 1);
    const [dx, dy] = toScreen(x, y + 1);
    return `${ax},${ay} ${bx},${by} ${cx2},${cy2} ${dx},${dy}`;
  };
  const center = (x: number, y: number, w = 1, h = 1) => toScreen(x + w / 2, y + h / 2);
  const ghostBad = drag ? occupied(drag.x, drag.y, drag.w, drag.h, drag.id) : false;
  const pet = g.pet && g.pet.area === area ? g.pet : null;
  const [px, py] = !pet ? [0, 0] : pet.activity === 'sleep_tree' ? [W - TW * 2.2, top + TW * 0.35] : center(Math.min(GW - 1, Math.max(0, pet.x)), Math.min(GH - 1, Math.max(0, pet.y)));
  const a11y = t('garden.scene_a11y', { n: objs.filter((o) => o.type === 'plant').length, bloom: g.plants.filter((p) => p.bloom && !p.archived).length });
  return (
    <View style={{ width: W, height: H, borderRadius: R.card, overflow: 'hidden', alignSelf: 'center' }} accessible accessibilityLabel={a11y} testID="garden-scene" {...pan.panHandlers}>
      <Svg width={W} height={H}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset="1" stopColor={sky[1]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#sky)" />
        {g.background === 'mountains' ? (
          <Path
            d={`M0 ${top} L${W * 0.2} ${top - TW} L${W * 0.38} ${top - TW * 0.4} L${W * 0.6} ${top - TW * 1.3} L${W * 0.82} ${top - TW * 0.5} L${W} ${top - TW * 0.9} V${top} Z`}
            fill="#B6BFC9"
            stroke={C.ink}
            strokeWidth={2}
          />
        ) : null}
        {g.background === 'seaside' ? <Rect x={0} y={top - TW * 0.5} width={W} height={TW * 0.5} fill="#8EC3E6" /> : null}
        {night ? Array.from({ length: 14 }, (_, i) => <Circle key={i} cx={(((i * 97) % 100) / 100) * W} cy={(((i * 37) % 60) / 100) * top} r={1.6} fill="#FFF7D6" />) : null}
        {g.season === 'winter' ? Array.from({ length: 18 }, (_, i) => <Circle key={'s' + i} cx={(((i * 53) % 100) / 100) * W} cy={(((i * 71) % 100) / 100) * H} r={2.2} fill={C.white} opacity={0.85} />) : null}
        {Array.from({ length: GW * GH }, (_, k) => {
          const x = k % GW;
          const y = Math.floor(k / GW);
          return <Polygon key={k} points={tileFor(x, y)} fill={(x + y) % 2 ? ground[0] : ground[1]} stroke="rgba(20,20,20,0.18)" strokeWidth={1} />;
        })}
        {/* drzewo związku za grządkami */}
        <G onPress={() => router.push('/us/tree')}>
          <TreeArt stage={treeIdx} cx={W - TW * 1.1} by={top + TW * 0.2} s={TW * 2.2} />
        </G>
        {sel?.type === 'cell' ? <Polygon points={tileFor(sel.x, sel.y)} fill="rgba(255,255,255,0.55)" stroke={C.ink} strokeWidth={2} /> : null}
        {objs.map((o) => {
          const dragging = drag?.id === o.id;
          const [cx, cy] = dragging ? center(drag!.x, drag!.y, o.w, o.h) : center(o.x, o.y, o.w, o.h);
          const by = cy + TW * 0.12;
          const selected = (sel?.type === 'plant' || sel?.type === 'item') && sel.id === o.id;
          return (
            <G key={o.key} opacity={dragging ? 0.75 : 1}>
              {selected ? <Ellipse cx={cx} cy={by} rx={TW * 0.42 * o.w} ry={TW * 0.2 * o.h} fill="rgba(255,255,255,0.7)" stroke={C.ink} strokeWidth={2} /> : null}
              {o.p ? <PlantArt species={o.p.species} stage={o.p.stage} pot={o.p.pot} cx={cx} by={by} s={TW * 1.25} thirsty={o.p.needs_water && o.p.stage < 4} /> : null}
              {o.i ? <DecoArt id={o.i.item_id} cx={cx} by={by} tile={TW * 0.7} w={o.w} h={o.h} /> : null}
              {o.p?.bloom && !o.p.claimed ? <Circle cx={cx + TW * 0.32} cy={by - TW * 1.0} r={TW * 0.12} fill={C.butter} stroke={C.ink} strokeWidth={2} /> : null}
            </G>
          );
        })}
        {drag ? <Polygon points={tileFor(drag.x, drag.y)} fill={ghostBad ? 'rgba(229,83,61,0.45)' : 'rgba(255,255,255,0.45)'} stroke={C.ink} strokeWidth={2} /> : null}
      </Svg>
      {pet ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: px - TW * 0.55, top: py - TW * 0.95 }}>
          <PetView size={TW * 1.1} mood={pet.activity.startsWith('sleep') ? 'sleepy' : pet.activity === 'walk' ? 'calm' : 'happy'} outfit={pet.outfit} heart={pet.activity === 'happy' || pet.activity === 'cheer'} />
        </View>
      ) : null}
      {pet ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: S.s, top: S.s, backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: R.pill, paddingHorizontal: S.s, paddingVertical: 4 }}>
          <Txt v="small">{t(`garden.pet.${pet.activity}` as Key, { name: pet.name })}</Txt>
        </View>
      ) : null}
    </View>
  );
}

function PlantSheet({ p, g, run, onClose }: { p: PlantT; g: Garden; run: (fn: () => Promise<unknown>, ok?: string) => void; onClose: () => void }) {
  const [name, setName] = useState(p.name);
  const pots = g.items.filter((i) => i.kind === 'pot').map((i) => i.item_id);
  const label = p.name || t(`plant.${p.species}` as Key);
  const waterReason =
    p.water >= 1
      ? t('garden.full')
      : p.water_room <= 0
        ? t('garden.too_early', { date: fmtDate(p.ready_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })
        : g.water <= 0
          ? t('garden.no_water')
          : null;
  return (
    <Card tint="white" style={{ gap: S.s, borderWidth: 2, borderColor: C.ink }} testID="plant-sheet">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
        <View style={{ backgroundColor: RARITY_TINT[p.rarity], borderRadius: R.pill, paddingHorizontal: S.s, paddingVertical: 2, borderWidth: 1.5, borderColor: C.ink }}>
          <Txt v="small">{t(`garden.rarity.${p.rarity}` as Key)}</Txt>
        </View>
        <Txt v="h3" style={{ flex: 1 }} numberOfLines={1}>
          {label}
        </Txt>
        <IconBtn name="close" label={t('common.close')} onPress={onClose} />
      </View>
      <Txt>{t(`garden.stage.${p.stage_name}` as Key)}</Txt>
      <Txt v="small" color={C.muted}>
        {t('garden.time')}
      </Txt>
      <Progress value={p.time} color={C.ink} />
      <Txt v="small" color={C.muted}>
        {t('garden.water_need', { n: p.water_given, of: p.water_total })}
      </Txt>
      <Progress value={p.water} color="#3D8BC9" />
      {p.bloom ? (
        p.claimed ? (
          <Btn kind="outline" label={t('garden.archive')} onPress={() => run(() => gardenAct(`plants/${p.id}/archive`), t('garden.archived'))} />
        ) : (
          <Btn kind="tomato" icon="gift" label={t('garden.claim')} onPress={() => run(() => gardenAct(`plants/${p.id}/claim`), t('garden.claimed'))} testID="plant-claim" />
        )
      ) : (
        <>
          <Btn
            icon="drop"
            label={t('garden.water_btn', { n: Math.min(g.pour, Math.max(0, p.water_room), g.water) || g.pour })}
            disabled={!!waterReason}
            onPress={() => run(() => gardenAct('water', { plant_id: p.id }))}
            testID="plant-water"
          />
          {waterReason ? (
            <Txt v="small" color={C.muted}>
              {waterReason}
            </Txt>
          ) : null}
        </>
      )}
      <Field label={t('garden.name')} value={name} onChangeText={setName} maxLength={24} onEndEditing={() => name !== p.name && run(() => patchPlant(p.id, { name }))} returnKeyType="done" />
      {pots.length > 1 ? (
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {pots.map((pt) => (
            <Chip key={pt} label={t(`garden.item.${pt}` as Key)} on={p.pot === pt} onPress={() => run(() => patchPlant(p.id, { pot: pt }))} />
          ))}
        </View>
      ) : null}
      <MemoryLink p={p} run={run} />
    </Card>
  );
}

async function patchPlant(id: string, body: Record<string, unknown>) {
  const { patch } = await import('@/api/client');
  const g = await patch<Garden>(`/garden/plants/${id}`, body);
  const { setData } = await import('@/api/query');
  setData<Garden>('/garden', () => g);
}

function MemoryLink({ p, run }: { p: PlantT; run: (fn: () => Promise<unknown>) => void }) {
  const [open, setOpen] = useState(false);
  const q = useQuery<{ items: { id: string; title: string; day: string }[] }>(open ? '/space/memories' : null);
  if (p.memory_id && !open)
    return (
      <View style={{ flexDirection: 'row', gap: S.s }}>
        <Btn small kind="outline" icon="photo" label={t('garden.open_memory')} onPress={() => router.push(`/us/memory/${p.memory_id}`)} />
        <Btn small kind="ghost" label={t('garden.unlink')} onPress={() => run(() => patchPlant(p.id, { clear_memory: true }))} />
      </View>
    );
  if (!open) return <Btn small kind="ghost" icon="photo" label={t('garden.link_memory')} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: S.s }}>
      {(q.data?.items ?? []).slice(0, 8).map((m) => (
        <Chip
          key={m.id}
          label={`${m.title} · ${fmtDate(m.day)}`}
          onPress={() => {
            setOpen(false);
            run(() => patchPlant(p.id, { memory_id: m.id }));
          }}
        />
      ))}
      {q.data && !q.data.items.length ? (
        <Txt v="small" color={C.muted}>
          {t('garden.no_memories')}
        </Txt>
      ) : null}
    </View>
  );
}

function PlantPicker({ g, area, cell, run, onDone, full }: { g: Garden; area: number; cell: { x: number; y: number }; run: (fn: () => Promise<unknown>, ok?: string) => void; onDone: () => void; full: boolean }) {
  const seeds = Object.entries(g.seeds);
  return (
    <Card tint="white" style={{ gap: S.s, borderWidth: 2, borderColor: C.ink }}>
      <Txt v="title">{t('garden.plant_here')}</Txt>
      {full ? (
        <Txt v="small">{t('garden.full_slots')}</Txt>
      ) : seeds.length ? (
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {seeds.map(([sp, n]) => (
            <Chip
              key={sp}
              label={`${t(`plant.${sp}` as Key)} × ${n}`}
              onPress={() => {
                onDone();
                run(() => gardenAct('plant', { species: sp, area, x: cell.x, y: cell.y }), t('garden.planted'));
              }}
            />
          ))}
        </View>
      ) : (
        <Txt v="small">{t('garden.no_seeds')}</Txt>
      )}
    </Card>
  );
}

function Tasks({ g, run }: { g: Garden; run: (fn: () => Promise<unknown>, ok?: string) => void }) {
  return (
    <View style={{ gap: S.s }}>
      <Txt v="h3">{t('garden.today')}</Txt>
      {g.tasks.map((tk) => (
        <View key={tk.id} style={{ backgroundColor: C.white, borderRadius: 20, padding: S.m, gap: 6 }} accessible accessibilityLabel={`${t(`garden.task.${tk.id}` as Key)} ${tk.progress}/${tk.target}`}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt v="title">{t(`garden.task.${tk.id}` as Key)}</Txt>
            <Txt v="small">{tk.done ? t('common.done') : `+${tk.coins}`}</Txt>
          </View>
          <Progress value={tk.progress / tk.target} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        <Btn
          small
          kind="outline"
          icon="leaf"
          disabled={g.seed_of_day.claimed}
          label={g.seed_of_day.claimed ? t('garden.seed_taken') : t('garden.seed_day', { name: t(`plant.${g.seed_of_day.species}` as Key) })}
          onPress={() => run(() => gardenAct('seed-of-day'), t('garden.seed_got'))}
          testID="seed-of-day"
        />
        {g.pet ? (
          <Btn
            small
            kind="outline"
            icon="paw"
            disabled={g.pet.found_today}
            label={g.pet.found_today ? t('garden.pet_found_done') : t('garden.pet_find', { name: g.pet.name })}
            onPress={() =>
              run(async () => {
                const r = (await gardenAct('pet-find')) as Garden & { found?: { water?: number; coins?: number; seed?: string } };
                const f = r.found;
                if (f) toast(f.water !== undefined ? t('garden.found_water', { n: f.water }) : f.coins ? t('garden.found_coins', { n: f.coins }) : t('garden.found_seed', { name: t(`plant.${f.seed}` as Key) }));
              })
            }
          />
        ) : null}
      </View>
    </View>
  );
}

function Storage({ g, area, run }: { g: Garden; area: number; run: (fn: () => Promise<unknown>) => void }) {
  const stored = g.items.filter((i) => i.kind === 'deco' && i.x === null);
  if (!stored.length) return null;
  const place = async (i: ItemT) => {
    for (let y = 0; y < g.grid.h; y++)
      for (let x = 0; x < g.grid.w; x++) {
        try {
          await moveObjects(g.version, [{ type: 'item', id: i.id, area, x, y }]);
          return;
        } catch (e) {
          if ((e as ApiError).code !== 'collision') throw e;
        }
      }
  };
  return (
    <View style={{ gap: S.s }}>
      <Txt v="title">{t('garden.storage')}</Txt>
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        {stored.map((i) => (
          <Chip key={i.id} label={t(`garden.item.${i.item_id}` as Key)} onPress={() => run(() => place(i))} />
        ))}
      </View>
    </View>
  );
}

function Shop({ g, run }: { g: Garden; run: (fn: () => Promise<unknown>, ok?: string) => void }) {
  const [tab, setTab] = useState<'seeds' | 'deco' | 'style'>('seeds');
  const buy = (kind: 'seed' | 'item', id: string, premium: boolean, locked: boolean) => {
    if (locked && premium && !g.premium) return router.push('/premium');
    run(() => gardenAct('buy', { kind, id }), t('garden.bought'));
  };
  return (
    <View style={{ gap: S.s }}>
      <Txt v="h3">{t('garden.shop')}</Txt>
      <Segmented
        value={tab}
        options={[
          { v: 'seeds', label: t('garden.tab.seeds') },
          { v: 'deco', label: t('garden.tab.deco') },
          { v: 'style', label: t('garden.tab.style') },
        ]}
        onChange={setTab}
      />
      {tab === 'seeds'
        ? g.shop.seeds.map((s) => (
            <ShopRow
              key={s.id}
              title={t(`plant.${s.id}` as Key)}
              tint={RARITY_TINT[s.rarity]}
              sub={`${t(`garden.rarity.${s.rarity}` as Key)} · ${t('garden.grow', { d: Math.round(s.hours / 24) || 1, w: s.water })} · +${s.coins}`}
              price={s.price}
              locked={s.locked}
              lockText={s.premium && !g.premium ? t('common.premium') : t('garden.from_lvl', { n: s.level })}
              canAfford={g.coins >= s.price}
              onPress={() => buy('seed', s.id, s.premium, s.locked)}
            />
          ))
        : g.shop.items
            .filter((i) => (tab === 'deco' ? i.kind === 'deco' : i.kind !== 'deco'))
            .map((i) =>
              i.kind !== 'deco' && i.owned ? (
                <ShopRow
                  key={i.id}
                  title={t(`garden.item.${i.id}` as Key)}
                  sub={t('garden.owned')}
                  price={0}
                  owned
                  active={g.background === i.id}
                  onPress={() => i.kind === 'background' && run(() => gardenAct('background', { id: i.id }))}
                />
              ) : (
                <ShopRow
                  key={i.id}
                  title={t(`garden.item.${i.id}` as Key)}
                  sub={i.seasonal ? t('garden.seasonal') : i.kind === 'deco' ? t('garden.size', { w: i.w, h: i.h }) : t(`garden.kind.${i.kind}` as Key)}
                  price={i.price}
                  locked={i.locked}
                  lockText={i.premium && !g.premium ? t('common.premium') : t('garden.from_lvl', { n: i.level })}
                  canAfford={g.coins >= i.price}
                  onPress={() => buy('item', i.id, i.premium, i.locked)}
                />
              ),
            )}
    </View>
  );
}

function ShopRow({
  title,
  sub,
  price,
  locked,
  lockText,
  canAfford = true,
  onPress,
  tint,
  owned,
  active,
}: {
  title: string;
  sub: string;
  price: number;
  locked?: boolean;
  lockText?: string;
  canAfford?: boolean;
  onPress: () => void;
  tint?: string;
  owned?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}, ${owned ? (active ? t('garden.active') : t('garden.use')) : locked ? lockText : t('garden.price_a11y', { n: price })}`}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.m, backgroundColor: C.white, borderRadius: 20, padding: S.m, minHeight: 64, opacity: pressed ? 0.8 : locked ? 0.6 : 1 })}
    >
      {tint ? <View style={{ width: 14, height: 40, borderRadius: 7, backgroundColor: tint, borderWidth: 1.5, borderColor: C.ink }} /> : null}
      <View style={{ flex: 1 }}>
        <Txt v="title">{title}</Txt>
        <Txt v="small" color={C.muted} numberOfLines={2}>
          {sub}
        </Txt>
      </View>
      {owned ? (
        <Txt v="label">{active ? t('garden.active') : t('garden.use')}</Txt>
      ) : locked ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="lock" size={16} />
          <Txt v="small">{lockText}</Txt>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: canAfford ? 1 : 0.45 }}>
          <Icon name="coin" size={18} />
          <Txt v="title">{price}</Txt>
        </View>
      )}
    </Pressable>
  );
}

function Collection({ plants }: { plants: PlantT[] }) {
  if (!plants.length) return null;
  return (
    <View style={{ gap: S.s }}>
      <Txt v="title">{t('garden.collection', { n: plants.length })}</Txt>
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        {plants.map((p) => (
          <Chip key={p.id} label={p.name || t(`plant.${p.species}` as Key)} />
        ))}
      </View>
    </View>
  );
}
