import { describe, expect, it } from 'vitest';
import { resolveCollisions } from '../game/collision';
import { INTERACTION_POINTS } from '../game/interactions';
import { SCENES } from './scenes';
import { CAFE_FRONT, streetGroundHeight } from './streetLayout';

const PLAYER_RADIUS = 0.45;

describe('카페 출입', () => {
  it('인도에서 카페 문 쪽으로 걸어가면 받침 위 출입문까지 닿아 입장한다', () => {
    const street = SCENES.street;
    // 인도(z -7)에서 북쪽으로 한참 걸어 문에 부딪힌 위치
    const stopped = resolveCollisions(
      CAFE_FRONT.x,
      CAFE_FRONT.z - 1,
      PLAYER_RADIUS,
      street.colliders,
      street.bounds,
    );
    const enterCafe = INTERACTION_POINTS.find((point) => point.id === 'enter-cafe');
    const door = enterCafe!.getPosition();
    const distanceToDoor = Math.hypot(stopped.x - door.x, stopped.z - door.z);

    expect(stopped.z).toBeCloseTo(CAFE_FRONT.z + PLAYER_RADIUS);
    expect(distanceToDoor).toBeLessThanOrEqual(enterCafe!.walkInRadius!);
  });

  it('건물 받침 위에서는 한 계단 올라선 높이에 선다', () => {
    expect(streetGroundHeight(CAFE_FRONT.x, -7)).toBe(0);
    expect(streetGroundHeight(CAFE_FRONT.x, -9.5)).toBe(CAFE_FRONT.floorHeight);
  });
});
