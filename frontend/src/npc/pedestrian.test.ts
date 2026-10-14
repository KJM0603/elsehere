import { describe, expect, it } from 'vitest';
import type { NpcPose } from './npcPoses';
import type { PatrolRoute } from './patrol';
import {
  APPROACH_TIMEOUT,
  createPedestrianState,
  GIVE_UP_RADIUS,
  setPedestrianMode,
  stepPedestrian,
  STOP_DISTANCE,
  type WalkableSpace,
} from './pedestrian';

const ROUTE: PatrolRoute = { fromX: -18, toX: 30, z: 7.6, speed: 1.4 };
const OPEN_SPACE: WalkableSpace = {
  colliders: [],
  bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60 },
};
const FRAME = 1 / 30;

function run(seconds: number, step: () => void) {
  for (let t = 0; t < seconds; t += FRAME) {
    step();
  }
}

describe('stepPedestrian', () => {
  it('플레이어를 알아보면 다가가 말을 걸 거리에서 멈추고 플레이어를 본다', () => {
    const pose: NpcPose = { x: 0, z: 7.6, facing: Math.PI / 2 };
    const state = createPedestrianState();
    setPedestrianMode(state, 'APPROACH');
    const player = { x: 6, z: -6 };
    run(10, () => stepPedestrian(state, pose, ROUTE, player, OPEN_SPACE, FRAME));

    const distance = Math.hypot(player.x - pose.x, player.z - pose.z);
    expect(distance).toBeLessThanOrEqual(STOP_DISTANCE + 0.1);
    expect(distance).toBeGreaterThan(STOP_DISTANCE - 0.2);
    expect(pose.facing).toBeCloseTo(Math.atan2(player.x - pose.x, player.z - pose.z));
    expect(state.mode).toBe('APPROACH');
  });

  it('프레임 간격이 길어도 멈출 거리를 넘어 플레이어와 겹치지 않는다', () => {
    const pose: NpcPose = { x: 0, z: 7.6, facing: 0 };
    const state = createPedestrianState();
    setPedestrianMode(state, 'APPROACH');
    stepPedestrian(state, pose, ROUTE, { x: 0, z: 4 }, OPEN_SPACE, 5);
    expect(Math.hypot(pose.x, pose.z - 4)).toBeCloseTo(STOP_DISTANCE);
  });

  it('건물 같은 장애물은 뚫지 않고 밀려난다', () => {
    const pose: NpcPose = { x: 0, z: 7.6, facing: 0 };
    const state = createPedestrianState();
    setPedestrianMode(state, 'APPROACH');
    const wall: WalkableSpace = {
      ...OPEN_SPACE,
      colliders: [{ minX: -5, maxX: 5, minZ: 2, maxZ: 4 }],
    };
    run(3, () => stepPedestrian(state, pose, ROUTE, { x: 0, z: -2 }, wall, FRAME));
    expect(pose.z).toBeGreaterThanOrEqual(4.4 - 1e-6);
  });

  it('플레이어가 멀어지거나 오래 닿지 못하면 포기하고 인도로 돌아가 순찰을 잇는다', () => {
    const pose: NpcPose = { x: 0, z: 7.6, facing: 0 };
    const state = createPedestrianState();
    setPedestrianMode(state, 'APPROACH');
    const far = stepPedestrian(
      state,
      pose,
      ROUTE,
      { x: 0, z: 7.6 - GIVE_UP_RADIUS - 1 },
      OPEN_SPACE,
      FRAME,
    );
    expect(far.gaveUp).toBe(true);
    expect(state.mode).toBe('RETURN');

    setPedestrianMode(state, 'APPROACH');
    const blocked: WalkableSpace = {
      ...OPEN_SPACE,
      colliders: [{ minX: -50, maxX: 50, minZ: 2, maxZ: 4 }],
    };
    let gaveUp = false;
    run(APPROACH_TIMEOUT + 1, () => {
      gaveUp ||= stepPedestrian(state, pose, ROUTE, { x: 0, z: -2 }, blocked, FRAME).gaveUp;
    });
    expect(gaveUp).toBe(true);
  });

  it('돌아갈 때는 순찰 구간에서 가장 가까운 인도 지점으로 간다', () => {
    const pose: NpcPose = { x: 40, z: -6, facing: 0 };
    const state = createPedestrianState();
    setPedestrianMode(state, 'RETURN');
    run(20, () => stepPedestrian(state, pose, ROUTE, { x: 0, z: 0 }, OPEN_SPACE, FRAME));
    expect(state.mode).toBe('PATROL');
    expect(pose.z).toBeCloseTo(ROUTE.z, 1);
    expect(pose.x).toBeGreaterThanOrEqual(ROUTE.fromX);
    expect(pose.x).toBeLessThanOrEqual(ROUTE.toX);
  });
});
