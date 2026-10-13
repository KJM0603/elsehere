import type { BoxCollider } from '../world/placement';

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * 원형 캐릭터가 사각형 장애물과 겹치면 가장 가까운 바깥 지점으로 밀어낸다.
 * 이동 거리가 짧은 매 프레임 판정이라 한 번의 밀어내기로 충분하다.
 */
export function resolveCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: readonly BoxCollider[],
  bounds: Bounds,
): { x: number; z: number } {
  let resolvedX = Math.min(Math.max(x, bounds.minX + radius), bounds.maxX - radius);
  let resolvedZ = Math.min(Math.max(z, bounds.minZ + radius), bounds.maxZ - radius);

  for (const box of colliders) {
    const nearestX = Math.min(Math.max(resolvedX, box.minX), box.maxX);
    const nearestZ = Math.min(Math.max(resolvedZ, box.minZ), box.maxZ);
    const offsetX = resolvedX - nearestX;
    const offsetZ = resolvedZ - nearestZ;
    const distance = Math.hypot(offsetX, offsetZ);
    if (distance >= radius) {
      continue;
    }
    if (distance > 0) {
      resolvedX = nearestX + (offsetX / distance) * radius;
      resolvedZ = nearestZ + (offsetZ / distance) * radius;
      continue;
    }
    // 중심이 사각형 안에 들어온 경우: 가장 가까운 변 바깥으로 꺼낸다.
    const exits = [
      { distance: resolvedX - box.minX, x: box.minX - radius, z: resolvedZ },
      { distance: box.maxX - resolvedX, x: box.maxX + radius, z: resolvedZ },
      { distance: resolvedZ - box.minZ, x: resolvedX, z: box.minZ - radius },
      { distance: box.maxZ - resolvedZ, x: resolvedX, z: box.maxZ + radius },
    ];
    exits.sort((a, b) => a.distance - b.distance);
    resolvedX = exits[0].x;
    resolvedZ = exits[0].z;
  }
  return { x: resolvedX, z: resolvedZ };
}
