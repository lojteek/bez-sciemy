// Interaktywny zwierzak w scenie: głaskanie stref (głowa, broda, grzbiet, brzuch), łaskotki (3 szybkie
// stuknięcia), stuknięcie = reakcja na imię, przytrzymanie = podniesienie i przeniesienie (spada z odbiciem).
import * as Haptics from 'expo-haptics';
import { sfx } from './sfx';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, View } from 'react-native';

import { Aura } from './Aura';
import type { PetBrain } from './brain';
import type { Interaction } from './behaviors';
import { dirtFromHygiene, headBox, zoneAt } from './geometry';
import { PetRig } from './PetRig';
import type { Look, Pose, Species, Stage } from './types';

const hap = (k: 'soft' | 'light' | 'ok') => {
  if (Platform.OS === 'web') return;
  if (k === 'ok') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else void Haptics.impactAsync(k === 'soft' ? Haptics.ImpactFeedbackStyle.Soft : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

type Props = {
  brain: PetBrain;
  pose: Pose;
  species: Species;
  look: Look;
  stage: Stage;
  outfit?: Record<string, string>;
  dirt?: number[];
  hygiene?: number; // gdy brak własnej maski brudu: brud wynika z higieny
  size: number;
  left: number;
  top: number;
  liftable?: boolean;
  onPetted?: (zone: string) => void; // raz na dłuższe głaskanie
  onTap?: () => void;
  onLiftDrop?: (dx: number, dy: number) => void;
  disabled?: boolean;
};

export function PetStage({ brain, pose, species, look, stage, outfit, dirt, hygiene, size, left, top, liftable = true, onPetted, onTap, onLiftDrop, disabled }: Props) {
  const [lift] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [burst, setBurst] = useState(0); // efekt kosmetyczny (aura) wybucha przy głaskaniu i stuknięciu
  const g = useRef({ t0: 0, x: 0, y: 0, dist: 0, lifting: false, petted: false, lastHap: 0, taps: [] as number[], timer: null as ReturnType<typeof setTimeout> | null });
  // obszar dotyku = sylwetka (głowa + tułów), żeby zwierzak nie zasłaniał przedmiotów w pokoju
  const hb = headBox(species, stage).head;
  const hit = { left: (Math.max(0, hb.x1 - 24) / 300) * size, top: (Math.max(0, hb.y1 - 14) / 300) * size, right: (Math.min(300, hb.x2 + 24) / 300) * size };
  const toRig = (x: number, y: number) => ({ x: ((x + hit.left) / size) * 300, y: ((y + hit.top) / size) * 300 });
  const setI = (i: Interaction) => brain.set({ interaction: i });
  const latest = useRef({ onPetted, onTap, onLiftDrop, liftable, pose, disabled });
  useEffect(() => {
    latest.current = { onPetted, onTap, onLiftDrop, liftable, pose, disabled };
  });
  // Handlery gestów czytają ref wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => !latest.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const s = g.current;
        Object.assign(s, { t0: Date.now(), x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, dist: 0, lifting: false, petted: false });
        if (s.timer) clearTimeout(s.timer);
        s.timer = setTimeout(() => {
          if (!latest.current.liftable || s.dist > 14) return;
          s.lifting = true;
          setI('lifted');
          hap('light');
          sfx('tap');
        }, 480);
      },
      onPanResponderMove: (e, gs) => {
        const s = g.current;
        const { locationX: x, locationY: y } = e.nativeEvent;
        s.dist += Math.hypot(x - s.x, y - s.y);
        s.x = x;
        s.y = y;
        if (s.lifting) {
          lift.setValue({ x: gs.dx, y: Math.min(0, gs.dy) });
          return;
        }
        const r = toRig(x, y);
        brain.set({ focus: { x: (r.x - 150) / 150, y: (r.y - 150) / 150 } });
        if (s.dist > 18) {
          const z = zoneAt(species, stage, latest.current.pose.posture, r.x, r.y);
          setI(z === 'head' ? 'pet_head' : z === 'chin' ? 'chin' : z === 'belly' ? 'pet_belly' : z === 'back' ? 'pet_back' : 'none');
          const now = Date.now();
          if (now - s.lastHap > 320) {
            hap('soft');
            s.lastHap = now;
          }
          if (!s.petted && now - s.t0 > 1500 && z !== 'none') {
            s.petted = true;
            latest.current.onPetted?.(z);
            setBurst((b) => b + 1);
          }
        }
      },
      onPanResponderRelease: (_, gs) => {
        const s = g.current;
        if (s.timer) clearTimeout(s.timer);
        brain.set({ focus: null });
        const now = Date.now();
        if (s.lifting) {
          s.lifting = false;
          setI('none');
          latest.current.onLiftDrop?.(gs.dx, gs.dy);
          Animated.spring(lift, { toValue: { x: 0, y: 0 }, friction: 4, tension: 90, useNativeDriver: Platform.OS !== 'web' }).start();
          brain.play('surprised');
          hap('light');
          sfx('bounce');
          return;
        }
        setI('none');
        const tap = now - s.t0 < 280 && s.dist < 12;
        if (!tap) return;
        s.taps = [...s.taps.filter((t) => now - t < 900), now];
        if (s.taps.length >= 3) {
          s.taps = [];
          brain.play('tickle');
          hap('ok');
          sfx('happy');
        } else {
          latest.current.onTap?.();
          setBurst((b) => b + 1);
        }
      },
      onPanResponderTerminate: () => {
        g.current.lifting = false;
        setI('none');
        brain.set({ focus: null });
        lift.setValue({ x: 0, y: 0 });
      },
    }),
  );

  return (
    <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left, top, width: size, height: size, transform: lift.getTranslateTransform() }}>
      <View pointerEvents="none">
        <PetRig species={species} pose={pose} look={look} stage={stage} outfit={outfit} dirt={dirt ?? dirtFromHygiene(hygiene ?? 100)} size={size} />
        <Aura id={outfit?.aura} size={size} burst={burst} />
      </View>
      <View
        {...pan.panHandlers}
        testID="pet-stage"
        accessible
        accessibilityRole="adjustable"
        style={{ position: 'absolute', left: hit.left, top: hit.top, width: hit.right - hit.left, height: size * 0.97 - hit.top }}
      />
    </Animated.View>
  );
}
