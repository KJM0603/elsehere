import { describe, expect, it } from 'vitest';
import { resolveCollisions } from '../game/collision';
import { INTERACTION_POINTS } from '../game/interactions';
import { PATROL_ROUTES } from '../npc/patrol';
import { TAXI_STANDS } from '../vehicles/taxi';
import { CAFE_PLACEMENTS } from './cafeLayout';
import { SCENES } from './scenes';
import {
  CAFE_BUILDING,
  CAFE_FRONT,
  CAFE_INTERIOR_ORIGIN,
  CROSS_STREET,
  streetGroundHeight,
} from './streetLayout';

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

const CROSS_ROAD = {
  minX: CROSS_STREET.x - CROSS_STREET.halfWidth,
  maxX: CROSS_STREET.x + CROSS_STREET.halfWidth,
};

function isFreeSpot(x: number, z: number): boolean {
  const street = SCENES.street;
  const resolved = resolveCollisions(x, z, PLAYER_RADIUS, street.colliders, street.bounds);
  return Math.hypot(resolved.x - x, resolved.z - z) < 0.001;
}

describe('교차로와 블록', () => {
  it('옆길 양쪽 인도를 따라 북쪽 끝까지 걸어갈 수 있다', () => {
    for (const z of [-15, -30, -45]) {
      expect(isFreeSpot(CROSS_ROAD.minX - 2, z)).toBe(true);
      expect(isFreeSpot(CROSS_ROAD.maxX + 2, z)).toBe(true);
    }
  });

  it('옆길에서 벗어나 북쪽 건물 줄 뒤로는 들어가지 못한다', () => {
    expect(isFreeSpot(0, -30)).toBe(false);
    expect(isFreeSpot(-55, -30)).toBe(false);
  });

  it('옆길 인도는 받침이 없어 바닥 높이 0이고, 블록의 건물 받침은 한 계단 높다', () => {
    expect(streetGroundHeight(CROSS_ROAD.minX - 2, -15)).toBe(0);
    expect(streetGroundHeight(-55, -12)).toBe(CAFE_FRONT.floorHeight);
    expect(streetGroundHeight(-55, 12)).toBe(CAFE_FRONT.floorHeight);
  });

  it('걷는 행인과 택시 정류장은 옆길 교차로 차도 밖에 있다', () => {
    const route = PATROL_ROUTES.alex!;
    const isOnCrossRoad = (x: number) => x > CROSS_ROAD.minX - 3 && x < CROSS_ROAD.maxX + 3;
    expect(isOnCrossRoad(route.fromX) || isOnCrossRoad(route.toX)).toBe(false);
    expect(Math.min(route.fromX, route.toX)).toBeGreaterThan(CROSS_ROAD.maxX);
    for (const stand of TAXI_STANDS) {
      expect(isOnCrossRoad(stand.x)).toBe(false);
    }
  });

  it('거리에서 창 너머로 보이는 카페 실내가 카페 건물 외벽 안에 들어간다', () => {
    for (const placement of CAFE_PLACEMENTS) {
      const x = CAFE_INTERIOR_ORIGIN.x + placement.x;
      const z = CAFE_INTERIOR_ORIGIN.z + placement.z;
      expect(x).toBeGreaterThanOrEqual(CAFE_BUILDING.minX);
      expect(x).toBeLessThanOrEqual(CAFE_BUILDING.maxX);
      expect(z).toBeGreaterThanOrEqual(CAFE_BUILDING.minZ);
      expect(z).toBeLessThanOrEqual(CAFE_BUILDING.maxZ);
    }
  });
});
