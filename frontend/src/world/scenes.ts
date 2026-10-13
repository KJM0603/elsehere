import type { Bounds } from '../game/collision';
import { CAFE_BOUNDS, CAFE_PLACEMENTS } from './cafeLayout';
import { collidersOf, type BoxCollider } from './placement';
import { STREET_BOUNDS, STREET_PLACEMENTS, streetGroundHeight } from './streetLayout';

export type SceneId = 'street' | 'cafe';

export interface SceneDefinition {
  bounds: Bounds;
  colliders: readonly BoxCollider[];
  /** (x, z) 위치에서 플레이어가 서는 바닥 높이(m) */
  groundHeightAt: (x: number, z: number) => number;
}

const FLAT_GROUND = () => 0;

export const SCENES: Record<SceneId, SceneDefinition> = {
  street: {
    bounds: STREET_BOUNDS,
    colliders: collidersOf(STREET_PLACEMENTS),
    groundHeightAt: streetGroundHeight,
  },
  cafe: {
    bounds: CAFE_BOUNDS,
    colliders: collidersOf(CAFE_PLACEMENTS),
    groundHeightAt: FLAT_GROUND,
  },
};
