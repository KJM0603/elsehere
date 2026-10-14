import { resolveCollisions, type Bounds } from '../game/collision';
import type { BoxCollider } from '../world/placement';
import type { NpcPose } from './npcPoses';
import type { NpcId } from './npcProfiles';
import { advancePatrol, type PatrolRoute } from './patrol';

/*
 * 거리를 걷는 행인의 이동 규칙(REQ-05 행인 선제 말걸기). 평소에는 인도를 따라 오가다가
 * 플레이어를 알아보면 다가가 말을 걸 거리에서 멈추고, 말을 건 뒤나 포기하면 인도로 돌아간다.
 * 건물·가구는 플레이어와 같은 충돌 판정으로 피한다. 거리 단위는 m, 시간은 초다.
 */

export type PedestrianMode = 'PATROL' | 'APPROACH' | 'RETURN';

export interface PedestrianState {
  mode: PedestrianMode;
  /** 지금 모드로 걸은 시간. 다가가기·돌아가기가 막혀 끝나지 않는 것을 막는다. */
  elapsed: number;
}

export interface WalkableSpace {
  colliders: readonly BoxCollider[];
  bounds: Bounds;
}

/** 플레이어가 이 거리 안에 들어오면 알아보고 다가간다. 길 건너편 인도(약 15m)까지 닿는다. */
export const NOTICE_RADIUS = 16;
/** 다가가서 멈추는 거리. 말풍선과 대답하기 안내가 뜨는 거리보다 가깝다. */
export const STOP_DISTANCE = 1.8;
/** 플레이어가 이만큼 멀어지면 다가가기를 포기한다. */
export const GIVE_UP_RADIUS = 22;
/** 이 시간 안에 닿지 못하면(장애물에 막히는 등) 포기한다. */
export const APPROACH_TIMEOUT = 15;
/** 돌아가는 길이 막혀도 이 시간이 지나면 인도로 옮겨 순찰을 이어간다. */
export const RETURN_TIMEOUT = 20;

const APPROACH_SPEED = 1.9;
const RETURN_SPEED = 1.4;
const BODY_RADIUS = 0.4;
const ARRIVAL_TOLERANCE = 0.15;

export function createPedestrianState(): PedestrianState {
  return { mode: 'PATROL', elapsed: 0 };
}

/** 매 프레임 바뀌는 행인 상태. 플레이어 위치와 같은 이유로 렌더링 상태 밖에 둔다. */
export const pedestrianStates: Partial<Record<NpcId, PedestrianState>> = {
  alex: createPedestrianState(),
};

export function setPedestrianMode(state: PedestrianState, mode: PedestrianMode) {
  if (state.mode !== mode) {
    state.mode = mode;
    state.elapsed = 0;
  }
}

function faceToward(pose: NpcPose, target: { x: number; z: number }) {
  pose.facing = Math.atan2(target.x - pose.x, target.z - pose.z);
}

/** 목표에서 stopAt만큼 떨어진 곳까지 한 걸음 옮기고, 장애물과 겹치면 바깥으로 밀어낸다. */
function walkToward(
  pose: NpcPose,
  target: { x: number; z: number },
  speed: number,
  delta: number,
  space: WalkableSpace,
  stopAt = 0,
) {
  const distance = Math.hypot(target.x - pose.x, target.z - pose.z);
  if (distance <= stopAt || distance < 1e-6) {
    return;
  }
  // 프레임 간격이 길어도 멈출 거리를 넘어 플레이어와 겹치지 않게 한다.
  const step = Math.min(distance - stopAt, speed * delta);
  faceToward(pose, target);
  const resolved = resolveCollisions(
    pose.x + ((target.x - pose.x) / distance) * step,
    pose.z + ((target.z - pose.z) / distance) * step,
    BODY_RADIUS,
    space.colliders,
    space.bounds,
  );
  pose.x = resolved.x;
  pose.z = resolved.z;
}

/** 인도 순찰 구간에서 지금 위치와 가장 가까운 지점 */
export function nearestRoutePoint(pose: NpcPose, route: PatrolRoute) {
  return { x: Math.min(Math.max(pose.x, route.fromX), route.toX), z: route.z };
}

/**
 * 한 프레임만큼 행인을 움직인다. isWalking은 걷는 동작을 보일지, gaveUp은 다가가기를 포기해
 * 같은 행인이 바로 다시 다가오지 않도록 쉬게 해야 하는지 알려 준다.
 */
export function stepPedestrian(
  state: PedestrianState,
  pose: NpcPose,
  route: PatrolRoute,
  player: { x: number; z: number },
  space: WalkableSpace,
  delta: number,
): { isWalking: boolean; gaveUp: boolean } {
  state.elapsed += delta;

  if (state.mode === 'APPROACH') {
    const distance = Math.hypot(player.x - pose.x, player.z - pose.z);
    if (distance > GIVE_UP_RADIUS || state.elapsed > APPROACH_TIMEOUT) {
      setPedestrianMode(state, 'RETURN');
      return { isWalking: false, gaveUp: true };
    }
    if (distance <= STOP_DISTANCE) {
      faceToward(pose, player);
      return { isWalking: false, gaveUp: false };
    }
    walkToward(pose, player, APPROACH_SPEED, delta, space, STOP_DISTANCE);
    return { isWalking: true, gaveUp: false };
  }

  if (state.mode === 'RETURN') {
    const target = nearestRoutePoint(pose, route);
    const isBack = Math.hypot(target.x - pose.x, target.z - pose.z) <= ARRIVAL_TOLERANCE;
    if (isBack || state.elapsed > RETURN_TIMEOUT) {
      pose.x = target.x;
      pose.z = target.z;
      pose.facing = Math.PI / 2;
      setPedestrianMode(state, 'PATROL');
      return { isWalking: false, gaveUp: false };
    }
    walkToward(pose, target, RETURN_SPEED, delta, space);
    return { isWalking: true, gaveUp: false };
  }

  advancePatrol(pose, route, delta);
  return { isWalking: true, gaveUp: false };
}
