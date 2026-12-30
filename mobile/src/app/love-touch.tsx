// Love Touch: wspólna sesja dotyku na żywo. Wymaga zgody obu osób (włączanej tutaj, wygasającej),
// przesyła wyłącznie znormalizowaną pozycję palca — bez biometrii, bez nagrań.
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { connect, send, useLive, useLiveStatus } from '@/api/live';
import { t } from '@/i18n';
import { brush, heartPath } from '@/lib/brush';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { Btn, IconBtn, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

/** „Odcisk palca” z koncentrycznych, nierównych pętli w kształcie serca. */
function PrintHeart({ size, pulse }: { size: number; pulse: Animated.Value }) {
  const rings = [];
  for (let i = 0; i < 11; i++) {
    const s = size * (0.44 - i * 0.037);
    if (s <= 6) break;
    const pts = heartPath(size / 2, size / 2 + size * 0.04, s).filter((_, k) => k % 48 !== (i * 7) % 48);
    rings.push(<Path key={i} d={brush(pts, 6, i + 3, 0.5, 0.25)} fill={C.cream} opacity={0.92 - i * 0.03} />);
  }
  const core = heartPath(size / 2, size / 2 + size * 0.04, size * 0.06);
  return (
    <Animated.View style={{ transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
      <Svg width={size} height={size}>
        {rings}
        <Path d={'M' + core.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z'} fill={C.tomatoDark} stroke={C.cream} strokeWidth={3} />
      </Svg>
    </Animated.View>
  );
}

export default function LoveTouch() {
  const ins = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const c = useCouple().data;
  const pn = partnerName(c);
  const status = useLiveStatus();
  const [on, setOn] = useState(false);
  const [both, setBoth] = useState(false);
  const [partner, setPartner] = useState<{ x: number; y: number } | null>(null);
  const [mine, setMine] = useState<{ x: number; y: number } | null>(null);
  const [match, setMatch] = useState(false);
  const [pulse] = useState(() => new Animated.Value(0));
  const [reduce, setReduce] = useState(false);
  const [area, setArea] = useState({ w: 1, h: 1 });
  const last = useRef(0);
  // przytrzymanie: po 0,6 s palca na ekranie serce bije (animacja + wibracje), a druga osoba je czuje
  const [holding, setHolding] = useState(false);
  const [partnerHold, setPartnerHold] = useState(false);
  const [hug, setHug] = useState(false);
  const [beat] = useState(() => new Animated.Value(0));
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = on && both;
  const beating = holding || partnerHold;
  useEffect(() => {
    if (!beating) return;
    const nd = Platform.OS !== 'web';
    const loop = reduce
      ? null
      : Animated.loop(
          Animated.sequence([
            Animated.timing(beat, { toValue: 1, duration: 110, useNativeDriver: nd }),
            Animated.timing(beat, { toValue: 0.35, duration: 110, useNativeDriver: nd }),
            Animated.timing(beat, { toValue: 0.8, duration: 110, useNativeDriver: nd }),
            Animated.timing(beat, { toValue: 0, duration: 520, useNativeDriver: nd }),
          ]),
        );
    loop?.start();
    const thump = () => {
      if (Platform.OS === 'web') return;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 220);
    };
    thump();
    const iv = setInterval(thump, 850);
    return () => {
      loop?.stop();
      beat.setValue(0);
      clearInterval(iv);
    };
  }, [beating, reduce, beat]);

  useEffect(() => {
    void connect();
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
  }, []);
  // zgoda wygasa po stronie serwera — odnawiamy co 60 s, wyłączamy przy wyjściu
  useEffect(() => {
    if (!on) return;
    send({ t: 'touch_consent', on: true });
    const iv = setInterval(() => send({ t: 'touch_consent', on: true }), 60000);
    return () => {
      clearInterval(iv);
      send({ t: 'touch_consent', on: false });
    };
  }, [on]);
  useLive((e) => {
    if (e.type === 'touch.state') setBoth(!!e.data.both);
    else if (e.type === 'touch') {
      setPartner({ x: Number(e.data.x), y: Number(e.data.y) });
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } else if (e.type === 'touch.near') {
      setMatch(true);
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (!reduce)
        Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }), Animated.spring(pulse, { toValue: 0, useNativeDriver: Platform.OS !== 'web' })]).start();
    } else if (e.type === 'touch.hold') {
      setPartnerHold(!!e.data.on);
      if (!e.data.on) setHug(false);
    } else if (e.type === 'touch.hug') {
      setHug(true);
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (e.type === 'presence' && !e.data.here) {
      setPartner(null);
      setBoth(false);
      setPartnerHold(false);
      setHug(false);
    }
  });

  const grant = (ev: GestureResponderEvent) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      setHolding(true);
      if (live) send({ t: 'touch_hold', on: true });
    }, 600);
    move(ev);
  };
  const move = (ev: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = ev.nativeEvent;
    const { w, h } = area;
    setMine({ x, y });
    if (!live) return; // w pojedynkę tylko lokalne bicie serca — nic nie wysyłamy
    const now = Date.now();
    if (now - last.current < 50) return; // ~20 Hz
    last.current = now;
    send({ t: 'touch', x: x / w, y: y / h, w, h }); // 0–1; serwer przelicza do wspólnego kwadratu
  };
  const end = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (holding && live) send({ t: 'touch_hold', on: false });
    setHolding(false);
    setHug(false);
    setMine(null);
    setMatch(false);
    if (live) send({ t: 'touch_end' });
  };
  const here = status === 'partner';
  const side = Math.min(area.w, area.h);
  const toPx = (q: { x: number; y: number }) => ({ left: (area.w - side) / 2 + q.x * side, top: (area.h - side) / 2 + q.y * side });
  const size = Math.min(width - S.page * 2, 360);

  return (
    <View testID="touch-screen" style={{ flex: 1, backgroundColor: C.tomato, paddingTop: ins.top, paddingBottom: ins.bottom + S.m }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.s }}>
        <IconBtn name="close" label={t('common.close')} color={C.cream} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Txt v="h3" color={C.cream} center style={{ flex: 1 }}>
          Love Touch
        </Txt>
        <View style={{ width: 48 }} />
      </View>
      <View style={{ alignItems: 'center', gap: S.s, paddingHorizontal: S.page }}>
        <Eyes expression={match ? 'excited' : 'open'} width={Math.min(240, width * 0.55)} color={C.ink} fill={C.powder} gaze={[0, 0.9]} rays={match} />
        <Txt v="h1" color={C.cream} center style={{ fontSize: 34, lineHeight: 38 }}>
          {match ? t('touch.match') : hug ? t('touch.hug') : t('touch.title')}
        </Txt>
      </View>
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={grant}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={end}
        accessible
        accessibilityLabel={t('touch.area')}
        testID="touch-area"
        accessibilityHint={live ? t('touch.area_hint') : t('touch.hold_hint')}
      >
        <Animated.View pointerEvents="none" style={{ transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, hug ? 1.22 : 1.12] }) }] }}>
          <PrintHeart size={size} pulse={pulse} />
        </Animated.View>
        {beating ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: size * 0.9,
              height: size * 0.9,
              borderRadius: size,
              borderWidth: 4,
              borderColor: C.cream,
              opacity: beat.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] }),
              transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.25] }) }],
            }}
          />
        ) : null}
        {partner ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              ...toPx(partner),
              width: 64,
              height: 64,
              marginLeft: -32,
              marginTop: -32,
              borderRadius: 32,
              backgroundColor: 'rgba(250,247,237,0.45)',
              borderWidth: 3,
              borderColor: C.cream,
            }}
          />
        ) : null}
        {mine ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: mine.x, top: mine.y, width: 56, height: 56, marginLeft: -28, marginTop: -28, borderRadius: 28, backgroundColor: 'rgba(20,20,20,0.25)' }} />
        ) : null}
      </View>
      <View style={{ paddingHorizontal: S.page, gap: S.m, alignItems: 'center' }}>
        {!on ? (
          <>
            <Txt color={C.cream} center v="small">
              {t('touch.consent', { name: pn })}
            </Txt>
            <Btn kind="ink" label={t('touch.start')} onPress={() => setOn(true)} style={{ alignSelf: 'stretch' }} testID="touch-start" />
          </>
        ) : !both ? (
          <Txt color={C.cream} center>
            {holding ? t('touch.hold_alone', { name: pn }) : t('touch.waiting', { name: pn })}
          </Txt>
        ) : (
          <Txt color={C.cream} center>
            {hug ? t('touch.hug_sub') : partnerHold && !holding ? t('touch.hold_partner', { name: pn }) : holding ? t('touch.hold_me', { name: pn }) : t('touch.hold_hint')}
          </Txt>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }} accessibilityLiveRegion="polite">
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: here ? C.online : 'rgba(250,247,237,0.5)' }} />
          <Txt v="title" color={C.cream}>
            {here ? t('touch.here', { name: pn }) : status === 'off' || status === 'connecting' ? t('touch.connecting') : t('touch.away', { name: pn })}
          </Txt>
        </View>
      </View>
    </View>
  );
}
