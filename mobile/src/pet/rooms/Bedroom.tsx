// Sypialnia: łóżko z poduszką i kołdrą, lampka nocna (stuknięcie włącza/wyłącza), okno z porą dnia,
// półka z pluszakami (stuknięcie kładzie pluszaka do łóżka), dywan.
// Usypianie gestami: przytrzymaj zwierzaka i przenieś do łóżka → naciągnij kołdrę palcem w górę →
// zgaś lampkę → zwierzak ziewa i zasypia (sen na serwerze: energia rośnie także przy zamkniętej aplikacji).
// Stuknięcie w śpiącego budzi go.
import { useEffect, useRef, useState, memo } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';

import { care, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { INK } from '../palette';
import { PetStage } from '../PetStage';
import { DecorLayer } from './DecorLayer';
import type { Pose } from '../types';
import { Floor, SW, Window } from './common';
import { BedVariant, Wallpaper } from './DecorArt';

const PLUSH = ['bear', 'bunny', 'star'] as const;
type Plush = (typeof PLUSH)[number];

export function Bedroom({ g, brain, pose, w, h, night, onPetted, onTapPet }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; night: boolean; onPetted: (z: string) => void; onTapPet: () => void;
}) {
  const [inBedSel, setInBed] = useState(g.asleep);
  const inBed = inBedSel || g.asleep; // śpiący zawsze leży w łóżku
  const [light, setLight] = useState(!g.asleep);
  const [cover, setCover] = useState(g.asleep ? 1 : 0);
  const [plush, setPlush] = useState<Plush | null>(null);
  const [busy, setBusy] = useState(false);
  const floorY = h * 0.6;
  const bed = { x1: w * 0.34, x2: w * 0.98, y: h * 0.66 };
  const size = Math.min(w * 0.62, h * 0.56);
  const petLeft = inBed ? (bed.x1 + bed.x2) / 2 - size / 2 + 6 : w * 0.24 - size / 2;
  const petTop = inBed ? bed.y + size * 0.1 - size * 0.95 : h * 0.95 - size * 0.95;

  useEffect(() => {
    brain.set({ bed: inBed });
  }, [brain, inBed]);

  // zasypianie: w łóżku i po zgaszeniu światła
  const st = useRef({ asked: false });
  useEffect(() => {
    if (!inBed || light || g.asleep || st.current.asked) return;
    st.current.asked = true;
    if (g.needs.energy > 85) {
      brain.play('beg_play');
      toast(t('pg.not_sleepy', { name: g.name }));
      return;
    }
    brain.play('yawn');
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        await care('sleep');
        brain.setSleeping(true);
      } catch (e) {
        toast((e as ApiError).code === 'pet_asleep' ? t('pg.asleep', { name: g.name }) : t('pg.offline'));
        st.current.asked = false;
      } finally {
        setBusy(false);
      }
    }, 1600);
    return () => clearTimeout(timer);
  }, [inBed, light, g.asleep, g.needs.energy, g.name, brain]);
  useEffect(() => {
    if (light || !inBed) st.current.asked = false;
  }, [light, inBed]);

  const onDrop = (dx: number, dy: number) => {
    const cx = petLeft + size / 2 + dx;
    const by = petTop + size * 0.95 + dy;
    if (!inBed && cx > bed.x1 && by > bed.y - size * 0.5) {
      setInBed(true);
      brain.play('lie_down');
    } else if (inBed && (cx < bed.x1 || by > h * 0.9)) {
      if (g.asleep) return;
      setInBed(false);
      setCover(0);
    }
  };

  // kołdra: ciągnięcie w górę naciąga, w dół odkrywa
  const duvet = useRef({ c0: 0 });
  const live = useRef({ cover, inBed, size, asleep: g.asleep, onTapPet });
  useEffect(() => {
    live.current = { cover, inBed, size, asleep: g.asleep, onTapPet };
  });
  // Handlery gestów czytają ref wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [duvetPan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => live.current.inBed,
      onMoveShouldSetPanResponder: () => live.current.inBed,
      onPanResponderGrant: () => {
        duvet.current.c0 = live.current.cover;
      },
      onPanResponderMove: (_, gs) => setCover(Math.max(0, Math.min(1, duvet.current.c0 - gs.dy / (live.current.size * 0.35)))),
      onPanResponderRelease: (_, gs) => {
        // stuknięcie w kołdrę śpiącego zwierzaka budzi go
        if (Math.abs(gs.dx) < 6 && Math.abs(gs.dy) < 6 && live.current.asleep) {
          setCover(duvet.current.c0);
          live.current.onTapPet();
          return;
        }
        setCover((c) => (c > 0.5 ? 1 : 0));
      },
    }),
  );
  const duvetTop = bed.y + 30 - cover * size * 0.34;

  return (
    <View style={{ width: w, height: h }}>
      <BedroomArt w={w} h={h} floorY={floorY} bed={bed} night={night} light={light} wall={g.decor?.bedroom?.wall} floor={g.decor?.bedroom?.floor} bedId={g.decor?.bedroom?.bed} />
      {/* pluszaki na półce */}
      {PLUSH.map((p, i) => (
        <Pressable key={p} onPress={() => {
            if (plush !== p) brain.play('hug');
            setPlush(plush === p ? null : p);
          }} testID={`plush-${p}`} accessibilityRole="button" accessibilityLabel={t(`pg.plush.${p}` as Key)}
          style={{ position: 'absolute', left: w * 0.06 + i * 42, top: h * 0.27 - 40, width: 40, height: 42, opacity: plush === p ? 0.25 : 1 }}>
          <PlushArt id={p} size={40} />
        </Pressable>
      ))}
      <DecorLayer items={g.decor?.bedroom?.items} w={w} h={h} />
      <PetStage brain={brain} pose={pose} species={g.species!} look={g.look} stage={g.stage} outfit={g.outfit} hygiene={g.needs.hygiene} size={size} left={petLeft} top={petTop} liftable={!g.asleep} onPetted={onPetted} onTap={onTapPet} onLiftDrop={onDrop} disabled={busy} />
      {/* pluszak w łóżku */}
      {inBed && plush ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: petLeft + size * 0.68, top: bed.y - 34 }}>
          <PlushArt id={plush} size={46} />
        </View>
      ) : null}
      {/* kołdra */}
      <View {...duvetPan.panHandlers} testID="duvet" accessibilityLabel={t('pg.duvet')} style={{ position: 'absolute', left: bed.x1, top: duvetTop, width: bed.x2 - bed.x1, height: bed.y + 64 - duvetTop }}>
        <Svg width={bed.x2 - bed.x1} height={bed.y + 64 - duvetTop}>
          <Path d={`M 6 ${cover > 0.05 ? 16 : 8} Q ${(bed.x2 - bed.x1) / 2} ${cover > 0.05 ? -2 : 4} ${bed.x2 - bed.x1 - 6} 10 L ${bed.x2 - bed.x1 - 2} ${bed.y + 60 - duvetTop} L 2 ${bed.y + 60 - duvetTop} Z`} fill="#DCCDF2" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d={`M 10 22 H ${bed.x2 - bed.x1 - 10}`} stroke="#FFFFFF" strokeWidth={6} strokeLinecap="round" opacity={0.8} />
          {Array.from({ length: 8 }, (_, i) => (
            <Circle key={i} cx={22 + ((i * 47) % (bed.x2 - bed.x1 - 40))} cy={38 + ((i * 29) % Math.max(10, bed.y + 30 - duvetTop))} r={4} fill="#FFFFFF" opacity={0.7} />
          ))}
        </Svg>
      </View>
      {/* noc: przyciemnienie przy zgaszonej lampce */}
      {!light ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, backgroundColor: '#141B3A', opacity: 0.5 }} testID="bedroom-dark" /> : null}
      {/* lampka */}
      <Pressable onPress={() => setLight((l) => !l)} testID="lamp" accessibilityRole="switch" accessibilityState={{ checked: light }} accessibilityLabel={t('pg.lamp')}
        style={{ position: 'absolute', left: w * 0.04, top: floorY - 96, width: 80, height: 104 }}>
        <Svg width={80} height={104}>
          {light ? <Path d="M 8 52 L 40 18 L 72 52 Z" fill="#FCE699" opacity={0.45} /> : null}
          <Path d="M 20 40 L 30 12 L 50 12 L 60 40 Z" fill={light ? '#FCE699' : '#C9B97A'} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Rect x={37} y={40} width={6} height={30} fill="#A66F37" stroke={INK} strokeWidth={2.4} />
          <Rect x={8} y={70} width={64} height={30} rx={6} fill="#C98A4B" stroke={INK} strokeWidth={SW} />
          <Rect x={34} y={80} width={12} height={4} rx={2} fill={INK} />
        </Svg>
      </Pressable>
      {/* podpowiedź kolejnego kroku */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 12, right: 12, top: 10, alignItems: 'center' }}>
        <View style={{ backgroundColor: '#FFFFFFE6', borderRadius: 999, borderWidth: 2.6, borderColor: INK, paddingHorizontal: 12, paddingVertical: 6 }} testID="bed-hint">
          <Txt v="small">{t(g.asleep ? 'pg.bed.asleep' : !inBed ? 'pg.bed.carry' : cover < 1 ? 'pg.bed.cover' : light ? 'pg.bed.lamp' : 'pg.bed.falling', { name: g.name })}</Txt>
        </View>
      </View>
    </View>
  );
}

function BedroomArt({ w, h, floorY, bed, night, light, wall, floor, bedId }: { w: number; h: number; floorY: number; bed: { x1: number; x2: number; y: number }; night: boolean; light: boolean; wall?: string; floor?: string; bedId?: string }) {
  const bw = bed.x2 - bed.x1;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={floorY} fill={night ? '#D8CFEA' : '#EFE7F7'} />
      {Array.from({ length: Math.ceil(w / 40) + 1 }, (_, i) =>
        Array.from({ length: Math.ceil(floorY / 40) }, (_, j) => <Circle key={`${i}-${j}`} cx={i * 40 + (j % 2) * 20} cy={j * 40 + 20} r={2.4} fill="#C9B9E3" />),
      )}
      {wall ? <Wallpaper id={wall} w={w} h={floorY} night={night} /> : null}
      <Window x={w * 0.42} y={h * 0.07} w={w * 0.26} h={h * 0.2} night={night || !light} />
      {/* zasłonki */}
      <Path d={`M ${w * 0.39} ${h * 0.05} q ${w * 0.04} ${h * 0.12} 0 ${h * 0.25} h ${w * 0.05} q ${-w * 0.03} ${-h * 0.12} 0 ${-h * 0.25} Z`} fill="#FFB3C1" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
      <Path d={`M ${w * 0.71} ${h * 0.05} q ${-w * 0.04} ${h * 0.12} 0 ${h * 0.25} h ${-w * 0.05} q ${w * 0.03} ${-h * 0.12} 0 ${-h * 0.25} Z`} fill="#FFB3C1" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
      <Rect x={w * 0.37} y={h * 0.04} width={w * 0.36} height={6} rx={3} fill="#A66F37" stroke={INK} strokeWidth={2} />
      {/* półka z pluszakami */}
      <Rect x={w * 0.04} y={h * 0.27} width={w * 0.34} height={8} rx={3} fill="#C98A4B" stroke={INK} strokeWidth={SW - 0.8} />
      {/* obrazek */}
      <Rect x={w * 0.78} y={h * 0.1} width={w * 0.16} height={h * 0.13} rx={6} fill="#FFFFFF" stroke={INK} strokeWidth={SW - 0.6} />
      <Path d={`M ${w * 0.8} ${h * 0.21} l ${w * 0.04} ${-h * 0.05} l ${w * 0.03} ${h * 0.03} l ${w * 0.03} ${-h * 0.04} l ${w * 0.02} ${h * 0.06} Z`} fill="#9ED38A" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
      <Floor w={w} y={floorY} h={h - floorY} color="#D9B98C" line="#C4A06E" skin={floor} />
      <Ellipse cx={w * 0.25} cy={h * 0.93} rx={w * 0.2} ry={h * 0.04} fill="#FFD3D1" stroke={INK} strokeWidth={SW - 0.8} />
      {bedId && bedId !== 'bed_basic' ? <BedVariant id={bedId} x1={bed.x1} x2={bed.x2} y={bed.y} h={h} /> : (
        <G>
          {/* łóżko: zagłówek, materac, poduszka, nóżki */}
      <Path d={`M ${bed.x1 + 6} ${bed.y} V ${bed.y - h * 0.2} Q ${bed.x1 + 6} ${bed.y - h * 0.26} ${bed.x1 + 40} ${bed.y - h * 0.26} H ${bed.x2 - 40} Q ${bed.x2 - 6} ${bed.y - h * 0.26} ${bed.x2 - 6} ${bed.y - h * 0.2} V ${bed.y} Z`} fill="#C98A4B" stroke={INK} strokeWidth={SW} />
      <Rect x={bed.x1} y={bed.y} width={bw} height={50} rx={12} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
      <Rect x={bed.x1 + bw * 0.1} y={bed.y - 34} width={bw * 0.42} height={40} rx={16} fill="#FFF7E8" stroke={INK} strokeWidth={SW} />
      <Rect x={bed.x1 + 8} y={bed.y + 50} width={14} height={22} fill="#A66F37" stroke={INK} strokeWidth={2.4} />
      <Rect x={bed.x2 - 22} y={bed.y + 50} width={14} height={22} fill="#A66F37" stroke={INK} strokeWidth={2.4} />
        </G>
      )}
    </Svg>
  );
}

function PlushArtDraw({ id, size = 40 }: { id: Plush; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {id === 'bear' ? (
        <G>
          <Circle cx={12} cy={12} r={6} fill="#C98A4B" stroke={INK} strokeWidth={2.4} />
          <Circle cx={36} cy={12} r={6} fill="#C98A4B" stroke={INK} strokeWidth={2.4} />
          <Circle cx={24} cy={24} r={15} fill="#C98A4B" stroke={INK} strokeWidth={2.4} />
          <Ellipse cx={24} cy={30} rx={7} ry={5} fill="#F3D9B5" stroke={INK} strokeWidth={2} />
          <Circle cx={18} cy={21} r={2} fill={INK} />
          <Circle cx={30} cy={21} r={2} fill={INK} />
          <Circle cx={24} cy={28} r={1.8} fill={INK} />
        </G>
      ) : id === 'bunny' ? (
        <G>
          <Ellipse cx={17} cy={11} rx={4.5} ry={10} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} />
          <Ellipse cx={31} cy={11} rx={4.5} ry={10} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} />
          <Circle cx={24} cy={29} r={14} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} />
          <Circle cx={19} cy={27} r={2} fill={INK} />
          <Circle cx={29} cy={27} r={2} fill={INK} />
          <Path d="M 22 32 q 2 2 4 0" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
          <Circle cx={15} cy={32} r={2.4} fill="#FFD3D1" />
          <Circle cx={33} cy={32} r={2.4} fill="#FFD3D1" />
        </G>
      ) : (
        <G>
          <Path d="M 24 4 L 30 18 L 45 19 L 33 29 L 37 44 L 24 36 L 11 44 L 15 29 L 3 19 L 18 18 Z" fill="#FCE699" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
          <Circle cx={19} cy={24} r={1.8} fill={INK} />
          <Circle cx={29} cy={24} r={1.8} fill={INK} />
          <Path d="M 21 29 q 3 3 6 0" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
        </G>
      )}
    </Svg>
  );
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
export const PlushArt = memo(PlushArtDraw);
