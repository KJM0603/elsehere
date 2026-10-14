import type { Bounds } from '../game/collision';
import { taxiCollider } from '../vehicles/taxiRide';
import { trafficCarColliders } from '../vehicles/trafficCars';
import { CAFE_BOUNDS, CAFE_PLACEMENTS } from './cafeLayout';
import { collidersOf, type BoxCollider } from './placement';
import {
  STREET_BLOCKERS,
  STREET_BOUNDS,
  STREET_PLACEMENTS,
  streetGroundHeight,
} from './streetLayout';

export type SceneId = 'street' | 'cafe';

export interface SceneDefinition {
  bounds: Bounds;
  colliders: readonly BoxCollider[];
  /** (x, z) 위치에서 플레이어가 서는 바닥 높이(m) */
  groundHeightAt: (x: number, z: number) => number;
  /** 달리는 차처럼 매 프레임 위치가 바뀌는 장애물 */
  movingColliders: () => BoxCollider[];
}

const FLAT_GROUND = () => 0;
const NO_MOVING_COLLIDERS = () => [];
const STREET_MOVING_COLLIDERS = () => [...trafficCarColliders(), taxiCollider()];

export const SCENES: Record<SceneId, SceneDefinition> = {
  street: {
    bounds: STREET_BOUNDS,
    colliders: [...collidersOf(STREET_PLACEMENTS), ...STREET_BLOCKERS],
    groundHeightAt: streetGroundHeight,
    movingColliders: STREET_MOVING_COLLIDERS,
  },
  cafe: {
    bounds: CAFE_BOUNDS,
    colliders: collidersOf(CAFE_PLACEMENTS),
    groundHeightAt: FLAT_GROUND,
    movingColliders: NO_MOVING_COLLIDERS,
  },
};
