import Phaser from 'phaser';

// 픽셀 아트를 그릴 때 공통으로 쓰는 작은 도우미 함수 모음입니다.

export type Ctx = CanvasRenderingContext2D;

/** 정수 좌표로 사각형을 채웁니다. 모든 그림은 이 함수를 기본으로 그립니다. */
export function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function dot(ctx: Ctx, x: number, y: number, color: string): void {
  px(ctx, x, y, 1, 1, color);
}

/**
 * 타일 경계를 넘는 사각형을 반대편으로 감싸서 그립니다.
 * 이어 붙였을 때 이음새가 없는 반복 무늬를 만들 때 사용합니다.
 */
export function wrapRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  size: number,
): void {
  for (const dx of [0, -size]) {
    for (const dy of [0, -size]) {
      px(ctx, x + dx, y + dy, w, h, color);
    }
  }
}

/** 경계 상자(x, y, w, h) 안에 각진 픽셀 타원을 채웁니다. */
export function ellipse(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  const half = w / 2;
  for (let row = 0; row < h; row++) {
    const dy = (row + 0.5 - h / 2) / (h / 2);
    const span = half * Math.sqrt(Math.max(0, 1 - dy * dy));
    const x0 = Math.round(x + half - span);
    const x1 = Math.round(x + half + span);
    if (x1 > x0) px(ctx, x0, y + row, x1 - x0, 1, color);
  }
}

/** 테두리 색으로 한 번, 안쪽 색으로 한 번 그려 외곽선이 있는 타원을 만듭니다. */
export function outlinedEllipse(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string,
): void {
  ellipse(ctx, x, y, w, h, outline);
  ellipse(ctx, x + 1, y + 1, w - 2, h - 2, fill);
}

/**
 * 타원 안의 픽셀마다 colorAt으로 색을 정해 찍습니다. 빛 방향에 따른 명암을 줄 때 씁니다.
 * nx, ny는 중심 기준 -1~1 좌표이고, edge는 타원 가장자리 픽셀인지 여부입니다.
 */
export function paintEllipse(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  colorAt: (nx: number, ny: number, edge: boolean, ix: number, iy: number) => string | null,
): void {
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;
  const inside = (ix: number, iy: number) => {
    const dx = (ix + 0.5 - cx) / rx;
    const dy = (iy + 0.5 - cy) / ry;
    return dx * dx + dy * dy <= 1;
  };
  for (let iy = y; iy < y + h; iy++) {
    for (let ix = x; ix < x + w; ix++) {
      if (!inside(ix, iy)) continue;
      const edge = !inside(ix - 1, iy) || !inside(ix + 1, iy) || !inside(ix, iy - 1) || !inside(ix, iy + 1);
      const color = colorAt((ix + 0.5 - cx) / rx, (iy + 0.5 - cy) / ry, edge, ix, iy);
      if (color) dot(ctx, ix, iy, color);
    }
  }
}

/**
 * 영역 안에서 이미 그려진 모양의 바깥쪽 테두리를 1픽셀 외곽선으로 두릅니다.
 * 여러 조각을 겹쳐 그린 물체의 실루엣을 한 번에 정리할 때 씁니다.
 */
export function outlineSilhouette(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  const data = ctx.getImageData(x, y, w, h).data;
  const solid = (i: number, j: number) =>
    i >= 0 && j >= 0 && i < w && j < h && data[(j * w + i) * 4 + 3] >= 128;
  const targets: Array<[number, number]> = [];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (solid(i, j)) continue;
      if (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) targets.push([i, j]);
    }
  }
  for (const [i, j] of targets) dot(ctx, x + i, y + j, color);
}

/** 이미 그린 그림 뒤쪽에 그립니다. 그림자나 뒤에 놓인 줄기처럼 가려지는 부분에 씁니다. */
export function drawBehind(ctx: Ctx, draw: () => void): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  draw();
  ctx.restore();
}

/** 좌표마다 항상 같은 0~1 값을 돌려주는 해시입니다. 잎사귀 질감처럼 위치 기반 무늬에 씁니다. */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 두 점 사이를 1픽셀 선으로 잇습니다. (브레젠험 알고리즘) */
export function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string): void {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    dot(ctx, x, y, color);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

// ---------- 색 ----------

function parseHex(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function toHex(r: number, g: number, b: number): string {
  const channel = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/** 두 '#rrggbb' 색을 t 비율로 섞습니다. */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

export function darken(color: string, t: number): string {
  return mix(color, '#000000', t);
}

export function lighten(color: string, t: number): string {
  return mix(color, '#ffffff', t);
}

// ---------- 난수 ----------

/** 항상 같은 결과를 내는 작은 난수 생성기(mulberry32)입니다. 텍스처가 매번 똑같이 나오도록 씁니다. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, max: number): number {
  return Math.floor(rng() * max);
}

export function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[randInt(rng, items.length)];
}

/** 타일 전체에 1픽셀 점을 흩뿌립니다. 경계를 넘으면 반대편으로 감쌉니다. */
export function speckle(
  ctx: Ctx,
  rng: () => number,
  count: number,
  colors: readonly string[],
  size: number,
): void {
  for (let i = 0; i < count; i++) {
    dot(ctx, randInt(rng, size), randInt(rng, size), pick(rng, colors));
  }
}

// ---------- 텍스처 ----------

/**
 * 캔버스 텍스처를 만들고 draw로 그린 뒤 GPU에 반영합니다.
 * 같은 키가 이미 있으면 아무것도 하지 않고 null을 돌려줍니다.
 */
export function makeCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return null;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return null;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
  return texture;
}
