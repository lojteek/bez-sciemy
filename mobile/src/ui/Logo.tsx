// Znak „brew i oko” (źródło i zasady: docs/brand/logo.html).
// Kreska nad Ś to uniesiona brew, kropka nad i to oko patrzące z ukosa. W innych językach ta sama mina
// siedzi na literze „i”. Geometria i odstępy (w em) są takie same jak w arkuszu marki.
import { useEffect, useId, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Text, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';

import { useLang, type Lang } from '@/i18n';
import { C, F } from './theme';

const EYE = 'M6 33 C 20 6, 80 4, 94 31 C 80 58, 22 60, 6 33 Z';
const LID = 'M4 25.6 C 30 16.3, 70 16.3, 96 25';
const BROW = 'M8 34 C 30 10, 66 6, 94 18';

// „ı” (i bez kropki) dostaje oko; „ś” rysujemy jako „s” z brwią.
export const WORDMARK: Record<Lang, string> = {
  pl: 'bez ścıemy',
  en: 'no kıddıng',
  de: 'ohne wıtz',
  es: 'sın cuentos',
  pt: 'sem mentıra',
  fr: 'sans mentır',
};
const LABEL: Record<Lang, string> = { pl: 'Bez ściemy', en: 'No kidding', de: 'Ohne Witz', es: 'Sin cuentos', pt: 'Sem mentira', fr: 'Sans mentir' };

export function Eye({ width, color = C.ink, fill = '#FFFFFF', stroke = 9 }: { width: number; color?: string; fill?: string; stroke?: number }) {
  const id = 'e' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={width} height={width * 0.62} viewBox="0 0 100 62" style={{ overflow: 'visible' }}>
      <Defs>
        <ClipPath id={id}>
          <Path d={EYE} />
        </ClipPath>
      </Defs>
      <Path d={EYE} fill={fill} />
      <Circle cx={67} cy={37} r={13.5} fill={color} clipPath={`url(#${id})`} />
      <Path d={EYE} fill="none" stroke={color} strokeWidth={stroke} strokeLinejoin="round" />
      <Path d={LID} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
    </Svg>
  );
}

export function Brow({ width, color = C.ink, tilt = -6, stroke = 12 }: { width: number; color?: string; tilt?: number; stroke?: number }) {
  return (
    <Svg width={width} height={width * 0.5} viewBox="0 0 100 50" style={{ overflow: 'visible' }}>
      <G transform={`rotate(${tilt} 50 25)`}>
        <Path d={BROW} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
      </G>
    </Svg>
  );
}

/** Mrugnięcie co kilka sekund; `intro` — pierwsze mrugnięcie zaraz po pokazaniu (wyłączone przy ograniczeniu ruchu). */
function useBlink(on: boolean, intro = false) {
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let first = intro;
    const loop = () => {
      const wait = first ? 450 : 2800 + Math.random() * 3500;
      first = false;
      timer = setTimeout(() => {
        void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
          if (!alive) return;
          if (reduce) return loop();
          Animated.sequence([
            Animated.timing(v, { toValue: 0.12, duration: 70, useNativeDriver: Platform.OS !== 'web' }),
            Animated.timing(v, { toValue: 1, duration: 110, useNativeDriver: Platform.OS !== 'web' }),
          ]).start(() => alive && loop());
        });
      }, wait);
    };
    loop();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [on, intro, v]);
  return v;
}

type Props = {
  size?: number;
  color?: string;
  /** wnętrze oka — na ciemnym tle podaj kolor tła */
  fill?: string;
  dot?: string;
  lang?: Lang;
  /** true: mruga co kilka sekund; 'intro': mrugnięcie od razu po pokazaniu, potem co kilka sekund */
  blink?: boolean | 'intro';
};

export function Logo({ size = 32, color = C.ink, fill = '#FFFFFF', dot = C.tomato, lang, blink = false }: Props) {
  const current = useLang();
  const l = lang ?? current;
  const word = WORDMARK[l];
  const hasS = word.includes('ś');
  const scaleY = useBlink(blink !== false, blink === 'intro');
  const em = size;
  const text = { fontFamily: F.display, fontSize: size, lineHeight: size, letterSpacing: -0.035 * size, color, includeFontPadding: false } as const;

  const parts: React.ReactNode[] = [];
  let run = '';
  let eyes = 0;
  const flush = () => {
    if (run) parts.push(<Text key={parts.length} style={text} allowFontScaling={false}>{run}</Text>);
    run = '';
  };
  for (const ch of word) {
    if (ch === 'ś') {
      flush();
      parts.push(
        <View key={parts.length}>
          <Text style={text} allowFontScaling={false}>s</Text>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0.02 * em, top: -0.2 * em }}>
            <Brow width={em * 0.92} color={color} />
          </View>
        </View>,
      );
    } else if (ch === 'ı') {
      flush();
      const first = eyes++ === 0;
      const ew = hasS ? 0.52 : 0.44;
      parts.push(
        <View key={parts.length}>
          <Text style={text} allowFontScaling={false}>ı</Text>
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: ((0.155 - ew) / 2) * em, top: ((hasS ? 0.26 : 0.22) - ew * 0.62) * em, transform: [{ scaleY }] }}>
            <Eye width={em * ew} color={color} fill={fill} />
          </Animated.View>
          {!hasS && first ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: -0.17 * em, top: -0.31 * em }}>
              <Brow width={em * 0.46} color={color} tilt={-10} stroke={13} />
            </View>
          ) : null}
        </View>,
      );
    } else run += ch;
  }
  flush();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={LABEL[l]}
      style={{ flexDirection: 'row', alignItems: 'flex-end', paddingTop: 0.32 * em, overflow: 'visible' }}
    >
      {parts}
      <Text style={[text, { color: dot }]} allowFontScaling={false}>.</Text>
    </View>
  );
}

/** Sam znak (brew + oko) — np. na splash, w pustych stanach. */
export function LogoMark({ size = 64, color = C.ink, fill = '#FFFFFF' }: { size?: number; color?: string; fill?: string }) {
  return (
    <View accessible accessibilityLabel="Bez ściemy" style={{ width: size * 0.62, height: size * 0.6 }}>
      <View style={{ position: 'absolute', left: size * 0.06, top: -size * 0.02 }}>
        <Brow width={size * 0.5} color={color} tilt={-8} stroke={13} />
      </View>
      <View style={{ position: 'absolute', left: 0, top: size * 0.22 }}>
        <Eye width={size * 0.62} color={color} fill={fill} stroke={8.5} />
      </View>
    </View>
  );
}
