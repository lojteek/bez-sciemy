import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, type GestureResponderEvent, type LayoutChangeEvent, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { arc, blob, brush, clampGaze, heartPath, loop, quad, type P } from '@/lib/brush';
import { C } from './theme';

export type Expression =
  | 'open'
  | 'happy'
  | 'excited'
  | 'side'
  | 'sleepy'
  | 'laugh'
  | 'sad'
  | 'angry'
  | 'closed'
  | 'love'
  | 'worried'
  | 'wide';

export type EyeConfig = {
  brows?: 'none' | 'soft' | 'arched' | 'bold' | 'worried';
  lashes?: 'none' | 'short' | 'long' | 'flutter';
  glasses?: 'none' | 'round' | 'square' | 'sun';
  accessory?: 'none' | 'heart' | 'sparkle' | 'bow' | 'freckles' | 'blush';
  shape?: 'round' | 'almond' | 'sleepy' | 'wide';
  pupil?: 'dot' | 'big' | 'side';
  color?: 'ink' | 'tomato' | 'lavender' | 'powder' | 'butter';
};

type Props = {
  expression?: Expression;
  width?: number;
  color?: string;
  fill?: string; // wnętrze oka (domyślnie przezroczyste jak na wzorach)
  gaze?: [number, number];
  config?: EyeConfig;
  seed?: number;
  blink?: boolean;
  track?: boolean; // śledzenie dotyku w obrębie komponentu
  rays?: boolean;
  heart?: boolean;
  style?: ViewStyle;
  label?: string;
};

const L: P = [68, 80];
const Rr: P = [172, 80];
const RX = 44;
const RY = 28;
const W = 9.5;

function EyesImpl({
  expression = 'open',
  width = 160,
  color = C.ink,
  fill,
  gaze,
  config,
  seed = 3,
  blink = true,
  track = false,
  rays,
  heart,
  style,
  label,
}: Props) {
  const [blinking, setBlinking] = useState(false);
  const [touch, setTouch] = useState<[number, number] | null>(null);
  const [reduce, setReduce] = useState(false);
  const size = useRef({ w: width, h: (width * 130) / 240 });

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!blink || reduce) return;
    let t: ReturnType<typeof setTimeout>;
    let t2: ReturnType<typeof setTimeout>;
    const loopBlink = () => {
      t = setTimeout(() => {
        setBlinking(true);
        t2 = setTimeout(() => {
          setBlinking(false);
          loopBlink();
        }, 130);
      }, 2400 + ((seed * 977) % 2600) + Math.random() * 1800);
    };
    loopBlink();
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [blink, reduce, seed]);

  const ex: Expression = blinking && ['open', 'side', 'excited', 'love', 'wide', 'worried', 'sad'].includes(expression) ? 'closed' : expression;
  const g = touch ?? gaze ?? (config?.pupil === 'side' ? [0.6, 0.2] : [-0.2, 0.6]);
  const [gx, gy] = clampGaze(g[0], g[1]);
  const ink = config?.color && config.color !== 'ink' && color === C.ink ? C[config.color] : color;

  const paths = useMemo(() => build(ex, gx, gy, config ?? {}, seed, rays, heart), [ex, gx, gy, config, seed, rays, heart]);

  const onMove = (e: GestureResponderEvent) => {
    if (!track || reduce) return;
    const { locationX, locationY } = e.nativeEvent;
    const { w, h } = size.current;
    setTouch([(locationX / w - 0.5) * 2.4, (locationY / h - 0.55) * 2.4]);
  };

  return (
    <View
      style={[{ width, height: (width * 130) / 240 }, style]}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      onLayout={(e: LayoutChangeEvent) => (size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onStartShouldSetResponder={() => track}
      onMoveShouldSetResponder={() => track}
      onResponderGrant={onMove}
      onResponderMove={onMove}
      onResponderRelease={() => setTouch(null)}
      onResponderTerminate={() => setTouch(null)}
    >
      <Svg width="100%" height="100%" viewBox="0 0 240 130">
        {fill ? (
          <G>
            <Path d={eyeWhite(L)} fill={fill} />
            <Path d={eyeWhite(Rr)} fill={fill} />
          </G>
        ) : null}
        {paths.fills.map((d, i) => (
          <Path key={'f' + i} d={d} fill={ink} />
        ))}
        {paths.strokes.map((d, i) => (
          <Path key={'s' + i} d={d} fill={ink} />
        ))}
        {paths.accent.map((d, i) => (
          <Path key={'a' + i} d={d} fill={C.tomato} />
        ))}
        {paths.blush.map(([x, y], i) => (
          <Circle key={'b' + i} cx={x} cy={y} r={9} fill={C.powder} opacity={0.9} />
        ))}
      </Svg>
    </View>
  );
}

function eyeWhite(c: P) {
  const pts = arc(c[0], c[1], RX - 2, RY - 2, 0, Math.PI * 2, 30);
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z';
}

function build(ex: Expression, gx: number, gy: number, cfg: EyeConfig, seed: number, rays?: boolean, heart?: boolean) {
  const strokes: string[] = [];
  const fills: string[] = [];
  const accent: string[] = [];
  const blush: P[] = [];
  const eyes: [P, number][] = [
    [L, 0],
    [Rr, 1],
  ];
  const shape = cfg.shape ?? 'round';
  const ry = shape === 'almond' ? RY - 4 : shape === 'wide' ? RY + 4 : RY;
  const pupilR = cfg.pupil === 'big' ? 19 : 15.5;
  const browStyle = cfg.brows ?? 'soft';

  for (const [c, i] of eyes) {
    const s = seed * 13 + i * 31;
    const mirror = i === 0 ? 1 : -1;
    const [cx, cy] = c;
    switch (ex) {
      case 'happy': {
        // zamknięte, uśmiechnięte oko: łuk ⌒
        strokes.push(brush(arc(cx, cy + 14, RX - 4, ry + 4, Math.PI * 1.08, Math.PI * 1.92, 22), W, s));
        break;
      }
      case 'laugh': {
        // ^  z dwóch kresek
        strokes.push(brush(quad([cx - 34, cy + 10], [cx - 10, cy - 18], [cx + 2, cy - 14]), W, s));
        strokes.push(brush(quad([cx + 2, cy - 14], [cx + 16, cy - 10], [cx + 34, cy + 10]), W, s + 1));
        break;
      }
      case 'closed': {
        strokes.push(brush(quad([cx - RX + 2, cy + 2], [cx, cy + 10], [cx + RX - 2, cy + 2]), W, s));
        break;
      }
      case 'sleepy': {
        // powieka prosta, dolna połowa wypełniona (jak „Po zmroku”)
        const lid = cy - 2;
        strokes.push(brush(quad([cx - RX, lid], [cx, lid - 4], [cx + RX, lid]), W + 1, s));
        const half = arc(cx, lid, RX - 3, ry - 2, 0, Math.PI, 20);
        fills.push('M' + half.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z');
        strokes.push(brush(arc(cx, lid, RX, ry, 0.05, Math.PI - 0.05, 22), W, s + 2));
        break;
      }
      default: {
        const ryy = ex === 'wide' ? ry + 5 : ry;
        strokes.push(loop(cx, cy, RX, ryy, W, s));
        let px = gx;
        let py = gy;
        if (ex === 'side') {
          px = 0.75;
          py = 0.15;
        }
        if (ex === 'sad') py = 0.7;
        if (ex === 'worried') {
          px = -0.6 * mirror;
          py = 0.3;
        }
        const ox = cx + px * (RX - pupilR - 8);
        const oy = cy + py * (ryy - pupilR * 0.45);
        fills.push(blob(ox, oy, ex === 'wide' ? pupilR - 3 : pupilR, s + 5));
        if (ex === 'side') {
          // ciężka powieka dla spojrzenia z ukosa
          strokes.push(brush(quad([cx - RX + 4, cy - 6], [cx, cy - 12], [cx + RX - 4, cy - 6]), W - 1, s + 9));
        }
      }
    }

    // brwi
    const browY = cy - ry - 16;
    if (browStyle !== 'none' && !['laugh'].includes(ex)) {
      let p0: P = [cx - 30, browY + 8];
      let pc: P = [cx, browY - 8];
      let p1: P = [cx + 30, browY + 8];
      if (ex === 'angry' || browStyle === 'bold') {
        const inner = ex === 'angry' ? 14 : 0;
        p0 = i === 0 ? [cx - 30, browY - 2] : [cx - 30, browY + inner];
        p1 = i === 0 ? [cx + 30, browY + inner] : [cx + 30, browY - 2];
        pc = [cx, browY - 4];
      }
      if (ex === 'sad' || ex === 'worried' || browStyle === 'worried') {
        p0 = i === 0 ? [cx - 30, browY + 10] : [cx - 30, browY - 4];
        p1 = i === 0 ? [cx + 30, browY - 4] : [cx + 30, browY + 10];
        pc = [cx, browY - 2];
      }
      if (browStyle === 'arched') pc = [cx, browY - 16];
      strokes.push(brush(quad(p0, pc, p1), browStyle === 'bold' || ex === 'angry' ? W + 1.5 : W - 1, s + 3));
    }

    // rzęsy
    const lashes = cfg.lashes ?? 'none';
    if (lashes !== 'none' && !['happy', 'laugh', 'closed'].includes(ex)) {
      const n = lashes === 'long' || lashes === 'flutter' ? 3 : 2;
      const len = lashes === 'long' ? 13 : lashes === 'flutter' ? 15 : 9;
      for (let k = 0; k < n; k++) {
        const a = -Math.PI / 2 + mirror * (-0.9 + k * 0.32) * (i === 0 ? 1 : -1);
        const bx = cx + Math.cos(a) * RX * 0.95 * (i === 0 ? -1 : 1) * -1;
        const by = cy + Math.sin(a) * ry;
        const ang = a + (i === 0 ? -0.3 : 0.3);
        strokes.push(brush([[bx, by], [bx + Math.cos(ang) * len * 0.5, by + Math.sin(ang) * len * 0.5], [bx + Math.cos(ang) * len, by + Math.sin(ang) * len]], 4.2, s + 20 + k, 0.7));
      }
    }

    // okulary
    const gl = cfg.glasses ?? 'none';
    if (gl !== 'none') {
      if (gl === 'square') {
        const sq: P[] = [[cx - 46, cy - 30], [cx + 46, cy - 31], [cx + 47, cy + 30], [cx - 45, cy + 31], [cx - 46, cy - 30]];
        strokes.push(brush(sq, 4.5, s + 40, 0.1));
      } else {
        strokes.push(loop(cx, cy, RX + 8, ry + 9, 4.5, s + 40));
      }
      if (gl === 'sun') fills.push(blob(cx, cy, RX - 6, s + 41));
    }

    if (cfg.accessory === 'freckles') {
      for (let k = 0; k < 3; k++) fills.push(blob(cx - 14 + k * 12, cy + ry + 14 + (k % 2) * 4, 2.2, s + 60 + k));
    }
    if (cfg.accessory === 'blush') blush.push([cx + (i === 0 ? -20 : 20), cy + ry + 12]);
  }

  if (cfg.glasses && cfg.glasses !== 'none') {
    strokes.push(brush(quad([L[0] + RX + 6, L[1] - 6], [120, L[1] - 14], [Rr[0] - RX - 6, Rr[1] - 6]), 4.5, seed + 70));
  }

  if (rays || ex === 'excited' || ex === 'wide') {
    strokes.push(brush([[104, 30], [99, 19], [94, 8]], 6.5, seed + 80, 0.5));
    strokes.push(brush([[120, 26], [120, 14], [120, 2]], 6.5, seed + 81, 0.5));
    strokes.push(brush([[136, 30], [141, 19], [146, 8]], 6.5, seed + 82, 0.5));
  }
  if (ex === 'laugh') {
    strokes.push(brush([[14, 40], [6, 30]], 5, seed + 83, 0.6));
    strokes.push(brush([[226, 40], [234, 30]], 5, seed + 84, 0.6));
  }
  if (heart || ex === 'love' || cfg.accessory === 'heart') {
    accent.push(brush(heartPath(120, 18, 16), 5.5, seed + 90, 0.25));
  }
  if (cfg.accessory === 'sparkle') {
    strokes.push(brush([[222, 14], [222, 34]], 4, seed + 91, 0.6));
    strokes.push(brush([[212, 24], [232, 24]], 4, seed + 92, 0.6));
  }
  if (cfg.accessory === 'bow') {
    accent.push(brush([[100, 12], [120, 22], [100, 32], [100, 12]], 5, seed + 93, 0.2));
    accent.push(brush([[140, 12], [120, 22], [140, 32], [140, 12]], 5, seed + 94, 0.2));
  }
  return { strokes, fills, accent, blush };
}

export const Eyes = memo(EyesImpl);

// Nastrój -> wyraz oczu
export const MOOD_EYES: Record<string, { ex: Expression; rays?: boolean; heart?: boolean }> = {
  joy: { ex: 'happy', rays: true },
  inlove: { ex: 'open', heart: true },
  tired: { ex: 'sleepy' },
  sad: { ex: 'sad' },
  angry: { ex: 'angry' },
  jealous: { ex: 'side' },
  excited: { ex: 'wide', rays: true },
  longing: { ex: 'worried', heart: true },
  stressed: { ex: 'worried', rays: true },
  calm: { ex: 'open' },
  need_closeness: { ex: 'open', heart: true },
  need_space: { ex: 'side' },
  need_hug: { ex: 'worried' },
  playful: { ex: 'laugh' },
  grateful: { ex: 'happy' },
  proud: { ex: 'happy', rays: true },
  anxious: { ex: 'worried' },
  bored: { ex: 'sleepy' },
  sick: { ex: 'sad' },
  sleepy: { ex: 'sleepy' },
};
