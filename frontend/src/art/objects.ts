import { TILE_SIZE } from '../game/constants';
import { PALETTE as P } from './palette';
import {
  createRng,
  darken,
  dot,
  drawBehind,
  ellipse,
  hash2,
  lighten,
  line,
  outlinedEllipse,
  outlineSilhouette,
  paintEllipse,
  pick,
  px,
  randInt,
  type Ctx,
} from './pixel';
import { drawWall } from './tiles';

// 바닥 타일 위에 겹쳐 그리는 물체들입니다. 배경은 투명합니다. (obj-window만 벽까지 그린 불투명 타일)

const S = TILE_SIZE;

/** 왼쪽 위에서 빛이 비치는 둥근 잎 덩어리입니다. */
export function leafClump(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  paintEllipse(ctx, x, y, w, h, (nx, ny, edge, ix, iy) => {
    if (edge) return ny > -0.2 ? P.leafDark : P.leaf;
    const light = -(nx * 0.55 + ny * 0.85) + hash2(ix, iy, seed) * 0.4 - 0.2;
    if (light > 0.7) return P.leafShine;
    if (light > 0.2) return P.leafLight;
    if (light > -0.4) return P.leaf;
    return P.leafDark;
  });
}

function groundShadow(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  drawBehind(ctx, () => ellipse(ctx, x, y, w, h, P.shadow));
}

// ---------- 실외 ----------

function drawTree(ctx: Ctx): void {
  const clumps: Array<[number, number, number, number]> = [
    [8, 1, 16, 13],
    [2, 6, 15, 14],
    [15, 6, 15, 14],
    [6, 10, 20, 13],
  ];
  clumps.forEach(([x, y, w, h], i) => leafClump(ctx, x, y, w, h, i + 1));
  outlineSilhouette(ctx, 0, 0, S, S, P.leafOutline);
  // 줄기는 잎 뒤에 그려서 아래쪽만 보이게 합니다.
  drawBehind(ctx, () => {
    px(ctx, 13, 26, 7, 3, P.woodDeep);
    px(ctx, 14, 26, 5, 2, '#7a5032');
    px(ctx, 13, 18, 6, 11, P.woodDeep);
    px(ctx, 14, 18, 4, 10, '#7a5032');
    px(ctx, 14, 18, 1, 10, '#946240');
    px(ctx, 17, 18, 1, 10, '#5f3d26');
  });
  drawBehind(ctx, () => ellipse(ctx, 4, 25, 24, 6, 'rgba(30, 60, 25, 0.3)'));
}

function drawBush(ctx: Ctx): void {
  leafClump(ctx, 8, 8, 16, 13, 7);
  leafClump(ctx, 3, 12, 14, 14, 8);
  leafClump(ctx, 15, 12, 14, 14, 9);
  for (const [x, y] of [
    [9, 15],
    [19, 13],
    [14, 20],
    [23, 19],
  ]) {
    dot(ctx, x, y, '#d9534f');
    dot(ctx, x + 1, y, '#b83c3a');
    dot(ctx, x, y - 1, '#f08a84');
  }
  outlineSilhouette(ctx, 0, 0, S, S, P.leafOutline);
  drawBehind(ctx, () => ellipse(ctx, 3, 23, 26, 7, 'rgba(30, 60, 25, 0.3)'));
}

function drawFence(ctx: Ctx): void {
  const wood = '#c48a52';
  const light = '#dda66a';
  const dark = '#8f5d34';
  const outline = '#5a3a22';
  // 가로대는 타일 폭 전체를 채워 옆 칸과 이어집니다.
  for (const ry of [11, 19]) {
    px(ctx, 0, ry, S, 4, outline);
    px(ctx, 0, ry + 1, S, 2, wood);
    px(ctx, 0, ry + 1, S, 1, light);
  }
  for (const x of [5, 21]) {
    px(ctx, x + 2, 5, 2, 1, outline);
    px(ctx, x + 1, 6, 4, 1, outline);
    px(ctx, x, 7, 6, 21, outline);
    px(ctx, x + 2, 6, 2, 1, wood);
    px(ctx, x + 1, 7, 4, 20, wood);
    px(ctx, x + 1, 8, 1, 19, light);
    px(ctx, x + 4, 8, 1, 19, dark);
  }
  drawBehind(ctx, () => {
    px(ctx, 0, 23, S, 2, 'rgba(30, 60, 25, 0.25)');
    px(ctx, 4, 27, 8, 2, 'rgba(30, 60, 25, 0.3)');
    px(ctx, 20, 27, 8, 2, 'rgba(30, 60, 25, 0.3)');
  });
}

/** 위 1줄은 밝게, 아래 1줄은 어둡게 칠한 나무 판자입니다. */
function plank(ctx: Ctx, x: number, y: number, w: number, h: number, base: string): void {
  px(ctx, x, y, w, h, base);
  px(ctx, x, y, w, 1, lighten(base, 0.18));
  px(ctx, x, y + h - 1, w, 1, darken(base, 0.2));
}

function drawBench(ctx: Ctx): void {
  const wood = '#c17a42';
  const iron = '#3e3a44';
  px(ctx, 5, 6, 3, 22, iron);
  px(ctx, 24, 6, 3, 22, iron);
  plank(ctx, 3, 7, 26, 3, wood);
  plank(ctx, 3, 12, 26, 3, wood);
  plank(ctx, 2, 17, 28, 5, wood);
  px(ctx, 2, 21, 28, 1, darken(wood, 0.32));
  px(ctx, 4, 22, 2, 1, iron);
  px(ctx, 26, 22, 2, 1, iron);
  outlineSilhouette(ctx, 0, 0, S, S, P.woodDeep);
  groundShadow(ctx, 3, 24, 26, 7);
}

function drawLamp(ctx: Ctx): void {
  const iron = '#3b3f4a';
  const ironLight = '#5b606d';
  // 받침과 기둥
  px(ctx, 12, 26, 8, 3, iron);
  px(ctx, 13, 25, 6, 1, iron);
  px(ctx, 12, 26, 8, 1, ironLight);
  px(ctx, 15, 10, 2, 16, iron);
  px(ctx, 15, 10, 1, 16, ironLight);
  // 등 머리
  px(ctx, 15, 1, 2, 1, iron);
  px(ctx, 13, 2, 6, 1, iron);
  px(ctx, 11, 3, 10, 2, iron);
  px(ctx, 12, 3, 8, 1, ironLight);
  px(ctx, 12, 5, 8, 5, '#ffe28a');
  px(ctx, 13, 6, 6, 3, '#fff6c9');
  px(ctx, 12, 5, 1, 5, iron);
  px(ctx, 19, 5, 1, 5, iron);
  px(ctx, 11, 10, 10, 1, iron);
  outlineSilhouette(ctx, 0, 0, S, S, P.outline);
  drawBehind(ctx, () => ellipse(ctx, 6, 0, 20, 15, 'rgba(255, 226, 138, 0.3)'));
  groundShadow(ctx, 9, 27, 14, 4);
}

// ---------- 실내: 카운터 계열 ----------

/** 나무 카운터: 위는 밝은 상판, 아래는 판넬이 있는 앞면입니다. 가로로 이어 붙일 수 있습니다. */
export function drawCounterBase(ctx: Ctx): void {
  const top = '#dcae78';
  const front = '#a8703f';
  px(ctx, 0, 7, S, 1, P.woodDeep);
  px(ctx, 0, 8, S, 10, top);
  px(ctx, 0, 8, S, 1, '#ecc58f');
  px(ctx, 3, 11, 6, 1, '#c99a63');
  px(ctx, 17, 14, 8, 1, '#c99a63');
  px(ctx, 24, 10, 5, 1, '#c99a63');
  px(ctx, 0, 17, S, 1, '#ecc58f');
  px(ctx, 0, 18, S, 1, P.woodDeep);
  px(ctx, 0, 19, S, 10, front);
  for (const x of [2, 18]) {
    px(ctx, x, 21, 12, 6, darken(front, 0.18));
    px(ctx, x + 1, 22, 11, 5, lighten(front, 0.08));
  }
  px(ctx, 0, 29, S, 2, '#6e4628');
  px(ctx, 0, 31, S, 1, P.woodDeep);
}

function drawCounter(ctx: Ctx): void {
  drawCounterBase(ctx);
}

function drawRegister(ctx: Ctx): void {
  drawCounterBase(ctx);
  const frame = '#3a3f49';
  const body = '#7d8592';
  // 화면
  px(ctx, 10, 1, 12, 8, frame);
  px(ctx, 11, 2, 10, 4, '#2c3b36');
  px(ctx, 12, 3, 6, 1, '#7fe0b0');
  px(ctx, 12, 4, 3, 1, '#7fe0b0');
  px(ctx, 11, 6, 10, 2, body);
  // 본체와 버튼
  px(ctx, 6, 9, 20, 9, frame);
  px(ctx, 7, 10, 18, 7, body);
  px(ctx, 7, 10, 18, 1, '#9aa2ae');
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      px(ctx, 9 + col * 3, 11 + row * 2, 2, 1, '#e8ecf0');
    }
  }
  px(ctx, 21, 11, 3, 3, '#e8574a');
  px(ctx, 8, 15, 16, 1, frame);
  px(ctx, 14, 16, 4, 1, '#c4cad2');
  // 영수증
  px(ctx, 22, 4, 3, 5, P.white);
  dot(ctx, 23, 5, '#b8c0ca');
  dot(ctx, 23, 7, '#b8c0ca');
}

function drawDesk(ctx: Ctx): void {
  // 상판
  px(ctx, 0, 9, S, 1, P.woodDeep);
  px(ctx, 0, 10, S, 8, '#e6cfa6');
  px(ctx, 0, 10, S, 1, '#f2e0bd');
  px(ctx, 0, 18, S, 1, P.woodDeep);
  // 앞판 (흰색 + 민트 띠)
  px(ctx, 0, 19, S, 10, '#eeece6');
  px(ctx, 0, 19, S, 1, '#ffffff');
  px(ctx, 0, 23, S, 2, '#8fd6b9');
  px(ctx, 0, 29, S, 2, '#a9b3b0');
  px(ctx, 0, 31, S, 1, '#6e7884');
  // 모니터
  px(ctx, 18, 0, 11, 9, '#3a3f49');
  px(ctx, 19, 1, 9, 6, '#5fa8d8');
  px(ctx, 20, 2, 4, 1, '#bfe3f7');
  px(ctx, 20, 4, 6, 1, '#bfe3f7');
  px(ctx, 22, 9, 3, 2, '#3a3f49');
  px(ctx, 20, 11, 7, 1, '#3a3f49');
  // 서류 더미
  px(ctx, 4, 10, 9, 6, '#c9cfd6');
  px(ctx, 3, 11, 9, 6, '#ffffff');
  px(ctx, 4, 12, 6, 1, '#b8c0ca');
  px(ctx, 4, 14, 5, 1, '#b8c0ca');
  px(ctx, 3, 16, 9, 1, '#d5dbe1');
  // 펜꽂이
  px(ctx, 14, 12, 3, 4, '#4f8fe0');
  dot(ctx, 14, 11, '#e8574a');
  dot(ctx, 16, 10, '#3a3f49');
  dot(ctx, 16, 11, '#3a3f49');
}

function drawCoffeeMachine(ctx: Ctx): void {
  drawCounterBase(ctx);
  // 스테인리스 몸체
  px(ctx, 5, 0, 22, 17, '#3a3f49');
  px(ctx, 6, 1, 20, 15, '#c0c7cf');
  px(ctx, 6, 1, 20, 1, '#e3e8ed');
  px(ctx, 6, 1, 1, 15, '#dde2e7');
  px(ctx, 25, 1, 1, 15, '#9aa2ac');
  // 조작판과 압력계
  px(ctx, 8, 3, 16, 4, '#3a3f49');
  px(ctx, 14, 3, 4, 4, P.white);
  dot(ctx, 16, 4, '#d9473b');
  dot(ctx, 15, 5, '#d9473b');
  px(ctx, 9, 4, 2, 2, '#7fe0b0');
  px(ctx, 21, 4, 2, 2, '#e8574a');
  px(ctx, 6, 7, 20, 1, '#c8453a');
  // 추출구와 컵
  for (const x of [9, 19]) {
    px(ctx, x, 8, 4, 2, '#2b2f37');
    px(ctx, x + 1, 10, 2, 1, '#2b2f37');
    px(ctx, x, 12, 4, 3, P.white);
    px(ctx, x + 1, 12, 2, 1, '#6b3f22');
    px(ctx, x + 4, 12, 1, 2, P.white);
  }
  px(ctx, 7, 15, 18, 1, '#6b7380');
}

// ---------- 실내: 가구 ----------

function drawTable(ctx: Ctx): void {
  const top = '#c98d55';
  px(ctx, 14, 18, 4, 8, '#7a4f2e');
  px(ctx, 11, 25, 10, 2, '#7a4f2e');
  ellipse(ctx, 3, 8, 26, 14, '#9b6436');
  ellipse(ctx, 3, 6, 26, 13, top);
  ellipse(ctx, 6, 7, 14, 6, '#dda56c');
  // 작은 꽃병
  px(ctx, 15, 10, 3, 3, '#7fb6d9');
  dot(ctx, 15, 10, '#a9d3ec');
  dot(ctx, 16, 9, '#3c7f38');
  dot(ctx, 16, 8, '#e8574a');
  dot(ctx, 15, 8, '#e8574a');
  dot(ctx, 17, 8, '#e8574a');
  dot(ctx, 16, 7, '#e8574a');
  outlineSilhouette(ctx, 0, 0, S, S, P.woodDeep);
  groundShadow(ctx, 4, 21, 24, 8);
}

function drawChair(ctx: Ctx): void {
  const wood = '#b97a45';
  const dark = '#8a5428';
  const cushion = '#c0583f';
  // 등받이
  px(ctx, 9, 4, 2, 14, dark);
  px(ctx, 21, 4, 2, 14, dark);
  plank(ctx, 9, 4, 14, 3, wood);
  plank(ctx, 9, 9, 14, 2, wood);
  // 방석
  px(ctx, 8, 14, 16, 8, wood);
  px(ctx, 9, 14, 14, 6, cushion);
  px(ctx, 9, 14, 14, 1, '#d8745a');
  px(ctx, 9, 19, 14, 1, darken(cushion, 0.15));
  px(ctx, 8, 21, 16, 1, dark);
  // 앞다리
  px(ctx, 9, 22, 2, 6, dark);
  px(ctx, 21, 22, 2, 6, dark);
  outlineSilhouette(ctx, 0, 0, S, S, P.woodDeep);
  groundShadow(ctx, 7, 24, 18, 6);
}

function drawBed(ctx: Ctx): void {
  const frame = '#9aa4b0';
  // 머리판
  px(ctx, 4, 1, 24, 5, frame);
  px(ctx, 4, 1, 24, 1, '#c9d1da');
  px(ctx, 6, 3, 20, 1, '#7d8794');
  // 시트
  px(ctx, 5, 6, 22, 21, '#f6f8fa');
  px(ctx, 5, 6, 1, 21, '#dfe6ec');
  px(ctx, 26, 6, 1, 21, '#dfe6ec');
  // 베개
  px(ctx, 8, 7, 16, 6, '#ffffff');
  px(ctx, 8, 7, 1, 6, '#e3e9ee');
  px(ctx, 23, 7, 1, 6, '#e3e9ee');
  px(ctx, 8, 12, 16, 1, '#d5dde5');
  // 이불
  px(ctx, 5, 15, 22, 12, '#9cc8e8');
  px(ctx, 5, 15, 22, 2, '#cfe5f5');
  px(ctx, 5, 17, 22, 1, '#7fb2d8');
  px(ctx, 5, 22, 22, 1, '#8bbde2');
  px(ctx, 5, 17, 1, 10, '#7fb2d8');
  px(ctx, 26, 17, 1, 10, '#7fb2d8');
  // 발판과 바퀴
  px(ctx, 4, 27, 24, 3, frame);
  px(ctx, 4, 27, 24, 1, '#c9d1da');
  px(ctx, 5, 30, 2, 1, '#3b3f4a');
  px(ctx, 25, 30, 2, 1, '#3b3f4a');
  outlineSilhouette(ctx, 0, 0, S, S, '#4b505b');
}

export const GOODS_COLORS = ['#e05a4f', '#f2c14e', '#4f8fe0', '#5cb85c', '#f08a3c', '#9b6bd6', '#f59ab0'];

/** 선반 한 칸에 크기와 색이 다른 상품을 빽빽이 채웁니다. */
function fillShelfRow(ctx: Ctx, rng: () => number, bottom: number, maxHeight: number): void {
  let x = 5;
  while (x < 27) {
    const width = Math.min(2 + randInt(rng, 3), 27 - x);
    const height = 3 + randInt(rng, maxHeight - 2);
    const color = pick(rng, GOODS_COLORS);
    const top = bottom - height + 1;
    px(ctx, x, top, width, height, color);
    px(ctx, x, top, width, 1, lighten(color, 0.3));
    if (height > 3) px(ctx, x, top + 2, width, 1, lighten(color, 0.55));
    x += width + (rng() < 0.25 ? 1 : 0);
  }
}

function drawShelf(ctx: Ctx): void {
  px(ctx, 3, 2, 26, 28, '#7d8794');
  px(ctx, 5, 4, 22, 24, '#d9dde3');
  px(ctx, 5, 4, 22, 1, '#c3c9d1');
  const rng = createRng(71);
  fillShelfRow(ctx, rng, 10, 6);
  fillShelfRow(ctx, rng, 18, 5);
  fillShelfRow(ctx, rng, 26, 5);
  for (const y of [11, 19, 27]) {
    px(ctx, 4, y, 24, 2, '#b3bbc6');
    px(ctx, 4, y, 24, 1, '#cdd3db');
  }
  px(ctx, 3, 2, 26, 1, '#9aa2ac');
  outlineSilhouette(ctx, 0, 0, S, S, P.outline);
  groundShadow(ctx, 3, 27, 26, 5);
}

function drawPlant(ctx: Ctx): void {
  const leaves: Array<[number, number, number, number]> = [
    [4, 9, 10, 7],
    [18, 9, 10, 7],
    [8, 3, 8, 11],
    [16, 3, 8, 11],
    [11, 1, 10, 13],
  ];
  leaves.forEach(([x, y, w, h], i) => leafClump(ctx, x, y, w, h, 20 + i));
  line(ctx, 16, 19, 16, 13, P.leafDark);
  line(ctx, 15, 19, 10, 14, P.leafDark);
  line(ctx, 17, 19, 22, 14, P.leafDark);
  // 화분
  px(ctx, 9, 19, 14, 3, '#d9804f');
  px(ctx, 9, 19, 14, 1, '#e89a68');
  px(ctx, 11, 19, 10, 1, '#5a3a22');
  for (let i = 0; i < 7; i++) {
    const inset = Math.floor(i / 3);
    px(ctx, 10 + inset, 22 + i, 12 - inset * 2, 1, '#c0663f');
    dot(ctx, 21 - inset, 22 + i, '#9c4f30');
  }
  outlineSilhouette(ctx, 0, 0, S, S, '#2e2a26');
  groundShadow(ctx, 7, 26, 18, 5);
}

function drawFridge(ctx: Ctx): void {
  px(ctx, 3, 1, 26, 30, '#3c4350');
  px(ctx, 4, 2, 24, 28, '#dfe5ec');
  // 윗부분 간판
  px(ctx, 4, 2, 24, 4, '#3d7fd1');
  px(ctx, 4, 2, 24, 1, '#6aa3e6');
  px(ctx, 8, 3, 9, 2, '#ffffff');
  px(ctx, 20, 3, 4, 2, '#f2c14e');
  // 유리문
  px(ctx, 5, 7, 22, 20, '#8a95a3');
  px(ctx, 6, 8, 20, 18, '#a6dbf0');
  const bottleColors = ['#e05a4f', '#f08a3c', '#5cb85c', '#4f8fe0', '#f2c14e', '#9b6bd6'];
  [12, 18, 24].forEach((bottom, row) => {
    for (let i = 0; i < 6; i++) {
      const x = 7 + i * 3;
      const color = bottleColors[(i + row * 2) % bottleColors.length];
      px(ctx, x, bottom - 3, 2, 4, color);
      dot(ctx, x, bottom - 4, '#3c4350');
      dot(ctx, x, bottom - 2, lighten(color, 0.4));
    }
    px(ctx, 6, bottom + 1, 20, 1, '#7fb4cc');
  });
  // 유리 반사광
  line(ctx, 8, 24, 15, 9, 'rgba(255, 255, 255, 0.45)');
  line(ctx, 11, 24, 18, 9, 'rgba(255, 255, 255, 0.25)');
  // 손잡이
  px(ctx, 23, 13, 2, 8, '#3c4350');
  px(ctx, 23, 14, 1, 6, '#c4cad2');
  // 통풍구
  px(ctx, 5, 27, 22, 3, '#b8c0ca');
  for (let x = 6; x < 26; x += 2) dot(ctx, x, 28, '#6b7380');
}

function drawWindowTile(ctx: Ctx): void {
  drawWall(ctx);
  px(ctx, 5, 3, 22, 19, '#6e4a30');
  px(ctx, 6, 4, 20, 17, '#f4ead8');
  px(ctx, 8, 6, 16, 13, '#a8dcf5');
  px(ctx, 8, 13, 16, 6, '#8ccdee');
  for (let i = 0; i < 4; i++) {
    dot(ctx, 10 + i, 10 - i, '#e3f6fd');
    dot(ctx, 18 + i, 17 - i, '#d0eefb');
  }
  px(ctx, 15, 6, 2, 13, '#f4ead8');
  px(ctx, 8, 12, 16, 1, '#f4ead8');
  // 커튼
  px(ctx, 8, 6, 2, 11, '#e39a8f');
  px(ctx, 22, 6, 2, 11, '#e39a8f');
  dot(ctx, 9, 6, '#f2b8ae');
  dot(ctx, 23, 6, '#f2b8ae');
  px(ctx, 7, 4, 18, 2, '#d77f74');
  for (let x = 8; x < 24; x += 3) dot(ctx, x, 6, '#d77f74');
  // 창턱
  px(ctx, 4, 21, 24, 3, '#6e4a30');
  px(ctx, 5, 21, 22, 2, '#e2d2b6');
}

/** 물체 타일 키와 그리는 함수입니다. */
export const OBJECT_TILE_DRAWERS = {
  'obj-tree': drawTree,
  'obj-bush': drawBush,
  'obj-fence': drawFence,
  'obj-bench': drawBench,
  'obj-lamp': drawLamp,
  'obj-counter': drawCounter,
  'obj-register': drawRegister,
  'obj-table': drawTable,
  'obj-chair': drawChair,
  'obj-bed': drawBed,
  'obj-shelf': drawShelf,
  'obj-plant': drawPlant,
  'obj-fridge': drawFridge,
  'obj-desk': drawDesk,
  'obj-coffee-machine': drawCoffeeMachine,
  'obj-window': drawWindowTile,
} satisfies Record<string, (ctx: Ctx) => void>;

// ---------- 특수 텍스처 ----------

/** 64x64 돌 분수대입니다. */
export function drawFountain(ctx: Ctx): void {
  const stone = '#d5cab6';
  const stoneDark = '#a99c85';
  const stoneDeep = '#857864';
  // 수반 앞면(두께)과 윗면 테두리
  ellipse(ctx, 2, 14, 60, 44, stoneDeep);
  ellipse(ctx, 2, 8, 60, 44, stone);
  paintEllipse(ctx, 2, 8, 60, 44, (_nx, ny) => (ny < -0.7 ? '#e8dfcf' : ny > 0.75 ? '#c4b8a1' : null));
  // 안쪽 벽과 물
  ellipse(ctx, 8, 13, 48, 34, stoneDark);
  ellipse(ctx, 8, 16, 48, 31, P.water);
  ellipse(ctx, 14, 22, 36, 22, P.waterDeep);
  ellipse(ctx, 16, 23, 32, 20, P.water);
  ellipse(ctx, 22, 27, 20, 12, P.waterLight);
  ellipse(ctx, 23, 28, 18, 10, P.water);
  // 테두리 돌 이음매
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    dot(ctx, Math.round(32 + Math.cos(angle) * 27), Math.round(30 + Math.sin(angle) * 19.5), stoneDark);
  }
  // 가운데 기둥과 위 그릇
  ellipse(ctx, 25, 32, 14, 6, stoneDark);
  px(ctx, 28, 18, 8, 17, stone);
  px(ctx, 34, 18, 2, 17, stoneDark);
  px(ctx, 28, 18, 1, 17, '#e8dfcf');
  outlinedEllipse(ctx, 18, 14, 28, 10, stone, stoneDeep);
  ellipse(ctx, 21, 15, 22, 6, '#6db7ec');
  ellipse(ctx, 24, 16, 10, 2, P.waterLight);
  // 물줄기와 물방울
  px(ctx, 31, 3, 2, 14, '#bfe8ff');
  px(ctx, 29, 2, 6, 2, P.waterShine);
  for (const [x, y] of [
    [27, 5],
    [36, 5],
    [25, 8],
    [38, 8],
    [24, 11],
    [39, 11],
  ]) {
    dot(ctx, x, y, '#bfe8ff');
  }
  px(ctx, 18, 21, 2, 10, 'rgba(191, 232, 255, 0.85)');
  px(ctx, 44, 21, 2, 10, 'rgba(191, 232, 255, 0.85)');
  for (const [x, y] of [
    [16, 31],
    [20, 32],
    [43, 32],
    [47, 31],
  ]) {
    dot(ctx, x, y, P.waterShine);
  }
  outlineSilhouette(ctx, 0, 0, 64, 64, '#5f554a');
  drawBehind(ctx, () => ellipse(ctx, 3, 18, 60, 45, P.shadow));
}

/** 16x16 말풍선 아이콘 ("…") 입니다. */
export function drawInteractBubble(ctx: Ctx): void {
  const outline = P.outline;
  px(ctx, 2, 0, 12, 12, outline);
  px(ctx, 1, 1, 14, 10, outline);
  px(ctx, 3, 1, 10, 10, '#ffffff');
  px(ctx, 2, 2, 12, 8, '#ffffff');
  px(ctx, 3, 9, 10, 1, '#e4dfea');
  // 꼬리
  px(ctx, 6, 11, 3, 1, '#ffffff');
  dot(ctx, 5, 12, outline);
  px(ctx, 6, 12, 2, 1, '#ffffff');
  dot(ctx, 8, 12, outline);
  dot(ctx, 5, 13, outline);
  dot(ctx, 6, 13, '#ffffff');
  dot(ctx, 7, 13, outline);
  px(ctx, 5, 14, 2, 1, outline);
  // 말줄임표
  for (const x of [4, 7, 10]) px(ctx, x, 5, 2, 2, outline);
}

/** 24x8 캐릭터 발밑 그림자입니다. 가장자리로 갈수록 옅어집니다. */
export function drawShadow(ctx: Ctx): void {
  ellipse(ctx, 0, 0, 24, 8, 'rgba(0, 0, 0, 0.16)');
  ellipse(ctx, 3, 1, 18, 6, 'rgba(0, 0, 0, 0.14)');
  ellipse(ctx, 6, 2, 12, 4, 'rgba(0, 0, 0, 0.1)');
}
