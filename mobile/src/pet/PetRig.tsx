// Wybór rigu gatunku. Kolejny gatunek: własny komponent rigu + wpis tutaj i w backend/app/petgame/catalog.py.
import { CatRig } from './CatRig';
import { DogRig } from './DogRig';
import { SideRig } from './SideRig';
import type { RigProps, Species } from './types';

export function PetRig({ species, ...p }: RigProps & { species: Species }) {
  if (p.pose.posture === 'walk') return <SideRig species={species} {...p} />; // chód i bieg z profilu
  return species === 'cat' ? <CatRig {...p} /> : <DogRig {...p} />;
}
