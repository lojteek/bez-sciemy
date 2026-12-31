// Zwierzak w minigrze: ten sam rig co w pokojach, z gotowymi minami. Rysowany ponownie tylko przy zmianie miny
// albo fazy kroku (zaokrąglonej), więc gra może przesuwać go co klatkę samym transformem.
import { memo } from 'react';

import type { PetGame } from '../api';
import { DEFAULT_LOOK } from '../looks';
import { PetRig } from '../PetRig';
import { BASE_POSE, type Pose, type Species } from '../types';

export type Mood = 'idle' | 'happy' | 'jump' | 'sad' | 'run' | 'look' | 'eat' | 'hide';

const POSES: Record<Exclude<Mood, 'run'>, Partial<Pose>> = {
  idle: { smile: 0.5, tail: 8 },
  happy: { lidHappy: 1, smile: 1, mouth: 0.5, blush: 0.8, tail: 22, earL: -8, earR: 8 },
  jump: { posture: 'stand', mouth: 0.45, smile: 0.9, earL: -24, earR: 24, legFL: -30, legFR: 30, tail: 30, pupil: 1.2 },
  sad: { brow: -0.7, smile: -0.5, earL: 18, earR: -18, gazeY: 0.5, tail: -10 },
  look: { gazeY: -0.8, brow: 0.5, mouth: 0.25, pupil: 1.25 },
  eat: { mouth: 0.8, smile: 0.8, lidHappy: 0.6, chew: 0.5 },
  hide: { lid: 0.2, lidHappy: 1, smile: 0.9, tail: 30 },
};

function GamePetImpl({ pet, mood, size, gait = 0, facing = 1 }: { pet: PetGame; mood: Mood; size: number; gait?: number; facing?: 1 | -1 }) {
  const species = (pet.species ?? 'dog') as Species;
  const pose: Pose =
    mood === 'run' ? { ...BASE_POSE, posture: 'walk', gait, run: 1, facing, smile: 0.8, mouth: 0.4, tongue: 0.4 } : { ...BASE_POSE, ...POSES[mood], facing };
  return <PetRig species={species} pose={pose} look={pet.look && Object.keys(pet.look).length ? pet.look : DEFAULT_LOOK[species]} stage={pet.stage} outfit={pet.outfit} size={size} />;
}
export const GamePet = memo(GamePetImpl);
