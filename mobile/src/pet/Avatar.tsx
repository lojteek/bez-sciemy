// Mały, żywy portret zwierzaka (Dziś, My, ogródek, podgląd widżetu): ten sam rig co w grze, z oddechem i mruganiem.
import { useEffect, useMemo } from 'react';

import type { PetGame } from './api';
import { PetBrain, usePetPose } from './brain';
import { DEFAULT_LOOK } from './looks';
import { PetRig } from './PetRig';
import type { Species } from './types';

export function PetAvatar({ pet, size, sleeping, live = true }: { pet?: Partial<PetGame> | null; size: number; sleeping?: boolean; live?: boolean }) {
  const species: Species = (pet?.species as Species) ?? 'dog';
  const brain = useMemo(() => {
    const b = new PetBrain(species, pet?.personality ?? 'cuddly', 'living');
    b.set({ reduce: !live });
    return b;
  }, [species, pet?.personality, live]);
  const asleep = !!(sleeping ?? pet?.asleep);
  const mood = pet?.mood ?? 'calm';
  const stage = pet?.stage ?? 'young';
  useEffect(() => {
    brain.setSleeping(asleep);
    brain.set({ mood, stage });
  }, [brain, asleep, mood, stage]);
  const pose = usePetPose(live ? brain : null, 20);
  return <PetRig species={species} pose={pose} look={pet?.look && Object.keys(pet.look).length ? pet.look : DEFAULT_LOOK[species]} stage={pet?.stage ?? 'young'} outfit={pet?.outfit} size={size} />;
}
