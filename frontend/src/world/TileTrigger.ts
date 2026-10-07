import type { TilePoint } from '../game/types';
import { isSameTile, worldToTile } from './grid';
import type { Player } from './Player';

/** 발밑 몸체에서 이만큼 앞까지 살펴봅니다. 문 옆 벽에 살짝 걸려도 문을 향해 밀면 들어갈 수 있게 합니다. */
const PROBE_DISTANCE = 4;

/**
 * 플레이어 발이 목표 칸 중 하나에 들어갔거나, 바로 앞의 목표 칸 쪽으로 밀고 있으면 그 칸을 돌려줍니다.
 * @param pushDirection 목표 칸으로 들어가는 방향 (건물 문은 'up', 실내 출구는 'down')
 */
export function findTriggeredTile(
  player: Player,
  tiles: readonly TilePoint[],
  pushDirection: 'up' | 'down',
): TilePoint | undefined {
  const feet = player.feet;
  const standing = worldToTile(feet.x, feet.y);
  const stepped = tiles.find((tile) => isSameTile(tile, standing));
  if (stepped) return stepped;

  if (!player.isPressing(pushDirection)) return undefined;
  const probeY = pushDirection === 'up' ? player.feetTop - PROBE_DISTANCE : player.feetBottom + PROBE_DISTANCE;
  const ahead = worldToTile(feet.x, probeY);
  return tiles.find((tile) => isSameTile(tile, ahead));
}
