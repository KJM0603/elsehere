import { resolveCollisions } from '../game/collision';
import { CAFE_PLACEMENTS } from './cafeLayout';
import { MODELS } from './modelCatalog';
import { rotationOf, type Placement } from './placement';
import { SCENES, type SceneId } from './scenes';
import { STREET_PLACEMENTS } from './streetLayout';

export interface Seat {
  id: string;
  sceneId: SceneId;
  x: number;
  z: number;
  /** 앉은 사람이 바라보는 방향(라디안) */
  facing: number;
  /** 바닥 기준 앉은 자세 높이(m) */
  height: number;
  /** 일어설 때 서는 위치. 가구·벽과 겹치지 않는 곳을 미리 골라 둔다. */
  standX: number;
  standZ: number;
  label: string;
}

const SEAT_LABELS: Partial<Record<Placement['model'], string>> = {
  chair: '의자에 앉기',
  parkBench: '벤치에 앉기',
};

const PLAYER_RADIUS = 0.45;

/** 일어설 자리 후보: 뒤 → 왼쪽 → 오른쪽 → 앞(라디안 방향 보정, 거리 m) */
const STAND_CANDIDATES = [
  { turn: Math.PI, distance: 1.25 },
  { turn: Math.PI / 2, distance: 1.1 },
  { turn: -Math.PI / 2, distance: 1.1 },
  { turn: 0, distance: 1.4 },
];

function findStandingSpot(sceneId: SceneId, x: number, z: number, facing: number) {
  const scene = SCENES[sceneId];
  for (const candidate of STAND_CANDIDATES) {
    const direction = facing + candidate.turn;
    const standX = x + Math.sin(direction) * candidate.distance;
    const standZ = z + Math.cos(direction) * candidate.distance;
    const resolved = resolveCollisions(
      standX,
      standZ,
      PLAYER_RADIUS,
      scene.colliders,
      scene.bounds,
    );
    const isFree = Math.hypot(resolved.x - standX, resolved.z - standZ) < 0.001;
    if (isFree) {
      return { standX, standZ };
    }
  }
  // 모든 후보가 막혀 있으면 충돌 처리로 밀어낸 위치를 쓴다.
  const fallback = resolveCollisions(x, z, PLAYER_RADIUS, scene.colliders, scene.bounds);
  return { standX: fallback.x, standZ: fallback.z };
}

function seatsOf(sceneId: SceneId, placements: readonly Placement[]): Seat[] {
  const seats: Seat[] = [];
  placements.forEach((placement, index) => {
    const spec = MODELS[placement.model];
    if (!('seat' in spec)) {
      return;
    }
    const facing = rotationOf(placement) + spec.seat.facingOffset;
    const x = placement.x + Math.sin(facing) * spec.seat.forwardOffset;
    const z = placement.z + Math.cos(facing) * spec.seat.forwardOffset;
    seats.push({
      id: `${sceneId}-${placement.model}-${index}`,
      sceneId,
      x,
      z,
      facing,
      height: spec.seat.height,
      ...findStandingSpot(sceneId, placement.x, placement.z, facing),
      label: SEAT_LABELS[placement.model] ?? '앉기',
    });
  });
  return seats;
}

export const SEATS: readonly Seat[] = [
  ...seatsOf('street', STREET_PLACEMENTS),
  ...seatsOf('cafe', CAFE_PLACEMENTS),
];
