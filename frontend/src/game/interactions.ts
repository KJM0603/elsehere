import { CAFE_EXIT, CAFE_SPAWN } from '../world/cafeLayout';
import type { SceneId } from '../world/scenes';
import { CAFE_FRONT } from '../world/streetLayout';
import { useGameStore } from './gameStore';

export interface InteractionPoint {
  id: string;
  sceneId: SceneId;
  x: number;
  z: number;
  /** 이 거리(m) 안에 들어오면 안내가 뜬다. */
  radius: number;
  label: string;
  run: () => void;
}

const FACING_NORTH = Math.PI;
const FACING_SOUTH = 0;

export const INTERACTION_POINTS: InteractionPoint[] = [
  {
    id: 'enter-cafe',
    sceneId: 'street',
    x: CAFE_FRONT.x,
    z: CAFE_FRONT.z + 0.6,
    radius: 2.2,
    label: '카페 들어가기',
    run: () =>
      useGameStore
        .getState()
        .moveToScene('cafe', { x: CAFE_SPAWN.x, z: CAFE_SPAWN.z, facing: FACING_NORTH }),
  },
  {
    id: 'exit-cafe',
    sceneId: 'cafe',
    x: CAFE_EXIT.x,
    z: CAFE_EXIT.z,
    radius: 1.2,
    label: '거리로 나가기',
    run: () =>
      useGameStore
        .getState()
        .moveToScene('street', { x: CAFE_FRONT.x, z: CAFE_FRONT.z + 3.2, facing: FACING_SOUTH }),
  },
];

export function findInteraction(interactionId: string | null): InteractionPoint | undefined {
  return INTERACTION_POINTS.find((point) => point.id === interactionId);
}
