// Wybór rigu gatunku. Kolejny gatunek: własny komponent rigu + wpis tutaj i w backend/app/petgame/catalog.py.
import { CatRig } from './CatRig';
import { DogRig } from './DogRig';
import type { RigProps, Species } from './types';

export function PetRig({ species, ...p }: RigProps & { species: Species }) {
  return species === 'cat' ? <CatRig {...p} /> : <DogRig {...p} />;
}
