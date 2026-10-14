import type { NpcId } from './npcProfiles';
import type { NpcPose } from './npcPoses';

export interface PatrolRoute {
  /** 인도를 따라 왕복할 x 구간 */
  fromX: number;
  toX: number;
  /** 걷는 인도의 z 위치. 플레이어에게 다가갔다가 돌아올 곳이다. */
  z: number;
  speed: number;
}

export const PATROL_ROUTES: Partial<Record<NpcId, PatrolRoute>> = {
  // 남쪽 인도를 걷고, 옆길 교차로를 건너지 않도록 교차로 동쪽 인도에서 돌아선다.
  alex: { fromX: -18, toX: 30, z: 7.6, speed: 1.4 },
};

const FACING_EAST = Math.PI / 2;
const FACING_WEST = -Math.PI / 2;

/** 바라보는 방향(동/서)으로 걷다가 구간 끝에 닿으면 돌아선다. */
export function advancePatrol(pose: NpcPose, route: PatrolRoute, delta: number) {
  const isHeadingEast = Math.sin(pose.facing) >= 0;
  pose.facing = isHeadingEast ? FACING_EAST : FACING_WEST;
  pose.x += (isHeadingEast ? 1 : -1) * route.speed * delta;

  if (pose.x >= route.toX) {
    pose.x = route.toX;
    pose.facing = FACING_WEST;
  } else if (pose.x <= route.fromX) {
    pose.x = route.fromX;
    pose.facing = FACING_EAST;
  }
}
