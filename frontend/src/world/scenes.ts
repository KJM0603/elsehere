import type { Bounds } from '../game/collision';
import { CAFE_BOUNDS, CAFE_PLACEMENTS } from './cafeLayout';
import { collidersOf, type BoxCollider } from './placement';
import { STREET_BOUNDS, STREET_PLACEMENTS } from './streetLayout';

export type SceneId = 'street' | 'cafe';

export interface SceneDefinition {
  bounds: Bounds;
  colliders: readonly BoxCollider[];
}

export const SCENES: Record<SceneId, SceneDefinition> = {
  street: { bounds: STREET_BOUNDS, colliders: collidersOf(STREET_PLACEMENTS) },
  cafe: { bounds: CAFE_BOUNDS, colliders: collidersOf(CAFE_PLACEMENTS) },
};
