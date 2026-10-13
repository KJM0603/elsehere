import { describe, expect, it } from 'vitest';
import { resolveCollisions } from './collision';

const WIDE_BOUNDS = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
const BUILDING = { minX: -5, maxX: 5, minZ: -19, maxZ: -9 };

describe('resolveCollisions', () => {
  it('장애물과 떨어져 있으면 위치를 바꾸지 않는다', () => {
    expect(resolveCollisions(0, 0, 0.5, [BUILDING], WIDE_BOUNDS)).toEqual({ x: 0, z: 0 });
  });

  it('건물 정면으로 파고들면 정면 바깥에 반지름만큼 떨어뜨린다', () => {
    const result = resolveCollisions(0, -8.8, 0.5, [BUILDING], WIDE_BOUNDS);
    expect(result.x).toBeCloseTo(0);
    expect(result.z).toBeCloseTo(-8.5);
  });

  it('중심이 건물 안에 들어가도 가장 가까운 변 밖으로 꺼낸다', () => {
    const result = resolveCollisions(4.9, -14, 0.5, [BUILDING], WIDE_BOUNDS);
    expect(result).toEqual({ x: 5.5, z: -14 });
  });

  it('이동 가능 범위 밖으로 나가지 않는다', () => {
    const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
    expect(resolveCollisions(12, -15, 0.5, [], bounds)).toEqual({ x: 9.5, z: -9.5 });
  });
});
