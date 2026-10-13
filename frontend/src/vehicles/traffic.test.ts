import { describe, expect, it } from 'vitest';
import { advanceCar, isPathBlocked, LANE_Z, ROAD_LOOP, type CarState } from './traffic';

const eastboundCar: CarState = { lane: 'EASTBOUND', x: 0, speed: 6, cruiseSpeed: 6 };

describe('도로 차량 이동', () => {
  it('앞이 비어 있으면 진행 방향으로 나아간다', () => {
    const next = advanceCar(eastboundCar, [], 0.5);
    expect(next.x).toBeCloseTo(3);
  });

  it('같은 차선 앞에 사람이 있으면 멈춘다', () => {
    const pedestrian = { x: 4, z: LANE_Z.EASTBOUND };
    expect(isPathBlocked(eastboundCar, [pedestrian])).toBe(true);
    const stopped = advanceCar(eastboundCar, [pedestrian], 1);
    expect(stopped.speed).toBe(0);
  });

  it('반대 차선이나 뒤쪽의 사람 때문에는 멈추지 않는다', () => {
    const otherLane = { x: 4, z: LANE_Z.WESTBOUND };
    const behind = { x: -3, z: LANE_Z.EASTBOUND };
    const onSidewalk = { x: 4, z: 7 };
    expect(isPathBlocked(eastboundCar, [otherLane, behind, onSidewalk])).toBe(false);
  });

  it('도로 끝을 지나면 반대편에서 다시 들어온다', () => {
    const next = advanceCar({ ...eastboundCar, x: ROAD_LOOP.maxX - 0.1 }, [], 1);
    expect(next.x).toBe(ROAD_LOOP.minX);
  });
});
