// Płótno do rysowania (Rysuj i zgaduj, Wspólne płótno). Punkty znormalizowane 0..1, by działało na różnych ekranach.
import { useEffect, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { C } from '@/ui/theme';
import type { Stroke } from './types';

export const strokePath = (pts: number[], w: number, h: number) => {
  if (pts.length < 2) return '';
  let d = `M${(pts[0] * w).toFixed(1)} ${(pts[1] * h).toFixed(1)}`;
  for (let i = 2; i < pts.length; i += 2) d += ` L${(pts[i] * w).toFixed(1)} ${(pts[i + 1] * h).toFixed(1)}`;
  if (pts.length === 2) d += ` l0.1 0.1`;
  return d;
};

export function StrokesView({ strokes, size, bg = C.white }: { strokes: Stroke[]; size: number; bg?: string }) {
  return (
    <View style={{ width: size, height: size, backgroundColor: bg, borderRadius: 20, overflow: 'hidden' }}>
      <Svg width={size} height={size}>
        {strokes.map((s, i) => (
          <Path key={i} d={strokePath(s.pts, size, size)} stroke={s.c ?? C.ink} strokeWidth={(s.w ?? 0.012) * size} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
      </Svg>
    </View>
  );
}

export function DrawPad({
  size,
  strokes,
  onChange,
  color = C.ink,
  width = 0.012,
  onStroke,
  onLive,
  disabled,
  label,
}: {
  size: number;
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
  color?: string;
  width?: number;
  onStroke?: (s: Stroke) => void;
  onLive?: (pts: number[]) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [cur, setCur] = useState<number[] | null>(null);
  const curRef = useRef<number[] | null>(null);
  const stRef = useRef(strokes);
  const cfg = useRef({ color, width, onChange, onStroke, onLive, disabled, size });
  useEffect(() => {
    stRef.current = strokes;
    cfg.current = { color, width, onChange, onStroke, onLive, disabled, size };
  });
  const add = (x: number, y: number) => {
    const { size, onLive } = cfg.current;
    const p = curRef.current ?? [];
    const nx = Math.round(Math.max(0, Math.min(1, x / size)) * 1000) / 1000;
    const ny = Math.round(Math.max(0, Math.min(1, y / size)) * 1000) / 1000;
    const l = p.length;
    if (l >= 2 && Math.abs(p[l - 2] - nx) + Math.abs(p[l - 1] - ny) < 0.004) return;
    const next = [...p, nx, ny];
    curRef.current = next;
    setCur(next);
    if (onLive && next.length % 8 === 0) onLive(next.slice(-10));
  };
  // Handlery gestów wywoływane są wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !cfg.current.disabled,
      onMoveShouldSetPanResponder: () => !cfg.current.disabled,
      onPanResponderGrant: (e) => {
        curRef.current = [];
        add(e.nativeEvent.locationX, e.nativeEvent.locationY);
      },
      onPanResponderMove: (e) => add(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderRelease: () => {
        const p = curRef.current;
        curRef.current = null;
        setCur(null);
        if (p && p.length >= 2) {
          const { color, width, onChange, onStroke } = cfg.current;
          const s = { pts: p.length > 600 ? p.slice(0, 600) : p, c: color, w: width };
          onChange([...stRef.current, s]);
          onStroke?.(s);
        }
      },
      onPanResponderTerminationRequest: () => false,
    }),
  );
  return (
    <View accessibilityLabel={label} accessibilityHint="✎" {...pan.panHandlers} style={{ width: size, height: size, backgroundColor: C.white, borderRadius: 20, overflow: 'hidden' }}>
      <Svg width={size} height={size} pointerEvents="none">
        {strokes.map((s, i) => (
          <Path key={i} d={strokePath(s.pts, size, size)} stroke={s.c ?? C.ink} strokeWidth={(s.w ?? width) * size} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
        {cur ? <Path d={strokePath(cur, size, size)} stroke={color} strokeWidth={width * size} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
      </Svg>
    </View>
  );
}
