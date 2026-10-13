import type { VocabularyId } from '../learning/vocabulary';
import { MODELS, type ModelName } from './modelCatalog';

/** 90도 단위 회전 횟수. 충돌 영역을 축 정렬 사각형으로 유지하기 위해 회전을 제한한다. */
export type QuarterTurns = 0 | 1 | 2 | 3;

export interface Placement {
  model: ModelName;
  x: number;
  z: number;
  /** 바닥이 아닌 곳(카운터 위 등)에 올려둘 때의 높이 */
  y?: number;
  turns?: QuarterTurns;
  /** 호버 학습 대상이면 연결된 어휘(REQ-06) */
  vocabularyId?: VocabularyId;
}

/** 바닥(xz 평면)에 놓인 축 정렬 충돌 사각형 */
export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function rotationOf(placement: Placement): number {
  return ((placement.turns ?? 0) * Math.PI) / 2;
}

export function colliderOf(placement: Placement): BoxCollider | null {
  const spec = MODELS[placement.model];
  if (!('footprint' in spec)) {
    return null;
  }
  const isSideways = (placement.turns ?? 0) % 2 === 1;
  const [width, depth] = isSideways ? [spec.footprint[1], spec.footprint[0]] : spec.footprint;
  return {
    minX: placement.x - width / 2,
    maxX: placement.x + width / 2,
    minZ: placement.z - depth / 2,
    maxZ: placement.z + depth / 2,
  };
}

export function collidersOf(placements: readonly Placement[]): BoxCollider[] {
  const colliders: BoxCollider[] = [];
  for (const placement of placements) {
    const collider = colliderOf(placement);
    if (collider) {
      colliders.push(collider);
    }
  }
  return colliders;
}
