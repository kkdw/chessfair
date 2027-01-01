import type React from 'react';
import { HIGH_STRIKER_META, HighStrikerCanvas } from './high-striker';
import { HOOPS_META, HoopsCanvas } from './hoops';
import { HORSE_RACE_META, HorseRaceCanvas } from './horse-race';
import { SHOOTING_GALLERY_META, ShootingGalleryCanvas } from './shooting-gallery';
import type { MiniGameId, MiniGameMeta, MiniGameProps } from './types';

export const MINI_GAMES: MiniGameMeta[] = [
  HORSE_RACE_META,
  HOOPS_META,
  SHOOTING_GALLERY_META,
  HIGH_STRIKER_META,
];

const META_BY_ID: Record<MiniGameId, MiniGameMeta> = {
  'horse-race': HORSE_RACE_META,
  hoops: HOOPS_META,
  'shooting-gallery': SHOOTING_GALLERY_META,
  'high-striker': HIGH_STRIKER_META,
};

const COMPONENT_BY_ID: Record<MiniGameId, React.FC<MiniGameProps>> = {
  'horse-race': HorseRaceCanvas,
  hoops: HoopsCanvas,
  'shooting-gallery': ShootingGalleryCanvas,
  'high-striker': HighStrikerCanvas,
};

export function getMiniGameMeta(id: MiniGameId): MiniGameMeta {
  const meta = META_BY_ID[id];
  if (!meta) {
    throw new Error(`Unknown mini-game id: "${String(id)}"`);
  }
  return meta;
}

export function getMiniGameComponent(id: MiniGameId): React.FC<MiniGameProps> {
  const component = COMPONENT_BY_ID[id];
  if (!component) {
    throw new Error(`Unknown mini-game component id: "${String(id)}"`);
  }
  return component;
}
