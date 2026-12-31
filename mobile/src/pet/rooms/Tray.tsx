// Tacka przedmiotów u dołu pokoju (jedzenie, przybory do kąpieli, zabawki). Przedmiot bierze się ruchem
// w górę (poziomy ruch przewija tackę); dalej prowadzi go palec, a puszczenie podaje prędkość (rzut).
import { useEffect, useRef, useState } from 'react';
import { PanResponder, ScrollView, View, type PanResponderGestureState } from 'react-native';

import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import { INK } from '../palette';
import { petLive } from '../together';

export const TRAY_H = 96;
export type DragCb = {
  onStart: (id: string, pageX: number, pageY: number) => void;
  onMove: (pageX: number, pageY: number, gs: PanResponderGestureState) => void;
  onEnd: (pageX: number, pageY: number, gs: PanResponderGestureState) => void;
};

/** scroll: tacka przewijana (stałe dla danego pokoju — zmiana w trakcie gestu przerywałaby go);
 *  locked: przewijanie wstrzymane na czas przeciągania przedmiotu. */
export function Tray({ children, scroll = true, locked = false, color = '#C98A4B' }: { children: React.ReactNode; scroll?: boolean; locked?: boolean; color?: string }) {
  const row = { paddingHorizontal: 10, alignItems: 'center' as const, gap: 6, flexGrow: 1, flexDirection: 'row' as const };
  return (
    <View style={{ height: TRAY_H, backgroundColor: color, borderTopWidth: 3.4, borderColor: INK }}>
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={row} scrollEnabled={!locked}>
          {children}
        </ScrollView>
      ) : (
        <View style={[row, { justifyContent: 'center' }]}>{children}</View>
      )}
    </View>
  );
}

export function TraySlot({ id, testID, label, dim, badge, selected, children, ...cbs }: DragCb & { id: string; testID: string; label: string; dim?: boolean; badge?: number | null; selected?: boolean; children: React.ReactNode }) {
  const cb = useRef(cbs);
  useEffect(() => {
    cb.current = cbs;
  });
  // Handlery gestów czytają ref wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) => gs.dy < -6 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        petLive.setHold(id); // druga osoba widzi, co niosę
        cb.current.onStart(id, e.nativeEvent.pageX, e.nativeEvent.pageY);
      },
      onPanResponderMove: (e, gs) => cb.current.onMove(e.nativeEvent.pageX, e.nativeEvent.pageY, gs),
      onPanResponderRelease: (e, gs) => {
        petLive.setHold(null);
        cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY, gs);
      },
      onPanResponderTerminate: (e, gs) => {
        petLive.setHold(null);
        cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY, gs);
      },
    }),
  );
  return (
    <View
      {...pan.panHandlers}
      testID={testID}
      accessibilityLabel={label}
      accessibilityHint={label}
      style={{ width: 70, height: 74, borderRadius: 16, backgroundColor: selected ? C.butter : '#FFF7E8', borderWidth: 3, borderColor: INK, alignItems: 'center', justifyContent: 'center', opacity: dim ? 0.35 : 1 }}
    >
      {children}
      {badge != null ? (
        <View style={{ position: 'absolute', right: -4, top: -6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.tomato, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Txt v="small" color={C.white} style={{ fontWeight: '700' }}>{badge}</Txt>
        </View>
      ) : null}
    </View>
  );
}
