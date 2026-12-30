import { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ApiError, get, post, uuid } from '@/api/client';
import { send, useLive, useLiveStatus } from '@/api/live';
import { t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { DrawPad, strokePath } from '@/game/DrawPad';
import type { Stroke } from '@/game/types';
import { act, confirmAsk } from '@/ui/forms';
import { Btn, ErrorView, Header, Loading, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type S2 = Stroke & { seq: number; user_id: string; undone: boolean };
const COLORS = [C.ink, C.tomato, '#3F7BE0', '#3FBF5A', C.butter, C.lavender, C.cream];
const WIDTHS = [0.006, 0.012, 0.024, 0.05];
const NAME = 'main';

export default function Canvas() {
  const { width } = useWindowDimensions();
  const size = Math.min(width, 560) - S.page * 2;
  const me = useCouple().data?.me.id;
  const pn = partnerName(useCouple().data);
  const live = useLiveStatus();
  const [strokes, setStrokes] = useState<S2[] | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [color, setColor] = useState<string>(C.ink);
  const [w, setW] = useState(WIDTHS[1]);
  const [ghost, setGhost] = useState<{ pts: number[]; c: string; w: number } | null>(null);
  const seq = useRef(0);
  const [pending, setPending] = useState<Stroke[]>([]);

  const load = async (full = false) => {
    try {
      const r = await get<{ strokes: S2[]; seq: number }>(`/space/canvas/${NAME}?after=${full ? 0 : seq.current}`);
      seq.current = r.seq;
      setStrokes((s) => (full || !s ? r.strokes : [...s, ...r.strokes.filter((x) => !s.some((y) => y.seq === x.seq))]));
      setErr(null);
    } catch (e) {
      setErr(e as ApiError);
    }
  };
  useEffect(() => {
    void load(true);
  }, []);
  useLive((e) => {
    if (e.type === 'canvas' && e.data.name === NAME) {
      const d = e.data as { stroke?: S2; undo?: number; clear?: boolean };
      if (d.clear) setStrokes([]);
      else if (d.undo) setStrokes((s) => s?.map((x) => (x.seq === d.undo ? { ...x, undone: true } : x)) ?? s);
      else if (d.stroke) {
        seq.current = Math.max(seq.current, d.stroke.seq);
        setStrokes((s) => (s && !s.some((x) => x.seq === d.stroke!.seq) ? [...s, d.stroke!] : s));
        if (d.stroke.user_id !== me) setGhost(null);
      }
    } else if (e.type === 'live.stroke' && e.data.from !== me && e.data.canvas === NAME) {
      setGhost({ pts: e.data.pts as number[], c: (e.data.color as string) ?? C.ink, w: (e.data.w as number) ?? 0.012 });
    } else if (e.type === 'hello') void load();
  });

  const onStroke = async (s: Stroke) => {
    setPending((p) => [...p, s]);
    const idem = uuid();
    // ponawianie przy chwilowym braku sieci; idempotencja po stronie serwera chroni przed duplikatem
    for (let i = 0; i < 3; i++) {
      try {
        const r = await post<S2>(`/space/canvas/${NAME}`, { pts: s.pts, c: s.c ?? color, w: s.w ?? w, idem });
        setPending((p) => p.filter((x) => x !== s));
        setStrokes((st) => (st && !st.some((x) => x.seq === r.seq) ? [...st, r] : st));
        return;
      } catch {
        await new Promise((res) => setTimeout(res, 800 * (i + 1)));
      }
    }
    setPending((p) => p.filter((x) => x !== s));
    setErr(new ApiError(0, 'offline'));
  };

  if (!strokes) return <Screen header={<Header title={t('feat.canvas')} />}>{err ? <ErrorView error={err} onRetry={() => load(true)} /> : <Loading />}</Screen>;
  const visible: Stroke[] = [...strokes.filter((s) => !s.undone), ...pending];
  return (
    <Screen header={<Header title={t('feat.canvas')} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: live === 'partner' ? C.online : C.dim }} />
        <Txt v="small">{live === 'partner' ? t('canvas.here', { name: pn }) : t('canvas.async', { name: pn })}</Txt>
      </View>
      {err ? <Txt color={C.tomatoDark}>{t('err.offline')}</Txt> : null}
      <View>
        <DrawPad
          size={size}
          strokes={visible}
          onChange={() => undefined}
          onStroke={(s) => void onStroke({ ...s, c: color, w })}
          onLive={(pts) => send({ t: 'stroke', pts: pts.slice(-64), color, w, canvas: NAME })}
          color={color}
          width={w}
          label={t('feat.canvas')}
        />
        {ghost ? (
          <Svg width={size} height={size} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
            <Path d={strokePath(ghost.pts, size, size)} stroke={ghost.c} strokeOpacity={0.5} strokeWidth={ghost.w * size} strokeLinecap="round" fill="none" />
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {COLORS.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ selected: color === c }}
            accessibilityLabel={t('canvas.color')}
            hitSlop={4}
            onPress={() => setColor(c)}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: color === c ? 4 : 1.5, borderColor: C.ink }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: S.s }}>
        {WIDTHS.map((x) => (
          <Pressable
            key={x}
            accessibilityRole="radio"
            accessibilityState={{ selected: w === x }}
            accessibilityLabel={t('canvas.width')}
            onPress={() => setW(x)}
            style={{ flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: w === x ? C.ink : C.white }}
          >
            <View style={{ width: Math.max(4, x * 300), height: Math.max(4, x * 300), borderRadius: 40, backgroundColor: w === x ? C.cream : C.ink }} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: S.s }}>
        <Btn
          small
          style={{ flex: 1 }}
          kind="outline"
          icon="undo"
          label={t('canvas.undo')}
          onPress={() =>
            void act(() => post(`/space/canvas/${NAME}/undo`)).then((r) => r && (r as { seq?: number }).seq && setStrokes((s) => s?.map((x) => (x.seq === (r as { seq: number }).seq ? { ...x, undone: true } : x)) ?? s))
          }
        />
        <Btn
          small
          kind="ghost"
          icon="trash"
          label={t('canvas.clear')}
          onPress={async () => (await confirmAsk(t('canvas.clear_q'), t('canvas.clear_body'), t('canvas.clear'))) && act(() => post(`/space/canvas/${NAME}/clear`)).then((r) => r && setStrokes([]))}
        />
      </View>
    </Screen>
  );
}
