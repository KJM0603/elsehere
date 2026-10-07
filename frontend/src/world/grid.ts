import { TILE_SIZE } from '../game/constants';
import type { TilePoint } from '../game/types';

export interface PixelPoint {
  x: number;
  y: number;
}

/** 문자열 배열로 된 지도를 읽기 쉽게 감싼 격자입니다. */
export class TileGrid {
  readonly width: number;
  readonly height: number;
  private readonly rows: readonly string[];

  constructor(rows: readonly string[]) {
    if (rows.length === 0) throw new Error('Tile layout is empty');
    const width = rows[0].length;
    rows.forEach((row, index) => {
      if (row.length !== width) throw new Error(`Tile layout row ${index} has length ${row.length}, expected ${width}`);
    });
    this.rows = rows;
    this.width = width;
    this.height = rows.length;
  }

  get widthPx(): number {
    return this.width * TILE_SIZE;
  }

  get heightPx(): number {
    return this.height * TILE_SIZE;
  }

  charAt(x: number, y: number): string | undefined {
    return this.rows[y]?.[x];
  }

  forEach(callback: (char: string, x: number, y: number) => void): void {
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        callback(this.rows[y][x], x, y);
      }
    }
  }

  findAll(char: string): TilePoint[] {
    const found: TilePoint[] = [];
    this.forEach((cell, x, y) => {
      if (cell === char) found.push({ x, y });
    });
    return found;
  }
}

/** 타일 중심의 픽셀 좌표입니다. */
export function tileCenter(tile: TilePoint): PixelPoint {
  return { x: tile.x * TILE_SIZE + TILE_SIZE / 2, y: tile.y * TILE_SIZE + TILE_SIZE / 2 };
}

/** 픽셀 좌표가 속한 타일입니다. */
export function worldToTile(x: number, y: number): TilePoint {
  return { x: Math.floor(x / TILE_SIZE), y: Math.floor(y / TILE_SIZE) };
}

export function isSameTile(a: TilePoint, b: TilePoint): boolean {
  return a.x === b.x && a.y === b.y;
}

export function distance(a: PixelPoint, b: PixelPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
