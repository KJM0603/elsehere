import { BUILDING_DOOR_OFFSET, BUILDING_SIZE_TILES, TILE_SIZE } from '../game/constants';
import type { PlaceId } from '../game/types';
import { GOODS_COLORS, leafClump } from './objects';
import { PALETTE as P } from './palette';
import { createRng, darken, dot, ellipse, lighten, line, outlinedEllipse, pick, px, randInt, type Ctx } from './pixel';
import { drawPixelText, drawShadowedText, measurePixelText, pixelTextHeight } from './pixelFont';

// 마을에 놓이는 건물 외관(정면)입니다. 위쪽 약 40%는 지붕, 아래는 벽과 출입문입니다.

export const BUILDING_WIDTH = BUILDING_SIZE_TILES.width * TILE_SIZE;
export const BUILDING_HEIGHT = BUILDING_SIZE_TILES.height * TILE_SIZE;

/** 출입문 타일의 왼쪽 위 픽셀 좌표입니다. 문은 이 32x32 칸 가운데에 그립니다. */
const DOOR_X = BUILDING_DOOR_OFFSET.x * TILE_SIZE;
const DOOR_Y = BUILDING_DOOR_OFFSET.y * TILE_SIZE;

const W = BUILDING_WIDTH;

// ---------- 공통 부품 ----------

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Icon {
  width: number;
  height: number;
  draw: (ctx: Ctx, x: number, y: number) => void;
}

interface SignStyle {
  outline: string;
  board: string;
  border: string;
  text: string;
  textShadow: string;
}

/** 외곽선, 판, 안쪽 테두리로 된 간판 판입니다. */
function drawSignboard(ctx: Ctx, box: Box, style: SignStyle): void {
  px(ctx, box.x, box.y, box.w, box.h, style.outline);
  px(ctx, box.x + 1, box.y + 1, box.w - 2, box.h - 2, style.board);
  px(ctx, box.x + 2, box.y + 2, box.w - 4, box.h - 4, style.border);
  px(ctx, box.x + 3, box.y + 3, box.w - 6, box.h - 6, style.board);
  px(ctx, box.x + 1, box.y + 1, box.w - 2, 1, lighten(style.board, 0.15));
}

/** 아이콘과 가게 이름을 간판 가운데에 나란히 놓습니다. */
function drawSignContent(ctx: Ctx, box: Box, text: string, style: SignStyle, icon: Icon, scale = 1): void {
  const gap = 4 * scale;
  const textWidth = measurePixelText(text, scale);
  const total = icon.width + gap + textWidth;
  const startX = box.x + Math.floor((box.w - total) / 2);
  icon.draw(ctx, startX, box.y + Math.floor((box.h - icon.height) / 2));
  const textY = box.y + Math.floor((box.h - pixelTextHeight(scale)) / 2);
  drawShadowedText(ctx, text, startX + icon.width + gap, textY, style.text, style.textShadow, scale);
}

interface WindowStyle {
  outline: string;
  frame: string;
  sill?: string;
  panes?: number;
  crossbar?: boolean;
}

/** 유리창: 위는 밝고 아래는 짙은 하늘빛 유리, 반사광, 창살, 창턱으로 이루어집니다. */
function drawWindow(ctx: Ctx, box: Box, style: WindowStyle): void {
  const { x, y, w, h } = box;
  px(ctx, x, y, w, h, style.outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, style.frame);
  const gx = x + 3;
  const gy = y + 3;
  const gw = w - 6;
  const gh = h - 6;
  px(ctx, gx, gy, gw, gh, P.glass);
  const split = Math.floor(gh * 0.55);
  px(ctx, gx, gy + split, gw, gh - split, P.glassDeep);
  glassShine(ctx, gx, gy, gw, gh);
  const panes = style.panes ?? 2;
  for (let i = 1; i < panes; i++) {
    px(ctx, gx + Math.round((gw * i) / panes) - 1, gy, 2, gh, style.frame);
  }
  if (style.crossbar) px(ctx, gx, gy + Math.floor(gh / 2) - 1, gw, 2, style.frame);
  if (style.sill) {
    px(ctx, x - 2, y + h, w + 4, 3, style.outline);
    px(ctx, x - 1, y + h, w + 2, 2, style.sill);
  }
}

/** 유리 왼쪽 위에 짧은 사선 반사광 두 줄을 긋습니다. */
function glassShine(ctx: Ctx, gx: number, gy: number, gw: number, gh: number): void {
  const length = Math.min(5, gw - 3, gh - 3);
  for (let i = 0; i < length; i++) {
    dot(ctx, gx + 1 + i, gy + length - i, P.glassShine);
    if (gw > 12) dot(ctx, gx + 4 + i, gy + length - i, P.glassShine);
  }
}

/** 위가 둥근 아치형 창입니다. */
function drawArchWindow(ctx: Ctx, box: Box, frame: string, outline: string): void {
  const { x, y, w, h } = box;
  ellipse(ctx, x, y, w, 12, outline);
  px(ctx, x, y + 6, w, h - 6, outline);
  ellipse(ctx, x + 1, y + 1, w - 2, 10, frame);
  px(ctx, x + 1, y + 6, w - 2, h - 7, frame);
  ellipse(ctx, x + 3, y + 3, w - 6, 8, P.glass);
  px(ctx, x + 3, y + 7, w - 6, h - 10, P.glass);
  const deepTop = y + Math.floor(h * 0.6);
  px(ctx, x + 3, deepTop, w - 6, y + h - 3 - deepTop, P.glassDeep);
  glassShine(ctx, x + 3, y + 6, w - 6, h - 9);
  px(ctx, x + Math.floor(w / 2) - 1, y + 3, 2, h - 6, frame);
  px(ctx, x + 3, y + 13, w - 6, 1, frame);
}

/** 문 아래 돌계단입니다. 문 칸 바닥 3줄을 차지합니다. */
function drawDoorStep(ctx: Ctx, color: string): void {
  px(ctx, DOOR_X + 1, DOOR_Y + 29, 30, 3, color);
  px(ctx, DOOR_X + 1, DOOR_Y + 29, 30, 1, lighten(color, 0.2));
  px(ctx, DOOR_X + 1, DOOR_Y + 31, 30, 1, darken(color, 0.2));
}

/** 건물 아래 기초 돌띠입니다. */
function drawFoundation(ctx: Ctx, color: string, seamEvery: number): void {
  const y = BUILDING_HEIGHT - 6;
  px(ctx, 2, y, W - 4, 6, color);
  px(ctx, 2, y, W - 4, 1, lighten(color, 0.18));
  px(ctx, 2, y + 5, W - 4, 1, darken(color, 0.25));
  for (let x = 2 + seamEvery; x < W - 2; x += seamEvery) px(ctx, x, y + 1, 1, 4, darken(color, 0.15));
}

/** 외곽선 있는 작은 화분 나무입니다. (14x26) */
function drawPottedShrub(ctx: Ctx, x: number, y: number, pot: string, seed: number): void {
  ellipse(ctx, x, y, 14, 15, P.leafOutline);
  leafClump(ctx, x + 1, y + 1, 12, 13, seed);
  px(ctx, x + 6, y + 14, 2, 2, P.woodDeep);
  px(ctx, x + 1, y + 15, 12, 3, P.outline);
  px(ctx, x + 2, y + 16, 10, 1, lighten(pot, 0.15));
  px(ctx, x + 2, y + 18, 10, 8, P.outline);
  px(ctx, x + 3, y + 18, 8, 7, pot);
  px(ctx, x + 9, y + 18, 2, 7, darken(pot, 0.15));
}

/**
 * 사다리꼴 지붕의 줄별 좌우 범위입니다. 위로 갈수록 좁아집니다.
 * paint는 각 줄을 채우는 함수이고, 그 전에 1픽셀 외곽선을 두릅니다.
 */
function drawSlopedRoof(
  ctx: Ctx,
  top: number,
  bottom: number,
  left: number,
  right: number,
  maxInset: number,
  outline: string,
  paint: (y: number, x0: number, x1: number) => void,
): void {
  const span = (y: number): [number, number] => {
    const inset = Math.round(((bottom - y) / (bottom - top)) * maxInset);
    return [left + inset, right - inset];
  };
  for (let y = top - 1; y <= bottom + 1; y++) {
    const [x0, x1] = span(Math.min(Math.max(y, top), bottom));
    px(ctx, x0 - 1, y, x1 - x0 + 3, 1, outline);
  }
  for (let y = top; y <= bottom; y++) {
    const [x0, x1] = span(y);
    paint(y, x0, x1);
  }
}

// ---------- 간판 아이콘 ----------

function coffeeCupIcon(color: string, coffee: string): Icon {
  return {
    width: 10,
    height: 9,
    draw: (ctx, x, y) => {
      dot(ctx, x + 2, y + 1, color);
      dot(ctx, x + 3, y, color);
      dot(ctx, x + 5, y + 1, color);
      dot(ctx, x + 6, y, color);
      px(ctx, x + 1, y + 3, 7, 5, color);
      px(ctx, x + 2, y + 3, 5, 1, coffee);
      px(ctx, x + 8, y + 4, 2, 1, color);
      dot(ctx, x + 9, y + 5, color);
      px(ctx, x + 8, y + 6, 2, 1, color);
      px(ctx, x, y + 8, 9, 1, color);
    },
  };
}

function forkKnifeIcon(color: string): Icon {
  return {
    width: 7,
    height: 9,
    draw: (ctx, x, y) => {
      // 포크
      px(ctx, x, y, 1, 3, color);
      px(ctx, x + 2, y, 1, 3, color);
      px(ctx, x, y + 3, 3, 1, color);
      px(ctx, x + 1, y + 4, 1, 5, color);
      // 나이프
      px(ctx, x + 5, y, 2, 5, color);
      px(ctx, x + 5, y + 5, 1, 4, color);
    },
  };
}

function redCrossIcon(color: string): Icon {
  return {
    width: 9,
    height: 9,
    draw: (ctx, x, y) => {
      px(ctx, x + 3, y, 3, 9, color);
      px(ctx, x, y + 3, 9, 3, color);
      px(ctx, x + 3, y, 3, 1, lighten(color, 0.25));
    },
  };
}

function shoppingBagIcon(outline: string, bag: string, stripe: string): Icon {
  return {
    width: 14,
    height: 14,
    draw: (ctx, x, y) => {
      px(ctx, x + 4, y, 6, 1, bag);
      px(ctx, x + 3, y + 1, 1, 3, bag);
      px(ctx, x + 10, y + 1, 1, 3, bag);
      px(ctx, x, y + 3, 14, 11, outline);
      px(ctx, x + 1, y + 4, 12, 9, bag);
      px(ctx, x + 1, y + 8, 12, 2, stripe);
    },
  };
}

// ---------- 써니 카페 ----------

function drawCafe(ctx: Ctx): void {
  const c = {
    roof: '#8b5a3c',
    roofDark: '#6f4630',
    roofLight: '#a4704d',
    roofOutline: '#4a2e1f',
    wall: '#f6e7c8',
    wallLine: '#e8d3ac',
    trim: '#7a4e31',
    trimDark: '#5a3824',
    outline: '#3a2416',
    awning: '#b5683a',
    cream: '#fbefd5',
  };

  // 지붕: 가운데로 모이는 갈색 기와
  drawSlopedRoof(ctx, 2, 57, 2, 189, 14, c.roofOutline, (y, x0, x1) => {
    const band = Math.floor((y - 2) / 7);
    const row = (y - 2) % 7;
    px(ctx, x0, y, x1 - x0 + 1, 1, row === 0 ? c.roofDark : row === 1 ? c.roofLight : c.roof);
    if (row === 0) return;
    const offset = band % 2 === 0 ? 0 : 6;
    for (let x = x0 + ((12 - ((x0 + offset) % 12)) % 12); x <= x1; x += 12) dot(ctx, x, y, c.roofDark);
  });
  px(ctx, 16, 2, 160, 3, c.roofDark);
  px(ctx, 16, 2, 160, 1, c.roofLight);
  // 다락 둥근 창
  outlinedEllipse(ctx, 87, 22, 18, 16, c.trim, c.outline);
  ellipse(ctx, 90, 25, 12, 10, P.glass);
  px(ctx, 95, 25, 2, 10, c.trim);
  px(ctx, 90, 29, 12, 2, c.trim);
  dot(ctx, 92, 26, P.glassShine);
  // 처마
  px(ctx, 0, 58, W, 4, c.trimDark);
  px(ctx, 0, 58, W, 1, c.trim);
  px(ctx, 0, 61, W, 1, c.outline);

  // 벽: 크림색 판자
  px(ctx, 3, 62, W - 6, 92, c.outline);
  px(ctx, 4, 62, W - 8, 92, c.wall);
  for (let y = 67; y < 154; y += 6) px(ctx, 4, y, W - 8, 1, c.wallLine);
  px(ctx, 4, 62, W - 8, 2, '#dcc6a0');
  px(ctx, 4, 62, 4, 92, c.trim);
  px(ctx, 4, 62, 1, 92, lighten(c.trim, 0.2));
  px(ctx, W - 8, 62, 4, 92, c.trim);
  px(ctx, W - 5, 62, 1, 92, darken(c.trim, 0.2));
  drawFoundation(ctx, '#a8977f', 16);

  // 간판
  const sign: SignStyle = { outline: c.outline, board: c.trimDark, border: '#7a5038', text: '#fff1d2', textShadow: c.outline };
  const signBox = { x: 46, y: 66, w: 100, h: 16 };
  drawSignboard(ctx, signBox, sign);
  drawSignContent(ctx, signBox, 'SUNNY CAFE', sign, coffeeCupIcon('#fff1d2', '#c8915a'));

  // 줄무늬 차양과 큰 창
  drawAwning(ctx, 12, 86, 9, 10, c.awning, c.cream, c.outline);
  drawWindow(ctx, { x: 16, y: 100, w: 64, h: 28 }, { outline: c.outline, frame: c.trim, sill: c.trimDark, panes: 3 });
  px(ctx, 17, 131, 62, 7, c.outline);
  px(ctx, 18, 132, 60, 5, c.trim);
  px(ctx, 18, 132, 60, 1, lighten(c.trim, 0.2));
  const flowerColors = ['#f59ab0', '#f2c14e', '#ffffff', '#e8574a'];
  for (let i = 0, x = 20; x < 76; i++, x += 5) {
    px(ctx, x, 129, 3, 2, P.leaf);
    dot(ctx, x + 1, 128, flowerColors[i % flowerColors.length]);
    dot(ctx, x, 129, flowerColors[(i + 1) % flowerColors.length]);
  }

  // 오른쪽 작은 창과 차양
  drawAwning(ctx, 138, 90, 5, 6, c.awning, c.cream, c.outline);
  drawWindow(ctx, { x: 142, y: 102, w: 32, h: 24 }, { outline: c.outline, frame: c.trim, sill: c.trimDark });

  // 메뉴 칠판과 화분
  px(ctx, 135, 150, 2, 4, c.trimDark);
  px(ctx, 144, 150, 2, 4, c.trimDark);
  px(ctx, 134, 134, 14, 17, c.outline);
  px(ctx, 135, 135, 12, 15, c.trim);
  px(ctx, 136, 136, 10, 13, '#2f3b33');
  px(ctx, 137, 138, 6, 1, '#e8ecef');
  px(ctx, 137, 141, 8, 1, '#c9d1d6');
  px(ctx, 137, 144, 5, 1, '#c9d1d6');
  dot(ctx, 144, 138, '#f2c14e');
  drawPottedShrub(ctx, 168, 128, '#c0663f', 31);

  // 문 위 작은 등
  px(ctx, 107, 116, 10, 2, c.trimDark);
  px(ctx, 108, 118, 8, 7, c.outline);
  px(ctx, 109, 118, 6, 6, '#ffe28a');
  px(ctx, 110, 119, 4, 3, '#fff6c9');

  // 출입문: 둥근 창이 있는 나무 문
  px(ctx, DOOR_X + 2, DOOR_Y, 28, 32, c.outline);
  px(ctx, DOOR_X + 3, DOOR_Y + 1, 26, 30, c.trim);
  px(ctx, DOOR_X + 5, DOOR_Y + 3, 22, 27, c.outline);
  px(ctx, DOOR_X + 6, DOOR_Y + 4, 20, 25, '#9a643c');
  px(ctx, DOOR_X + 6, DOOR_Y + 4, 20, 1, '#b07a4c');
  px(ctx, DOOR_X + 8, DOOR_Y + 18, 16, 8, '#7f4f2c');
  px(ctx, DOOR_X + 9, DOOR_Y + 19, 14, 6, '#a8714a');
  outlinedEllipse(ctx, DOOR_X + 10, DOOR_Y + 6, 12, 10, P.glass, c.outline);
  px(ctx, DOOR_X + 13, DOOR_Y + 8, 2, 1, P.glassShine);
  dot(ctx, DOOR_X + 12, DOOR_Y + 9, P.glassShine);
  px(ctx, DOOR_X + 22, DOOR_Y + 15, 2, 2, '#f2c14e');
  drawDoorStep(ctx, '#c2b39b');
}

/** 아래쪽이 물결 모양인 줄무늬 차양입니다. */
function drawAwning(
  ctx: Ctx,
  x: number,
  y: number,
  stripes: number,
  height: number,
  colorA: string,
  colorB: string,
  outline: string,
): void {
  const stripeWidth = 8;
  const width = stripes * stripeWidth;
  px(ctx, x - 1, y - 1, width + 2, height + 1, outline);
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 === 0 ? colorA : colorB;
    const shade = darken(color, 0.12);
    const sx = x + i * stripeWidth;
    px(ctx, sx, y, stripeWidth, height, color);
    px(ctx, sx, y, stripeWidth, 1, lighten(color, 0.2));
    px(ctx, sx, y + height - 2, stripeWidth, 2, shade);
    // 물결 끝단
    px(ctx, sx + 1, y + height, stripeWidth - 2, 1, shade);
    dot(ctx, sx, y + height, outline);
    dot(ctx, sx + stripeWidth - 1, y + height, outline);
    px(ctx, sx + 2, y + height + 1, stripeWidth - 4, 1, shade);
    dot(ctx, sx + 1, y + height + 1, outline);
    dot(ctx, sx + stripeWidth - 2, y + height + 1, outline);
    px(ctx, sx + 2, y + height + 2, stripeWidth - 4, 1, outline);
  }
}

// ---------- 올리브 키친 ----------

function drawRestaurant(ctx: Ctx): void {
  const c = {
    roof: '#c8573c',
    roofDark: '#9c3d2a',
    roofLight: '#e07656',
    roofOutline: '#6e2a1e',
    wall: '#ecc27e',
    beam: '#6b4126',
    beamDark: '#4a2c18',
    olive: '#6b8a3a',
    oliveDark: '#4f6b2e',
    oliveDeep: '#2f4019',
    gold: '#f5d77a',
    brick: '#a5503a',
    mortar: '#7a3426',
    outline: '#3a2116',
  };

  // 지붕: 둥근 테라코타 기와 (8px 기와가 줄마다 4px씩 어긋남)
  drawSlopedRoof(ctx, 8, 57, 1, 190, 8, c.roofOutline, (y, x0, x1) => {
    const band = Math.floor((y - 8) / 8);
    const row = (y - 8) % 8;
    const offset = band % 2 === 0 ? 0 : 4;
    for (let x = x0; x <= x1; x++) {
      const col = (x + offset) % 8;
      let color: string = c.roof;
      if (row === 7 || col === 0) color = c.roofDark;
      else if (col === 1 || col === 2) color = c.roofLight;
      else if (col === 7) color = darken(c.roof, 0.08);
      dot(ctx, x, y, color);
    }
  });
  px(ctx, 9, 8, 174, 3, '#8a3626');
  px(ctx, 9, 8, 174, 1, c.roofLight);

  // 굴뚝
  px(ctx, 146, 0, 20, 4, c.outline);
  px(ctx, 147, 1, 18, 2, '#5a2a1e');
  px(ctx, 148, 4, 16, 22, c.outline);
  px(ctx, 149, 4, 14, 21, c.brick);
  for (let course = 0, y = 7; y < 25; course++, y += 4) {
    px(ctx, 149, y, 14, 1, c.mortar);
    for (let x = 149 + (course % 2 === 0 ? 3 : 7); x < 163; x += 7) px(ctx, x, y - 3, 1, 3, c.mortar);
  }

  // 처마 들보와 서까래 끝
  px(ctx, 0, 58, W, 5, c.beam);
  px(ctx, 0, 58, W, 1, lighten(c.beam, 0.15));
  px(ctx, 0, 62, W, 1, c.beamDark);

  // 벽: 따뜻한 황토색 회벽과 모서리 돌
  px(ctx, 3, 63, W - 6, 91, c.outline);
  px(ctx, 4, 63, W - 8, 91, c.wall);
  const rng = createRng(83);
  for (let i = 0; i < 220; i++) {
    dot(ctx, 4 + randInt(rng, W - 8), 64 + randInt(rng, 89), pick(rng, ['#dcae66', '#f4d293']));
  }
  for (let x = 8; x < W - 8; x += 16) px(ctx, x, 63, 4, 3, c.beamDark);
  for (let i = 0, y = 67; y < 150; i++, y += 8) {
    const w = i % 2 === 0 ? 9 : 6;
    px(ctx, 4, y, w, 7, '#e8d6b4');
    px(ctx, 4, y + 7, w, 1, '#c9b08a');
    px(ctx, W - 4 - w, y, w, 7, '#e8d6b4');
    px(ctx, W - 4 - w, y + 7, w, 1, '#c9b08a');
  }
  drawFoundation(ctx, c.brick, 8);

  // 간판
  const sign: SignStyle = { outline: c.oliveDeep, board: c.oliveDark, border: c.olive, text: c.gold, textShadow: c.oliveDeep };
  const signBox = { x: 40, y: 67, w: 112, h: 16 };
  drawSignboard(ctx, signBox, sign);
  drawSignContent(ctx, signBox, 'OLIVE KITCHEN', sign, forkKnifeIcon(c.gold));
  for (const x of [44, 144]) {
    px(ctx, x, 74, 4, 1, '#9cb85a');
    dot(ctx, x + 1, 73, '#9cb85a');
    dot(ctx, x + 2, 75, '#9cb85a');
    dot(ctx, x + 3, 73, '#3a2a4a');
  }

  // 덧문이 달린 아치형 창과 제라늄 화분
  const windows = [
    { x: 18, y: 92, w: 22, h: 30 },
    { x: 58, y: 92, w: 22, h: 30 },
    { x: 144, y: 92, w: 22, h: 30 },
  ];
  for (const box of windows) {
    drawShutter(ctx, box.x - 7, box.y + 4, 6, box.h - 4, c.olive, c.oliveDark, c.oliveDeep);
    drawShutter(ctx, box.x + box.w + 1, box.y + 4, 6, box.h - 4, c.olive, c.oliveDark, c.oliveDeep);
    drawArchWindow(ctx, box, '#f4ead8', c.outline);
    px(ctx, box.x - 2, 122, box.w + 4, 6, c.outline);
    px(ctx, box.x - 1, 123, box.w + 2, 4, '#8a5a34');
    for (let fx = box.x; fx < box.x + box.w - 1; fx += 4) {
      px(ctx, fx, 120, 3, 2, P.leaf);
      dot(ctx, fx + 1, 119, '#e8574a');
      dot(ctx, fx, 120, '#d9473b');
    }
  }

  // 문 양옆 랜턴
  drawLantern(ctx, 89, 114, c.beamDark);
  drawLantern(ctx, 129, 114, c.beamDark);
  drawPottedShrub(ctx, 174, 128, '#c0663f', 41);

  // 출입문: 아치형 나무 문
  ellipse(ctx, DOOR_X + 2, DOOR_Y, 28, 14, c.outline);
  px(ctx, DOOR_X + 2, DOOR_Y + 7, 28, 25, c.outline);
  ellipse(ctx, DOOR_X + 3, DOOR_Y + 1, 26, 12, c.olive);
  px(ctx, DOOR_X + 3, DOOR_Y + 7, 26, 24, c.olive);
  ellipse(ctx, DOOR_X + 5, DOOR_Y + 3, 22, 12, c.outline);
  px(ctx, DOOR_X + 5, DOOR_Y + 9, 22, 21, c.outline);
  ellipse(ctx, DOOR_X + 6, DOOR_Y + 4, 20, 10, '#7a4a2c');
  px(ctx, DOOR_X + 6, DOOR_Y + 9, 20, 20, '#7a4a2c');
  for (let x = DOOR_X + 10; x < DOOR_X + 26; x += 5) px(ctx, x, DOOR_Y + 6, 1, 23, '#5e3820');
  ellipse(ctx, DOOR_X + 11, DOOR_Y + 6, 10, 6, P.glass);
  dot(ctx, DOOR_X + 13, DOOR_Y + 7, P.glassShine);
  px(ctx, DOOR_X + 6, DOOR_Y + 13, 6, 2, '#2a1d14');
  px(ctx, DOOR_X + 6, DOOR_Y + 23, 6, 2, '#2a1d14');
  px(ctx, DOOR_X + 21, DOOR_Y + 17, 2, 2, c.gold);
  drawDoorStep(ctx, '#c9b48e');
}

/** 가로 살이 있는 덧문 한 짝입니다. */
function drawShutter(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  slat: string,
  outline: string,
): void {
  px(ctx, x, y, w, h, outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, color);
  for (let sy = y + 3; sy < y + h - 2; sy += 3) px(ctx, x + 1, sy, w - 2, 1, slat);
}

/** 벽에 거는 따뜻한 빛의 랜턴입니다. (6x11) */
function drawLantern(ctx: Ctx, x: number, y: number, metal: string): void {
  ellipse(ctx, x - 4, y - 2, 14, 15, 'rgba(255, 210, 122, 0.3)');
  px(ctx, x + 2, y - 2, 2, 2, metal);
  px(ctx, x - 1, y, 8, 2, '#2a1d14');
  px(ctx, x, y + 2, 6, 8, '#2a1d14');
  px(ctx, x + 1, y + 3, 4, 5, '#ffd27a');
  px(ctx, x + 2, y + 4, 2, 3, '#fff1c0');
  px(ctx, x + 1, y + 10, 4, 1, '#2a1d14');
}

// ---------- 그린 병원 ----------

function drawHospital(ctx: Ctx): void {
  const c = {
    wall: '#f4f7f6',
    mint: '#8fd6b9',
    mintDark: '#4fb08a',
    mintDeep: '#2f7f62',
    roof: '#cdd5d3',
    parapet: '#eef2f1',
    outline: '#3c4a48',
    red: '#e04848',
  };

  // 평평한 옥상
  px(ctx, 2, 12, W - 4, 46, c.outline);
  px(ctx, 3, 13, W - 6, 44, c.parapet);
  px(ctx, 7, 17, W - 14, 36, c.roof);
  px(ctx, 7, 17, W - 14, 2, darken(c.roof, 0.1));
  px(ctx, 7, 17, 2, 36, darken(c.roof, 0.1));
  const rng = createRng(97);
  for (let i = 0; i < 160; i++) {
    dot(ctx, 9 + randInt(rng, W - 18), 19 + randInt(rng, 33), pick(rng, ['#bcc5c3', '#dde3e1']));
  }

  // 옥상 계단실
  px(ctx, 18, 4, 34, 27, c.outline);
  px(ctx, 19, 5, 32, 7, '#f2f5f4');
  px(ctx, 19, 12, 32, 1, c.outline);
  px(ctx, 19, 13, 32, 17, '#dfe6e4');
  px(ctx, 30, 18, 10, 12, c.outline);
  px(ctx, 31, 19, 8, 11, '#8fa09c');
  dot(ctx, 37, 24, '#e8ecef');

  // 실외기
  px(ctx, 140, 22, 32, 24, c.outline);
  px(ctx, 141, 23, 30, 22, '#c9d0d6');
  px(ctx, 141, 23, 30, 1, '#e4e9ed');
  outlinedEllipse(ctx, 145, 26, 16, 16, '#7d8794', c.outline);
  px(ctx, 152, 27, 2, 14, '#5a636e');
  px(ctx, 146, 33, 14, 2, '#5a636e');
  px(ctx, 151, 32, 4, 4, '#3c4350');
  for (let y = 26; y < 42; y += 3) px(ctx, 164, y, 5, 1, '#8a939c');

  // 옥상 위 빨간 십자 표지판
  px(ctx, 86, 26, 2, 8, c.outline);
  px(ctx, 104, 26, 2, 8, c.outline);
  px(ctx, 82, 0, 28, 27, c.outline);
  px(ctx, 83, 1, 26, 25, '#ffffff');
  px(ctx, 84, 2, 24, 23, c.mint);
  px(ctx, 85, 3, 22, 21, '#ffffff');
  px(ctx, 92, 6, 8, 16, c.red);
  px(ctx, 88, 10, 16, 8, c.red);
  px(ctx, 92, 6, 8, 1, lighten(c.red, 0.25));
  px(ctx, 88, 10, 4, 1, lighten(c.red, 0.25));
  px(ctx, 100, 10, 4, 1, lighten(c.red, 0.25));

  // 민트색 처마 띠
  px(ctx, 2, 57, W - 4, 7, c.outline);
  px(ctx, 3, 58, W - 6, 5, c.mint);
  px(ctx, 3, 58, W - 6, 1, lighten(c.mint, 0.3));
  px(ctx, 3, 62, W - 6, 1, c.mintDark);

  // 흰 벽과 아래 민트 타일
  px(ctx, 3, 64, W - 6, 90, c.outline);
  px(ctx, 4, 64, W - 8, 90, c.wall);
  px(ctx, 4, 64, W - 8, 2, '#dde6e4');
  px(ctx, 4, 129, W - 8, 1, c.mintDark);
  px(ctx, 4, 130, W - 8, 24, '#d8efe5');
  for (let x = 4; x < W - 4; x += 8) px(ctx, x, 130, 1, 24, '#bfe0d2');
  for (let y = 138; y < 154; y += 8) px(ctx, 4, y, W - 8, 1, '#bfe0d2');
  drawFoundation(ctx, '#b9c2c1', 24);

  // 간판
  const sign: SignStyle = { outline: c.mintDeep, board: '#ffffff', border: c.mint, text: '#2f8f65', textShadow: '#bfe6d4' };
  const signBox = { x: 44, y: 68, w: 104, h: 16 };
  drawSignboard(ctx, signBox, sign);
  drawSignContent(ctx, signBox, 'GREEN CLINIC', sign, redCrossIcon(c.red));

  // 창문
  const windowStyle: WindowStyle = { outline: c.outline, frame: '#ffffff', sill: c.mint, crossbar: true };
  drawWindow(ctx, { x: 14, y: 92, w: 30, h: 28 }, windowStyle);
  drawWindow(ctx, { x: 54, y: 92, w: 30, h: 28 }, windowStyle);
  drawWindow(ctx, { x: 140, y: 92, w: 36, h: 28 }, windowStyle);

  // 화단
  drawPottedShrub(ctx, 68, 128, '#f4f7f6', 51);
  drawPottedShrub(ctx, 142, 128, '#f4f7f6', 52);

  // 출입문 차양
  px(ctx, 88, 118, 48, 6, c.outline);
  px(ctx, 89, 119, 46, 4, c.mint);
  px(ctx, 89, 119, 46, 1, lighten(c.mint, 0.3));
  px(ctx, 90, 124, 44, 2, 'rgba(47, 127, 98, 0.25)');
  px(ctx, 110, 120, 4, 2, c.red);
  px(ctx, 111, 119, 2, 4, c.red);

  // 출입문: 민트 테두리 유리 양문
  px(ctx, DOOR_X + 2, DOOR_Y, 28, 32, c.outline);
  px(ctx, DOOR_X + 3, DOOR_Y + 1, 26, 30, c.mintDark);
  for (const gx of [DOOR_X + 5, DOOR_X + 17]) {
    px(ctx, gx, DOOR_Y + 3, 10, 26, P.glass);
    px(ctx, gx, DOOR_Y + 17, 10, 12, P.glassDeep);
    glassShine(ctx, gx, DOOR_Y + 3, 10, 12);
  }
  px(ctx, DOOR_X + 15, DOOR_Y + 3, 2, 26, c.mintDeep);
  px(ctx, DOOR_X + 13, DOOR_Y + 13, 1, 7, '#e8ecef');
  px(ctx, DOOR_X + 18, DOOR_Y + 13, 1, 7, '#e8ecef');
  drawDoorStep(ctx, '#c9d2d0');
}

// ---------- 퀵 마트 ----------

function drawStore(ctx: Ctx): void {
  const c = {
    roof: '#7d848f',
    parapet: '#c9ced6',
    blue: '#2f6fcf',
    blueDark: '#1f4f9c',
    blueLight: '#5b93e6',
    green: '#3fbf6f',
    greenDark: '#2a8f50',
    pillar: '#e9edf2',
    metal: '#5b6470',
    outline: '#26303d',
    yellow: '#ffd84a',
  };

  // 평평한 옥상과 실외기
  px(ctx, 1, 10, W - 2, 41, c.outline);
  px(ctx, 2, 11, W - 4, 39, c.parapet);
  px(ctx, 6, 15, W - 12, 33, c.roof);
  px(ctx, 6, 15, W - 12, 2, darken(c.roof, 0.12));
  const rng = createRng(109);
  for (let i = 0; i < 140; i++) {
    dot(ctx, 8 + randInt(rng, W - 16), 17 + randInt(rng, 30), pick(rng, ['#727984', '#8a919b']));
  }
  drawRoofUnit(ctx, 24, 20, c.outline);
  drawRoofUnit(ctx, 146, 18, c.outline);
  px(ctx, 96, 22, 8, 12, c.outline);
  px(ctx, 97, 23, 6, 10, '#a9b0b9');
  px(ctx, 95, 22, 10, 2, c.outline);

  // 파란 간판 띠
  px(ctx, 0, 50, W, 28, c.outline);
  px(ctx, 1, 51, W - 2, 26, c.blue);
  px(ctx, 1, 51, W - 2, 2, c.blueLight);
  px(ctx, 1, 75, W - 2, 2, c.blueDark);
  const name = 'QUICK MART';
  const scale = 2;
  const bag = shoppingBagIcon(c.blueDark, '#ffffff', c.green);
  const badgeSize = 20;
  const textWidth = measurePixelText(name, scale);
  const total = bag.width + 6 + textWidth + 6 + badgeSize;
  const startX = Math.floor((W - total) / 2);
  bag.draw(ctx, startX, 57);
  drawShadowedText(ctx, name, startX + bag.width + 6, 57, '#ffffff', c.blueDark, scale);
  const badgeX = startX + bag.width + 6 + textWidth + 6;
  outlinedEllipse(ctx, badgeX, 54, badgeSize, badgeSize, c.yellow, c.outline);
  drawPixelText(ctx, '24', badgeX + Math.floor((badgeSize - measurePixelText('24')) / 2), 54 + 7, c.blueDark);

  // 초록 띠
  px(ctx, 0, 78, W, 4, c.green);
  px(ctx, 0, 78, W, 1, lighten(c.green, 0.3));
  px(ctx, 0, 81, W, 1, c.greenDark);

  // 유리 진열창 정면
  px(ctx, 1, 82, W - 2, 72, c.outline);
  px(ctx, 2, 82, W - 4, 72, c.pillar);
  px(ctx, 2, 82, W - 4, 2, '#cdd3db');
  drawStoreWindow(ctx, { x: 8, y: 86, w: 82, h: 60 }, c.outline, c.metal, 5);
  drawStoreWindow(ctx, { x: 134, y: 86, w: 50, h: 60 }, c.outline, c.metal, 6);
  drawTagSign(ctx, 16, 92, 'SALE', c.yellow, '#d9473b', c.outline);
  drawTagSign(ctx, 142, 92, 'OPEN', c.green, '#ffffff', c.outline);
  px(ctx, 2, 148, W - 4, 6, '#cfd5dc');
  px(ctx, 2, 148, W - 4, 1, '#ffffff');
  drawFoundation(ctx, '#9aa1ab', 32);

  // 출입문: 초록 테두리 자동 유리문
  px(ctx, DOOR_X + 1, DOOR_Y - 2, 30, 34, c.outline);
  px(ctx, DOOR_X + 2, DOOR_Y - 1, 28, 32, c.green);
  px(ctx, DOOR_X + 2, DOOR_Y - 1, 28, 1, lighten(c.green, 0.3));
  px(ctx, DOOR_X + 12, DOOR_Y, 8, 1, c.outline);
  for (const gx of [DOOR_X + 4, DOOR_X + 17]) {
    px(ctx, gx, DOOR_Y + 2, 11, 27, '#bfe3f2');
    px(ctx, gx, DOOR_Y + 18, 11, 11, P.glassDeep);
    glassShine(ctx, gx, DOOR_Y + 2, 11, 12);
  }
  px(ctx, DOOR_X + 15, DOOR_Y + 2, 2, 27, c.metal);
  px(ctx, DOOR_X + 13, DOOR_Y + 12, 1, 6, c.metal);
  px(ctx, DOOR_X + 18, DOOR_Y + 12, 1, 6, c.metal);
  drawDoorStep(ctx, '#cfd5dc');
}

/** 옥상 실외기 (24x16) 입니다. */
function drawRoofUnit(ctx: Ctx, x: number, y: number, outline: string): void {
  px(ctx, x, y, 24, 16, outline);
  px(ctx, x + 1, y + 1, 22, 14, '#c9d0d6');
  px(ctx, x + 1, y + 1, 22, 1, '#e4e9ed');
  outlinedEllipse(ctx, x + 3, y + 3, 11, 11, '#7d8794', outline);
  px(ctx, x + 8, y + 4, 1, 9, '#5a636e');
  px(ctx, x + 4, y + 8, 9, 1, '#5a636e');
  for (let vy = y + 4; vy < y + 13; vy += 3) px(ctx, x + 16, vy, 5, 1, '#8a939c');
}

/** 안쪽 진열대가 비쳐 보이는 큰 유리창입니다. */
function drawStoreWindow(ctx: Ctx, box: Box, outline: string, metal: string, seed: number): void {
  const { x, y, w, h } = box;
  px(ctx, x, y, w, h, outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, metal);
  const gx = x + 3;
  const gy = y + 3;
  const gw = w - 6;
  const gh = h - 6;
  px(ctx, gx, gy, gw, gh, '#d6edf6');
  px(ctx, gx, gy + gh - 8, gw, 8, '#c4d3db');
  // 진열대와 상품
  const rng = createRng(seed);
  for (let sx = gx + 3; sx + 14 <= gx + gw - 2; sx += 19) {
    px(ctx, sx, gy + 14, 14, gh - 20, '#8a96a3');
    for (let row = 0; row < 3; row++) {
      const shelfY = gy + 16 + row * 10;
      px(ctx, sx + 1, shelfY + 6, 12, 1, '#6b7684');
      for (let ix = sx + 1; ix < sx + 13; ix += 3) {
        px(ctx, ix, shelfY + 2 + randInt(rng, 2), 2, 4, pick(rng, GOODS_COLORS));
      }
    }
  }
  // 유리 색감과 반사광
  px(ctx, gx, gy, gw, gh, 'rgba(110, 185, 230, 0.3)');
  line(ctx, gx + 2, gy + 16, gx + 17, gy + 1, 'rgba(255, 255, 255, 0.6)');
  line(ctx, gx + 6, gy + 16, gx + 21, gy + 1, 'rgba(255, 255, 255, 0.35)');
  px(ctx, x + Math.floor(w / 2) - 1, y + 1, 2, h - 2, metal);
}

/** 유리창에 붙인 작은 글자 안내판입니다. */
function drawTagSign(ctx: Ctx, x: number, y: number, text: string, board: string, color: string, outline: string): void {
  const width = measurePixelText(text) + 6;
  px(ctx, x, y, width, 11, outline);
  px(ctx, x + 1, y + 1, width - 2, 9, board);
  drawPixelText(ctx, text, x + 3, y + 2, color);
}

/** 장소별 건물 외관을 그리는 함수입니다. */
export const BUILDING_DRAWERS: Record<PlaceId, (ctx: Ctx) => void> = {
  cafe: drawCafe,
  restaurant: drawRestaurant,
  hospital: drawHospital,
  store: drawStore,
};
