// Zwierzak w widżecie: ten sam rig co w grze, w pozie wynikającej z prawdziwego stanu (śpi, jest zmęczony,
// szczęśliwy…), na tle wybranej sceny. Tego samego rysunku używa podgląd w aplikacji i obraz zapisywany
// dla widżetów natywnych (WidgetImages), więc widżet na ekranie wygląda jak podgląd.
import { memo, useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { PlantArt } from '@/ui/garden/art';

import type { PetGame } from './api';
import { PetBrain } from './brain';
import { DEFAULT_LOOK } from './looks';
import { INK } from './palette';
import { PetRig } from './PetRig';
import { Wallpaper } from './rooms/DecorArt';
import type { Pose, Species, Stage } from './types';

export type WScene = 'plain' | 'room' | 'garden';
export type WPet = Pick<PetGame, 'species' | 'personality' | 'look' | 'outfit' | 'stage' | 'mood' | 'asleep' | 'decor'>;

/** Nieruchoma poza ze stanu: śpiący śpi, zmęczony ma ciężkie powieki, szczęśliwy się uśmiecha. */
export function stillPose(species: Species, personality: string, stage: Stage, mood: string, asleep: boolean): Pose {
  const b = new PetBrain(species, personality, 'living', 7, stage);
  b.set({ mood: asleep ? 'calm' : mood, stage, reduce: true });
  b.setSleeping(asleep);
  const p = b.tick(0.6);
  return { ...p, lid: asleep ? 1 : p.lid };
}

function Backdrop({ scene, w, h, night, wall, plants }: { scene: WScene; w: number; h: number; night: boolean; wall?: string; plants: string[] }) {
  if (scene === 'plain') return null;
  const floorY = h * 0.72;
  if (scene === 'room') {
    return (
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Rect x={0} y={0} width={w} height={floorY} fill={night ? '#4A4F78' : '#F6E3C9'} />
        {wall ? <Wallpaper id={wall} w={w} h={floorY} night={night} /> : null}
        <Rect x={w * 0.62} y={h * 0.12} width={w * 0.26} height={h * 0.34} rx={8} fill={night ? '#2B3566' : '#BFE3F7'} stroke={INK} strokeWidth={2.4} />
        {night ? <Circle cx={w * 0.8} cy={h * 0.22} r={h * 0.05} fill="#FCE699" stroke={INK} strokeWidth={1.8} /> : <Circle cx={w * 0.8} cy={h * 0.22} r={h * 0.05} fill="#FCE699" stroke={INK} strokeWidth={1.8} />}
        <Path d={`M ${w * 0.75} ${h * 0.12} V ${h * 0.46} M ${w * 0.62} ${h * 0.29} H ${w * 0.88}`} stroke={INK} strokeWidth={2.4} />
        <Rect x={0} y={floorY} width={w} height={h - floorY} fill={night ? '#7D6247' : '#D9A86C'} />
        <Rect x={0} y={floorY - 4} width={w} height={7} fill="#FFFFFF" stroke={INK} strokeWidth={2.2} />
      </Svg>
    );
  }
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={h} fill={night ? '#2B3566' : '#CDEBF8'} />
      {night ? (
        <G>
          <Circle cx={w * 0.84} cy={h * 0.18} r={h * 0.06} fill="#FCE699" stroke={INK} strokeWidth={1.8} />
          {[[0.2, 0.14], [0.45, 0.24], [0.66, 0.1]].map(([a, b], i) => <Circle key={i} cx={w * a} cy={h * b} r={1.8} fill="#FFFFFF" />)}
        </G>
      ) : (
        <Circle cx={w * 0.84} cy={h * 0.18} r={h * 0.07} fill="#FCE699" stroke={INK} strokeWidth={1.8} />
      )}
      <Path d={`M 0 ${floorY - h * 0.1} Q ${w * 0.3} ${floorY - h * 0.22} ${w * 0.6} ${floorY - h * 0.1} T ${w} ${floorY - h * 0.12} V ${h} H 0 Z`} fill={night ? '#3F6B48' : '#A8D88B'} stroke={INK} strokeWidth={2.2} />
      <Rect x={0} y={floorY} width={w} height={h - floorY} fill={night ? '#4C7D52' : '#9BD07D'} />
      {plants.slice(0, 3).map((sp, i) => (
        <PlantArt key={i} species={sp} stage={4} cx={w * (0.1 + i * 0.12)} by={floorY + h * 0.06} s={h * 0.36} />
      ))}
    </Svg>
  );
}

/** w × h: wymiary widżetu; zwierzak zajmuje dolną część sceny. */
export const PetWidgetArt = memo(function PetWidgetArt({ pet, scene, w, h, night, plants = [] }: { pet: WPet; scene: WScene; w: number; h: number; night: boolean; plants?: string[] }) {
  const species = (pet.species ?? 'dog') as Species;
  const stage = pet.stage ?? 'young';
  const pose = useMemo(() => stillPose(species, pet.personality ?? 'cuddly', stage, night && !pet.asleep ? 'tired' : pet.mood ?? 'calm', !!pet.asleep), [species, pet.personality, stage, pet.mood, pet.asleep, night]);
  const look = pet.look && Object.keys(pet.look).length ? pet.look : DEFAULT_LOOK[species];
  // rig ma zapas wokół sylwetki: w samym zwierzaku przycinamy go mocniej, żeby wypełnił widżet
  const size = scene === 'plain' ? Math.min(h, w) * 1.32 : Math.min(h * 0.92, w * 0.9);
  const wall = pet.decor?.living?.wall;
  return (
    <View style={{ width: w, height: h, overflow: 'hidden' }} collapsable={false}>
      <Backdrop scene={scene} w={w} h={h} night={night} wall={wall} plants={plants} />
      <View style={{ position: 'absolute', left: scene === 'plain' ? (w - size) / 2 : w * 0.5 - size / 2 + (scene === 'garden' ? w * 0.12 : -w * 0.08), top: h - size * 0.98 }}>
        <PetRig species={species} pose={pose} look={look} stage={stage} outfit={pet.outfit} size={size} />
      </View>
    </View>
  );
});
