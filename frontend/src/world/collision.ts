import type Phaser from 'phaser';
import { TILE_SIZE } from '../game/constants';

interface TileRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 막힌 칸들을 정적 물리 몸체로 만듭니다.
 * 가로로 이어진 칸을 한 줄로 합치고, 바로 아래 줄에 같은 폭의 줄이 있으면 세로로도 합쳐 몸체 수를 줄입니다.
 */
export function createSolidBodies(scene: Phaser.Scene, solid: readonly boolean[][]): Phaser.Physics.Arcade.StaticGroup {
  const group = scene.physics.add.staticGroup();
  for (const rect of mergeSolidTiles(solid)) {
    const zone = scene.add.zone(
      (rect.x + rect.width / 2) * TILE_SIZE,
      (rect.y + rect.height / 2) * TILE_SIZE,
      rect.width * TILE_SIZE,
      rect.height * TILE_SIZE,
    );
    group.add(zone);
  }
  return group;
}

function mergeSolidTiles(solid: readonly boolean[][]): TileRect[] {
  const finished: TileRect[] = [];
  // 윗줄에서 이어 내려오는 사각형입니다. 키는 "시작x,폭"입니다.
  let open = new Map<string, TileRect>();

  solid.forEach((row, y) => {
    const next = new Map<string, TileRect>();
    for (const run of horizontalRuns(row)) {
      const key = `${run.start},${run.length}`;
      const above = open.get(key);
      if (above) {
        above.height += 1;
        open.delete(key);
        next.set(key, above);
      } else {
        next.set(key, { x: run.start, y, width: run.length, height: 1 });
      }
    }
    finished.push(...open.values());
    open = next;
  });
  finished.push(...open.values());
  return finished;
}

function horizontalRuns(row: readonly boolean[]): { start: number; length: number }[] {
  const runs: { start: number; length: number }[] = [];
  let start = -1;
  row.forEach((isSolid, x) => {
    if (isSolid && start < 0) start = x;
    if (!isSolid && start >= 0) {
      runs.push({ start, length: x - start });
      start = -1;
    }
  });
  if (start >= 0) runs.push({ start, length: row.length - start });
  return runs;
}
