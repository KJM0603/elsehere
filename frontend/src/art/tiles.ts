import { TILE_SIZE } from '../game/constants';
import { PALETTE as P } from './palette';
import { createRng, darken, dot, lighten, pick, px, randInt, wrapRect, type Ctx } from './pixel';

// 바닥처럼 깔리는 타일(풀, 길, 물, 실내 바닥, 벽)입니다. 모두 이어 붙여도 이음새가 보이지 않습니다.

const S = TILE_SIZE;

// ---------- 실외 ----------

/** '^' 모양의 작은 풀 포기입니다. */
function grassTuft(ctx: Ctx, x: number, y: number, color: string): void {
  wrapRect(ctx, x, y + 1, 1, 1, color, S);
  wrapRect(ctx, x + 1, y, 1, 1, color, S);
  wrapRect(ctx, x + 2, y + 1, 1, 1, color, S);
}

/** 8px 칸마다 하나씩 무늬를 흩어 고르게 퍼지도록 합니다. */
function forEachJitteredCell(
  rng: () => number,
  cell: number,
  chance: number,
  callback: (x: number, y: number) => void,
): void {
  for (let cy = 0; cy < S; cy += cell) {
    for (let cx = 0; cx < S; cx += cell) {
      if (rng() < chance) callback(cx + randInt(rng, cell), cy + randInt(rng, cell));
    }
  }
}

function drawGrass(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, P.grass);
  const rng = createRng(11);
  forEachJitteredCell(rng, 8, 0.7, (x, y) => {
    grassTuft(ctx, x, y, P.grassDark);
    if (rng() < 0.5) wrapRect(ctx, x + 1, y - 1, 1, 1, P.grassLight, S);
  });
  for (let i = 0; i < 10; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 1, 1, P.grassLight, S);
  }
  for (let i = 0; i < 6; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 1, 1, P.grassDeep, S);
  }
}

/** 가운데 꽃술과 상하좌우 꽃잎으로 된 작은 꽃입니다. */
function flower(ctx: Ctx, x: number, y: number, petal: string, center: string): void {
  dot(ctx, x, y + 2, P.grassDeep);
  dot(ctx, x, y - 1, petal);
  dot(ctx, x - 1, y, petal);
  dot(ctx, x + 1, y, petal);
  dot(ctx, x, y + 1, petal);
  dot(ctx, x, y, center);
}

function drawGrassFlowers(ctx: Ctx): void {
  drawGrass(ctx);
  flower(ctx, 6, 7, P.white, '#f2c14e');
  flower(ctx, 21, 5, '#f59ab0', '#fbe08a');
  flower(ctx, 13, 19, '#f3d35a', '#e07b39');
  flower(ctx, 26, 23, P.white, '#f2c14e');
  flower(ctx, 5, 26, '#f59ab0', '#fbe08a');
}

/** 따뜻한 색 돌을 엇갈려 깐 광장 바닥입니다. (16x8 돌, 줄마다 8px씩 어긋남) */
function drawPlaza(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, P.mortar);
  const rng = createRng(23);
  const tones = [P.stone, '#dfc699', '#e8d5ad'];
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let col = 0; col < 2; col++) {
      const x = offset + col * 16;
      wrapRect(ctx, x + 1, y + 1, 15, 7, pick(rng, tones), S);
      wrapRect(ctx, x + 1, y + 1, 15, 1, P.stoneLight, S);
      wrapRect(ctx, x + 1, y + 7, 15, 1, P.stoneDark, S);
      wrapRect(ctx, x + 15, y + 2, 1, 5, P.stoneDark, S);
      wrapRect(ctx, x + 3 + randInt(rng, 10), y + 3 + randInt(rng, 3), 1, 1, P.stoneDark, S);
    }
  }
}

function drawRoad(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, P.asphalt);
  const rng = createRng(37);
  for (let i = 0; i < 24; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 1, 1, P.asphaltDark, S);
  }
  for (let i = 0; i < 14; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 1, 1, P.asphaltLight, S);
  }
  for (let i = 0; i < 3; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 2, 1, '#72767f', S);
  }
}

/** 16x16 회색 보도블록 네 장입니다. */
function drawSidewalk(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, P.slab);
  for (const sy of [0, 16]) {
    for (const sx of [0, 16]) {
      px(ctx, sx, sy, 16, 1, P.slabSeam);
      px(ctx, sx, sy, 1, 16, P.slabSeam);
      px(ctx, sx + 1, sy + 1, 15, 1, P.slabLight);
      px(ctx, sx + 1, sy + 1, 1, 15, P.slabLight);
      px(ctx, sx + 2, sy + 15, 14, 1, P.slabDark);
      px(ctx, sx + 15, sy + 2, 1, 13, P.slabDark);
    }
  }
  const rng = createRng(41);
  for (let i = 0; i < 10; i++) {
    const x = randInt(rng, S);
    const y = randInt(rng, S);
    if (x % 16 > 1 && y % 16 > 1) dot(ctx, x, y, rng() < 0.5 ? P.slabDark : P.slabLight);
  }
}

/** 물결 마루 '⌒' 모양의 반짝임입니다. */
function waterCrest(ctx: Ctx, x: number, y: number, color: string): void {
  wrapRect(ctx, x, y + 1, 1, 1, color, S);
  wrapRect(ctx, x + 1, y, 3, 1, color, S);
  wrapRect(ctx, x + 4, y + 1, 1, 1, color, S);
}

function drawWater(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, P.water);
  const rng = createRng(59);
  // 깊은 물결 띠
  for (let i = 0; i < 8; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 4 + randInt(rng, 5), 1, P.waterDeep, S);
  }
  // 밝은 물결과 반짝임
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 0 ? 0 : 16;
    waterCrest(ctx, offset + randInt(rng, 10), row * 8 + randInt(rng, 5), P.waterLight);
  }
  for (let i = 0; i < 4; i++) {
    wrapRect(ctx, randInt(rng, S), randInt(rng, S), 1, 1, P.waterShine, S);
  }
}

// ---------- 실내 ----------

/** 실내 벽: 위는 줄무늬 벽지, 아래는 나무 판넬과 진한 걸레받이입니다. */
export function drawWall(ctx: Ctx): void {
  px(ctx, 0, 0, S, 24, '#f1e2c6');
  for (let x = 2; x < S; x += 8) px(ctx, x, 0, 2, 24, '#e8d5b3');
  for (let x = 6; x < S; x += 8) {
    dot(ctx, x, 6, '#dfc8a2');
    dot(ctx, x, 17, '#dfc8a2');
  }
  px(ctx, 0, 24, S, 1, '#d9a774');
  px(ctx, 0, 25, S, 1, '#a8744a');
  px(ctx, 0, 26, S, 4, '#b98252');
  for (let x = 0; x < S; x += 16) px(ctx, x, 26, 1, 4, '#9a6a40');
  px(ctx, 0, 30, S, 2, '#6e4a30');
}

/** 출구 매트: 아래를 가리키는 화살표가 그려진 붉은 매트입니다. */
function drawExitMat(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, '#8a6242');
  for (let x = 0; x < S; x += 8) px(ctx, x, 0, 1, S, '#6e4a30');

  px(ctx, 3, 3, 26, 26, '#5b2a22');
  px(ctx, 4, 4, 24, 24, '#a83f35');
  px(ctx, 6, 6, 20, 20, '#c4584a');
  for (let x = 5; x < 27; x += 2) {
    dot(ctx, x, 4, '#d9786a');
    dot(ctx, x, 27, '#8a3229');
  }

  const arrow = (dx: number, dy: number, color: string) => {
    px(ctx, 14 + dx, 8 + dy, 4, 9, color);
    const widths = [12, 10, 8, 6, 4, 2];
    widths.forEach((width, i) => px(ctx, 16 - width / 2 + dx, 17 + i + dy, width, 1, color));
  };
  arrow(1, 1, '#5b2a22');
  arrow(0, 0, '#fff1d0');
}

/** 가로로 깐 나무 마루. 줄마다 이음매 위치가 다릅니다. */
function drawWoodFloor(ctx: Ctx): void {
  const rng = createRng(53);
  const tones = ['#c99560', '#c08b56', '#d0a068', '#c48f5a'];
  const joints = [6, 22, 14, 30];
  const seam = '#8a5a34';
  for (let row = 0; row < 4; row++) {
    const y = row * 8;
    const tone = tones[row];
    px(ctx, 0, y, S, 8, tone);
    px(ctx, 0, y, S, 1, lighten(tone, 0.14));
    px(ctx, 0, y + 7, S, 1, seam);
    px(ctx, joints[row], y, 1, 7, seam);
    for (let k = 0; k < 2; k++) {
      const gx = randInt(rng, S);
      const gy = y + 2 + randInt(rng, 4);
      wrapRect(ctx, gx, gy, 3 + randInt(rng, 4), 1, darken(tone, 0.09), S);
    }
  }
}

/** 병원용 밝은 타일입니다. */
function drawClinicTile(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, '#eef5f3');
  for (const sy of [0, 16]) {
    for (const sx of [0, 16]) {
      px(ctx, sx, sy, 16, 1, '#c6d6d3');
      px(ctx, sx, sy, 1, 16, '#c6d6d3');
      px(ctx, sx + 1, sy + 1, 15, 1, '#ffffff');
      px(ctx, sx + 1, sy + 1, 1, 15, '#ffffff');
      px(ctx, sx + 2, sy + 15, 14, 1, '#e0eae8');
      px(ctx, sx + 15, sy + 2, 1, 13, '#e0eae8');
      dot(ctx, sx + 4, sy + 4, '#ffffff');
      dot(ctx, sx + 5, sy + 4, '#ffffff');
    }
  }
}

/** 레스토랑용 빨강/크림 체크 무늬 바닥입니다. */
function drawCheckerFloor(ctx: Ctx): void {
  for (const sy of [0, 16]) {
    for (const sx of [0, 16]) {
      const color = (sx + sy) % 32 === 0 ? '#f1e2c3' : '#b8524a';
      px(ctx, sx, sy, 16, 16, color);
      px(ctx, sx, sy, 16, 1, lighten(color, 0.12));
      px(ctx, sx, sy, 1, 16, lighten(color, 0.12));
      px(ctx, sx + 1, sy + 15, 15, 1, darken(color, 0.1));
      px(ctx, sx + 15, sy + 1, 1, 15, darken(color, 0.1));
    }
  }
}

/** 마름모 무늬가 있는 푸른 카펫입니다. */
function drawCarpet(ctx: Ctx): void {
  px(ctx, 0, 0, S, S, '#4f6aa1');
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if ((x + y * 3) % 5 === 0) dot(ctx, x, y, '#4a6399');
    }
  }
  for (const cy of [8, 24]) {
    for (const cx of [8, 24]) {
      for (let d = 0; d <= 4; d++) {
        dot(ctx, cx - d, cy - (4 - d), '#6c86bd');
        dot(ctx, cx + d, cy - (4 - d), '#6c86bd');
        dot(ctx, cx - d, cy + (4 - d), '#6c86bd');
        dot(ctx, cx + d, cy + (4 - d), '#6c86bd');
      }
      dot(ctx, cx, cy, '#d6b360');
    }
  }
  for (const y of [0, 16]) {
    for (const x of [0, 16]) dot(ctx, x, y, '#d6b360');
  }
}

/** 바닥 타일 키와 그리는 함수입니다. */
export const GROUND_TILE_DRAWERS = {
  'tile-grass': drawGrass,
  'tile-grass-flowers': drawGrassFlowers,
  'tile-plaza': drawPlaza,
  'tile-road': drawRoad,
  'tile-sidewalk': drawSidewalk,
  'tile-water': drawWater,
  'tile-wall': drawWall,
  'tile-exit-mat': drawExitMat,
  'floor-wood': drawWoodFloor,
  'floor-tile': drawClinicTile,
  'floor-checker': drawCheckerFloor,
  'floor-carpet': drawCarpet,
} satisfies Record<string, (ctx: Ctx) => void>;
