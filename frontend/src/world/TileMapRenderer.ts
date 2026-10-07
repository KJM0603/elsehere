import type Phaser from 'phaser';
import { INTERIOR_FLOOR, TILE_SIZE } from '../game/constants';
import type { TileLegendEntry } from '../game/constants';
import { DEPTH, standingDepth } from './depth';
import type { TileGrid } from './grid';

export type TileLegend = Record<string, TileLegendEntry>;

export interface TileMapRenderOptions {
  legend: TileLegend;
  /** 실내 범례의 'floor' 자리에 쓸 실제 바닥 텍스처입니다. */
  floorTexture?: string;
}

/**
 * 지도를 그립니다.
 * - 바닥과 지나갈 수 있는 장식(의자 등)은 RenderTexture 한 장에 구워서 그립니다.
 * - 막혀 있는 물체(나무, 가로등, 카운터 등)는 이미지로 세우고 기준선 y로 depth를 정렬해 캐릭터와 앞뒤가 맞게 합니다.
 */
export function renderTileMap(scene: Phaser.Scene, grid: TileGrid, options: TileMapRenderOptions): void {
  const resolve = (key: string): string => (key === INTERIOR_FLOOR ? (options.floorTexture ?? key) : key);
  const hasTexture = (key: string): boolean => scene.textures.exists(key);

  const ground = scene.add.renderTexture(0, 0, grid.widthPx, grid.heightPx).setOrigin(0, 0).setDepth(DEPTH.ground);
  const standing: { key: string; x: number; y: number }[] = [];

  ground.beginDraw();
  grid.forEach((char, tileX, tileY) => {
    const entry = options.legend[char];
    if (!entry) return;
    const x = tileX * TILE_SIZE;
    const y = tileY * TILE_SIZE;

    const groundKey = resolve(entry.base ?? entry.texture);
    if (hasTexture(groundKey)) ground.batchDrawFrame(groundKey, undefined, x, y);
    if (!entry.base) return;

    const objectKey = resolve(entry.texture);
    if (!hasTexture(objectKey)) return;
    if (entry.solid) standing.push({ key: objectKey, x, y });
    else ground.batchDrawFrame(objectKey, undefined, x, y);
  });
  ground.endDraw();

  for (const item of standing) {
    const image = scene.add.image(item.x, item.y, item.key).setOrigin(0, 0);
    image.setDepth(standingDepth(item.y, image.height));
  }
}

/** 범례와 지도에서 칸별로 막혀 있는지 계산합니다. 범례에 없는 문자는 막힌 칸으로 봅니다. */
export function buildSolidGrid(grid: TileGrid, legend: TileLegend): boolean[][] {
  const solid: boolean[][] = Array.from({ length: grid.height }, () => new Array<boolean>(grid.width).fill(false));
  grid.forEach((char, x, y) => {
    solid[y][x] = legend[char]?.solid ?? true;
  });
  return solid;
}
