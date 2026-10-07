import Phaser from 'phaser';
import { CHARACTER_FRAME_COLUMNS, CHARACTER_IDS, DIRECTIONS, TILE_SIZE } from '../game/constants';
import type { CharacterId, Direction } from '../game/types';
import { PALETTE } from './palette';
import { darken, lighten, makeCanvasTexture, mix, px, type Ctx } from './pixel';

// 캐릭터 스프라이트 시트(3열 x 4행, 32x32 프레임)를 코드로 그립니다.
// 행은 DIRECTIONS 순서(아래, 왼쪽, 오른쪽, 위), 열은 걷기 A / 정지 / 걷기 B 입니다.
// 오른쪽 보기는 왼쪽 보기를 좌우로 뒤집어 그립니다.

const FRAME = TILE_SIZE;
const OUT = PALETTE.outline;
const SHADE = 'rgba(43, 33, 51, 0.14)';
const REFLECTIVE = '#e3e8ec';
const STETHOSCOPE = '#5a6270';
const STEEL = '#c9d1d9';
const GLASSES = '#3b3b48';

type HairStyle = 'short' | 'slick' | 'long' | 'bun' | 'ponytail' | 'curly';
type Outfit = 'tee' | 'polo' | 'scrubs' | 'hoodie' | 'safetyVest' | 'formalVest' | 'apron' | 'coat';
type Accessory = 'backpack' | 'bowtie' | 'stethoscope' | 'bag' | 'badge' | 'glasses';
type Step = 'a' | 'idle' | 'b';

interface CharacterLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  /** 셔츠·티셔츠 등 기본 상의 색입니다. */
  top: string;
  pants: string;
  shoes: string;
  outfit: Outfit;
  /** 조끼·앞치마·가운처럼 상의 위에 걸치는 옷 색입니다. */
  layer?: string;
  cap?: string;
  /** 가방·나비넥타이 같은 소품 색입니다. */
  accent?: string;
  accessories: readonly Accessory[];
}

const CHARACTER_LOOKS: Record<CharacterId, CharacterLook> = {
  // 모자와 배낭을 멘 젊은 여행자
  player: {
    skin: '#f1c193',
    hair: '#4a2f22',
    hairStyle: 'short',
    top: '#3f86c9',
    pants: '#3d4a6b',
    shoes: '#f2efe8',
    outfit: 'tee',
    cap: '#d9473b',
    accent: '#e08a2e',
    accessories: ['backpack'],
  },
  // 노란 안내 조끼와 모자를 쓴 마을 안내원
  guide: {
    skin: '#c98e5c',
    hair: '#2b2222',
    hairStyle: 'short',
    top: '#f4f4f0',
    pants: '#3b4f7a',
    shoes: '#5a3a28',
    outfit: 'safetyVest',
    layer: '#f5c33b',
    cap: '#f5c33b',
    accessories: [],
  },
  // 편한 차림의 동네 주민
  passerby: {
    skin: '#f7d6b8',
    hair: '#b5562b',
    hairStyle: 'long',
    top: '#e97a8a',
    pants: '#4f7dbf',
    shoes: '#f2efe8',
    outfit: 'tee',
    accessories: [],
  },
  // 갈색 앞치마를 두른 바리스타
  barista: {
    skin: '#e3a77b',
    hair: '#2a1d1d',
    hairStyle: 'bun',
    top: '#f5eedf',
    pants: '#3a3030',
    shoes: '#2e2626',
    outfit: 'apron',
    layer: '#7b4a2a',
    accessories: [],
  },
  // 후드티에 노트북 가방을 멘 카페 손님
  cafe_guest: {
    skin: '#8a5a3c',
    hair: '#1f1717',
    hairStyle: 'curly',
    top: '#7f9c6a',
    pants: '#4a4a55',
    shoes: '#d9d9d9',
    outfit: 'hoodie',
    accent: '#4a3a2e',
    accessories: ['bag'],
  },
  // 검은 조끼와 나비넥타이 차림의 웨이터
  waiter: {
    skin: '#f2cfae',
    hair: '#d9ad55',
    hairStyle: 'slick',
    top: '#fbfbf8',
    pants: '#2e2a33',
    shoes: '#1a161e',
    outfit: 'formalVest',
    layer: '#3a3540',
    accent: '#a3263a',
    accessories: ['bowtie'],
  },
  // 하늘색 의료 유니폼을 입은 접수 직원
  receptionist: {
    skin: '#f0c49a',
    hair: '#4b2c20',
    hairStyle: 'ponytail',
    top: '#8ec5e8',
    pants: '#8ec5e8',
    shoes: '#f4f4f4',
    outfit: 'scrubs',
    accent: '#e8574a',
    accessories: ['badge'],
  },
  // 흰 가운과 청진기, 안경을 쓴 의사
  doctor: {
    skin: '#e9bd91',
    hair: '#2a2a2e',
    hairStyle: 'short',
    top: '#5f8fd0',
    pants: '#3a3f4f',
    shoes: '#2b2b2b',
    outfit: 'coat',
    layer: '#f6f8fa',
    accessories: ['stethoscope', 'glasses'],
  },
  // 초록 유니폼과 모자를 쓴 편의점 직원
  clerk: {
    skin: '#b97a4c',
    hair: '#5a3a24',
    hairStyle: 'short',
    top: '#3fa064',
    pants: '#3a3f4f',
    shoes: '#2b2b2b',
    outfit: 'polo',
    cap: '#2f8a52',
    accessories: ['badge'],
  },
};

// ---------- 그리기 도구 ----------

/** 프레임 안 좌표(0~31)로 그리는 붓입니다. mirror면 좌우를 뒤집어 그립니다. */
interface Painter {
  rect(x: number, y: number, w: number, h: number, color: string): void;
}

function createPainter(ctx: Ctx, originX: number, originY: number, mirror: boolean): Painter {
  return {
    rect(x, y, w, h, color) {
      const drawX = mirror ? FRAME - x - w : x;
      px(ctx, originX + drawX, originY + y, w, h, color);
    },
  };
}

function has(look: CharacterLook, accessory: Accessory): boolean {
  return look.accessories.includes(accessory);
}

function layerColor(look: CharacterLook): string {
  return look.layer ?? look.top;
}

function accentColor(look: CharacterLook): string {
  return look.accent ?? darken(look.top, 0.3);
}

function hasShortSleeves(look: CharacterLook): boolean {
  return look.outfit === 'tee' || look.outfit === 'polo' || look.outfit === 'scrubs';
}

function sleeveColor(look: CharacterLook): string {
  return look.outfit === 'coat' ? layerColor(look) : look.top;
}

// ---------- 공통 몸 부위 ----------

function drawHeadShape(p: Painter, skin: string): void {
  p.rect(10, 4, 12, 12, OUT);
  p.rect(9, 5, 14, 10, OUT);
  p.rect(11, 5, 10, 10, skin);
  p.rect(10, 6, 12, 8, skin);
}

/** 앞/뒤 보기의 다리 한쪽입니다. lift만큼 발을 들어 올립니다. */
function drawLegFront(p: Painter, x: number, lift: number, look: CharacterLook): void {
  const bottom = 31 - lift;
  p.rect(x, 26, 6, bottom - 25, OUT);
  p.rect(x + 1, 26, 4, bottom - 28, look.pants);
  p.rect(x + 1, bottom - 2, 4, 2, look.shoes);
}

/** 앞/뒤 보기의 팔 한쪽입니다. extra만큼 팔을 앞으로 흔들어 길게 보입니다. */
function drawArmFront(p: Painter, x: number, extra: number, look: CharacterLook): void {
  p.rect(x, 16, 4, 9 + extra, OUT);
  if (hasShortSleeves(look)) {
    p.rect(x + 1, 17, 2, 3, sleeveColor(look));
    p.rect(x + 1, 20, 2, 4 + extra, look.skin);
  } else {
    p.rect(x + 1, 17, 2, 5 + extra, sleeveColor(look));
    p.rect(x + 1, 22 + extra, 2, 2, look.skin);
  }
}

/** 옆 보기의 다리입니다. 발끝이 왼쪽(앞)을 향합니다. far면 뒤쪽 다리라 어둡게 칠합니다. */
function drawLegSide(p: Painter, x: number, look: CharacterLook, far: boolean): void {
  p.rect(x, 26, 6, 6, OUT);
  p.rect(x - 1, 29, 2, 3, OUT);
  p.rect(x + 1, 26, 4, 3, far ? darken(look.pants, 0.18) : look.pants);
  p.rect(x, 29, 5, 2, far ? darken(look.shoes, 0.18) : look.shoes);
}

function drawArmSide(p: Painter, x: number, look: CharacterLook): void {
  p.rect(x, 16, 4, 9, OUT);
  if (hasShortSleeves(look)) {
    p.rect(x + 1, 17, 2, 3, sleeveColor(look));
    p.rect(x + 1, 20, 2, 4, look.skin);
  } else {
    p.rect(x + 1, 17, 2, 5, sleeveColor(look));
    p.rect(x + 1, 22, 2, 2, look.skin);
  }
}

// ---------- 머리카락과 모자 ----------

/** 머리 뒤에 가려지는 머리카락(올림머리, 곱슬 부피 등)입니다. */
function drawHairBehind(p: Painter, look: CharacterLook, view: 'front' | 'back' | 'side'): void {
  const hair = look.hair;
  if (look.hairStyle === 'bun') {
    const x = view === 'side' ? 17 : 13;
    p.rect(x, 1, 6, 4, OUT);
    p.rect(x + 1, 0, 4, 6, OUT);
    p.rect(x + 1, 1, 4, 4, hair);
    p.rect(x + 2, 1, 1, 1, lighten(hair, 0.3));
  }
  if (look.hairStyle === 'curly' && !look.cap) {
    p.rect(9, 2, 14, 8, OUT);
    p.rect(8, 3, 16, 6, OUT);
    p.rect(10, 3, 12, 6, hair);
    p.rect(9, 4, 14, 4, hair);
  }
  if (look.hairStyle === 'long' && view === 'side') {
    p.rect(16, 8, 8, 12, OUT);
    p.rect(17, 9, 6, 10, hair);
  }
  if (look.hairStyle === 'ponytail' && view === 'front') {
    p.rect(21, 6, 4, 8, OUT);
    p.rect(22, 7, 2, 6, hair);
  }
}

/** 앞 보기: 이마를 덮는 머리카락입니다. */
function drawHairFront(p: Painter, look: CharacterLook): void {
  const hair = look.hair;
  const shine = lighten(hair, 0.25);
  if (look.hairStyle === 'long') {
    p.rect(7, 7, 4, 11, OUT);
    p.rect(8, 7, 3, 10, hair);
    p.rect(21, 7, 4, 11, OUT);
    p.rect(21, 7, 3, 10, hair);
  }
  if (look.cap) {
    p.rect(10, 9, 1, 2, hair);
    p.rect(21, 9, 1, 2, hair);
    return;
  }
  p.rect(11, 5, 10, 3, hair);
  p.rect(10, 6, 12, 2, hair);
  p.rect(10, 8, 1, 3, hair);
  p.rect(21, 8, 1, 3, hair);
  if (look.hairStyle === 'slick') {
    p.rect(11, 8, 2, 1, hair);
    p.rect(16, 8, 5, 1, hair);
    p.rect(12, 5, 6, 1, shine);
  } else if (look.hairStyle === 'curly') {
    p.rect(11, 8, 10, 1, hair);
    for (let x = 11; x < 21; x += 3) p.rect(x, 6, 1, 1, darken(hair, 0.3));
    p.rect(13, 4, 3, 1, shine);
  } else {
    p.rect(11, 8, 4, 1, hair);
    p.rect(18, 8, 3, 1, hair);
    p.rect(13, 5, 4, 1, shine);
  }
}

/** 뒤 보기: 머리 전체를 덮는 머리카락입니다. */
function drawHairBack(p: Painter, look: CharacterLook): void {
  const hair = look.hair;
  const top = look.cap ? 9 : 5;
  p.rect(11, top, 10, 13 - top, hair);
  p.rect(10, Math.max(top, 6), 12, 13 - Math.max(top, 6), hair);
  if (!look.cap) p.rect(13, 6, 4, 1, lighten(hair, 0.25));
  if (look.hairStyle === 'long') {
    p.rect(9, 12, 14, 9, OUT);
    p.rect(10, 12, 12, 8, hair);
    p.rect(15, 14, 1, 5, darken(hair, 0.2));
  }
  if (look.hairStyle === 'ponytail') {
    p.rect(14, 11, 4, 9, OUT);
    p.rect(15, 12, 2, 7, hair);
    p.rect(15, 12, 2, 1, accentColor(look));
  }
}

/** 옆 보기: 정수리와 뒤통수를 덮는 머리카락입니다. */
function drawHairSide(p: Painter, look: CharacterLook): void {
  const hair = look.hair;
  if (look.cap) {
    p.rect(18, 9, 4, 3, hair);
    return;
  }
  p.rect(11, 5, 10, 3, hair);
  p.rect(10, 6, 12, 2, hair);
  p.rect(17, 8, 5, 5, hair);
  p.rect(10, 8, look.hairStyle === 'slick' ? 2 : 3, 1, hair);
  p.rect(13, 5, 4, 1, lighten(hair, 0.25));
  if (look.hairStyle === 'long') p.rect(17, 8, 5, 7, hair);
  if (look.hairStyle === 'curly') {
    for (let x = 12; x < 21; x += 3) p.rect(x, 6, 1, 1, darken(hair, 0.3));
  }
  if (look.hairStyle === 'ponytail') {
    p.rect(21, 7, 4, 8, OUT);
    p.rect(22, 8, 2, 6, hair);
    p.rect(21, 8, 1, 2, accentColor(look));
  }
}

function drawCap(p: Painter, look: CharacterLook, view: 'front' | 'back' | 'side'): void {
  const cap = look.cap;
  if (!cap) return;
  const shine = lighten(cap, 0.3);
  if (view === 'side') {
    p.rect(10, 2, 13, 7, OUT);
    p.rect(11, 3, 11, 5, cap);
    p.rect(13, 3, 5, 1, shine);
    p.rect(5, 7, 7, 3, OUT);
    p.rect(6, 8, 6, 1, darken(cap, 0.2));
    p.rect(10, 9, 3, 1, darken(look.skin, 0.18));
    return;
  }
  p.rect(10, 2, 12, 7, OUT);
  p.rect(9, 3, 14, 6, OUT);
  p.rect(11, 3, 10, 5, cap);
  p.rect(10, 4, 12, 4, cap);
  p.rect(13, 3, 4, 1, shine);
  if (view === 'front') {
    p.rect(15, 5, 2, 2, lighten(cap, 0.5));
    p.rect(10, 8, 12, 1, darken(cap, 0.25));
    p.rect(10, 9, 12, 1, darken(look.skin, 0.18));
  } else {
    p.rect(13, 7, 6, 1, darken(cap, 0.3));
  }
}

// ---------- 옷 ----------

function drawOutfitFront(p: Painter, look: CharacterLook): void {
  const top = look.top;
  const layer = layerColor(look);
  switch (look.outfit) {
    case 'tee':
      p.rect(14, 16, 4, 1, darken(top, 0.2));
      break;
    case 'polo':
      p.rect(13, 16, 2, 1, lighten(top, 0.45));
      p.rect(17, 16, 2, 1, lighten(top, 0.45));
      p.rect(15, 16, 2, 3, darken(top, 0.15));
      break;
    case 'scrubs':
      p.rect(14, 16, 4, 1, look.skin);
      p.rect(15, 17, 2, 1, look.skin);
      p.rect(12, 19, 3, 2, darken(top, 0.12));
      break;
    case 'hoodie':
      p.rect(11, 16, 10, 1, darken(top, 0.22));
      p.rect(14, 17, 1, 3, lighten(top, 0.5));
      p.rect(17, 17, 1, 3, lighten(top, 0.5));
      p.rect(13, 21, 6, 3, darken(top, 0.1));
      p.rect(13, 21, 6, 1, darken(top, 0.25));
      break;
    case 'safetyVest':
      p.rect(11, 16, 4, 9, layer);
      p.rect(17, 16, 4, 9, layer);
      p.rect(14, 16, 1, 9, darken(layer, 0.25));
      p.rect(17, 16, 1, 9, darken(layer, 0.25));
      p.rect(11, 21, 3, 1, REFLECTIVE);
      p.rect(18, 21, 3, 1, REFLECTIVE);
      break;
    case 'formalVest':
      p.rect(11, 16, 2, 2, layer);
      p.rect(19, 16, 2, 2, layer);
      p.rect(11, 18, 4, 7, layer);
      p.rect(17, 18, 4, 7, layer);
      p.rect(14, 21, 4, 4, layer);
      p.rect(15, 22, 2, 1, lighten(layer, 0.35));
      break;
    case 'apron':
      p.rect(12, 16, 1, 3, layer);
      p.rect(19, 16, 1, 3, layer);
      p.rect(12, 19, 8, 6, layer);
      p.rect(12, 19, 8, 1, lighten(layer, 0.15));
      p.rect(14, 22, 4, 2, darken(layer, 0.18));
      break;
    case 'coat':
      p.rect(11, 16, 3, 9, layer);
      p.rect(18, 16, 3, 9, layer);
      p.rect(14, 22, 4, 3, layer);
      p.rect(13, 16, 1, 6, darken(layer, 0.15));
      p.rect(18, 16, 1, 6, darken(layer, 0.15));
      p.rect(11, 22, 2, 1, darken(layer, 0.15));
      break;
  }
}

function drawOutfitBack(p: Painter, look: CharacterLook): void {
  const top = look.top;
  const layer = layerColor(look);
  switch (look.outfit) {
    case 'polo':
      p.rect(13, 16, 6, 1, lighten(top, 0.45));
      break;
    case 'hoodie':
      p.rect(12, 16, 8, 4, darken(top, 0.12));
      p.rect(12, 20, 8, 1, darken(top, 0.25));
      break;
    case 'safetyVest':
      p.rect(11, 16, 10, 9, layer);
      p.rect(11, 22, 10, 1, REFLECTIVE);
      // 등의 안내 표시 'i'
      p.rect(15, 17, 2, 1, '#2f4a7a');
      p.rect(15, 19, 2, 2, '#2f4a7a');
      break;
    case 'formalVest':
      p.rect(11, 16, 10, 9, layer);
      p.rect(13, 22, 6, 1, lighten(layer, 0.2));
      break;
    case 'apron':
      p.rect(12, 16, 1, 6, layer);
      p.rect(19, 16, 1, 6, layer);
      p.rect(11, 22, 10, 1, layer);
      p.rect(14, 22, 4, 2, layer);
      p.rect(15, 24, 2, 1, darken(layer, 0.2));
      break;
    case 'coat':
      p.rect(11, 16, 10, 9, layer);
      p.rect(15, 21, 2, 4, darken(layer, 0.1));
      break;
    default:
      break;
  }
}

function drawOutfitSide(p: Painter, look: CharacterLook): void {
  const top = look.top;
  const layer = layerColor(look);
  switch (look.outfit) {
    case 'polo':
      p.rect(13, 16, 3, 1, lighten(top, 0.45));
      break;
    case 'scrubs':
      p.rect(13, 16, 1, 1, look.skin);
      break;
    case 'hoodie':
      p.rect(19, 14, 4, 5, OUT);
      p.rect(19, 15, 3, 3, darken(top, 0.12));
      break;
    case 'safetyVest':
      p.rect(13, 16, 7, 9, layer);
      p.rect(13, 16, 1, 9, darken(layer, 0.25));
      p.rect(14, 21, 6, 1, REFLECTIVE);
      break;
    case 'formalVest':
      p.rect(14, 17, 6, 8, layer);
      break;
    case 'apron':
      p.rect(11, 18, 1, 8, OUT);
      p.rect(12, 18, 2, 7, layer);
      p.rect(19, 22, 2, 1, layer);
      p.rect(20, 23, 1, 2, layer);
      break;
    case 'coat':
      p.rect(13, 16, 7, 9, layer);
      p.rect(13, 16, 1, 5, top);
      break;
    default:
      break;
  }
}

/** 허리 아래로 내려오는 옷자락(가운, 앞치마)입니다. 다리 위에 겹칩니다. */
function drawOutfitSkirt(p: Painter, look: CharacterLook, view: 'front' | 'back' | 'side'): void {
  const layer = layerColor(look);
  if (look.outfit === 'coat') {
    if (view === 'side') {
      p.rect(11, 25, 11, 4, OUT);
      p.rect(12, 25, 9, 3, layer);
    } else {
      p.rect(10, 25, 12, 4, OUT);
      p.rect(11, 25, 10, 3, layer);
      p.rect(15, 25, 2, 3, view === 'front' ? look.pants : darken(layer, 0.12));
    }
  }
  if (look.outfit === 'apron') {
    if (view === 'front') {
      p.rect(11, 25, 10, 4, OUT);
      p.rect(12, 25, 8, 3, layer);
    } else if (view === 'side') {
      p.rect(11, 25, 4, 4, OUT);
      p.rect(12, 25, 2, 3, layer);
    }
  }
}

// ---------- 소품 ----------

function drawBackpackOnBack(p: Painter, look: CharacterLook): void {
  const pack = accentColor(look);
  p.rect(10, 15, 12, 11, OUT);
  p.rect(11, 16, 10, 9, pack);
  p.rect(11, 16, 10, 3, darken(pack, 0.15));
  p.rect(11, 19, 10, 1, darken(pack, 0.35));
  p.rect(13, 21, 6, 3, darken(pack, 0.1));
  p.rect(13, 21, 6, 1, darken(pack, 0.3));
  p.rect(15, 18, 2, 2, '#f2c14e');
}

function drawAccessoriesFront(p: Painter, look: CharacterLook): void {
  const accent = accentColor(look);
  if (has(look, 'backpack')) {
    p.rect(12, 16, 1, 7, darken(accent, 0.25));
    p.rect(19, 16, 1, 7, darken(accent, 0.25));
  }
  if (has(look, 'bowtie')) {
    p.rect(13, 16, 2, 2, accent);
    p.rect(17, 16, 2, 2, accent);
    p.rect(15, 16, 2, 2, lighten(accent, 0.2));
  }
  if (has(look, 'stethoscope')) {
    p.rect(12, 16, 1, 4, STETHOSCOPE);
    p.rect(19, 16, 1, 4, STETHOSCOPE);
    p.rect(13, 20, 1, 1, STETHOSCOPE);
    p.rect(18, 20, 1, 2, STETHOSCOPE);
    p.rect(18, 21, 2, 2, STEEL);
  }
  if (has(look, 'badge')) p.rect(17, 18, 2, 1, '#ffffff');
  if (has(look, 'bag')) {
    for (let i = 0; i < 8; i++) p.rect(19 - i, 16 + i, 1, 1, darken(accent, 0.2));
    p.rect(6, 21, 7, 6, OUT);
    p.rect(7, 22, 5, 4, accent);
    p.rect(7, 22, 5, 1, lighten(accent, 0.2));
    p.rect(9, 23, 1, 1, STEEL);
  }
}

function drawAccessoriesBack(p: Painter, look: CharacterLook): void {
  const accent = accentColor(look);
  if (has(look, 'stethoscope')) p.rect(12, 16, 8, 1, STETHOSCOPE);
  if (has(look, 'bag')) {
    for (let i = 0; i < 8; i++) p.rect(12 + i, 16 + i, 1, 1, darken(accent, 0.2));
    p.rect(19, 21, 7, 6, OUT);
    p.rect(20, 22, 5, 4, accent);
    p.rect(20, 22, 5, 1, lighten(accent, 0.2));
  }
}

function drawAccessoriesSideBehindArm(p: Painter, look: CharacterLook): void {
  const accent = accentColor(look);
  if (has(look, 'backpack')) {
    p.rect(19, 15, 6, 11, OUT);
    p.rect(20, 16, 4, 9, accent);
    p.rect(20, 16, 4, 2, darken(accent, 0.15));
    p.rect(20, 20, 4, 1, darken(accent, 0.3));
    p.rect(16, 16, 3, 1, darken(accent, 0.25));
  }
  if (has(look, 'bag')) {
    for (let i = 0; i < 6; i++) p.rect(19 - i, 16 + i, 1, 1, darken(accent, 0.2));
    p.rect(15, 21, 7, 6, OUT);
    p.rect(16, 22, 5, 4, accent);
    p.rect(16, 22, 5, 1, lighten(accent, 0.2));
  }
  if (has(look, 'bowtie')) p.rect(12, 16, 2, 2, accent);
  if (has(look, 'stethoscope')) {
    p.rect(13, 16, 1, 4, STETHOSCOPE);
    p.rect(13, 20, 2, 2, STEEL);
  }
  if (has(look, 'badge')) p.rect(14, 18, 2, 1, '#ffffff');
}

// ---------- 방향별 그리기 ----------

function drawFace(p: Painter, look: CharacterLook): void {
  const blush = mix(look.skin, '#ff7f7f', 0.35);
  p.rect(13, 10, 1, 2, OUT);
  p.rect(18, 10, 1, 2, OUT);
  p.rect(11, 12, 2, 1, blush);
  p.rect(19, 12, 2, 1, blush);
  p.rect(15, 13, 2, 1, darken(look.skin, 0.25));
  if (has(look, 'glasses')) {
    for (const x of [12, 17]) {
      p.rect(x, 9, 3, 1, GLASSES);
      p.rect(x, 12, 3, 1, GLASSES);
      p.rect(x, 10, 1, 2, GLASSES);
      p.rect(x + 2, 10, 1, 2, GLASSES);
    }
    p.rect(15, 10, 2, 1, GLASSES);
  }
}

function drawFaceSide(p: Painter, look: CharacterLook): void {
  p.rect(8, 10, 1, 2, OUT);
  p.rect(9, 10, 1, 2, look.skin);
  p.rect(11, 10, 1, 2, OUT);
  p.rect(11, 12, 2, 1, mix(look.skin, '#ff7f7f', 0.35));
  p.rect(10, 13, 1, 1, darken(look.skin, 0.25));
  p.rect(15, 10, 2, 2, darken(look.skin, 0.12));
  if (has(look, 'glasses')) {
    p.rect(10, 9, 3, 1, GLASSES);
    p.rect(10, 12, 3, 1, GLASSES);
    p.rect(10, 10, 1, 2, GLASSES);
    p.rect(12, 10, 1, 2, GLASSES);
    p.rect(13, 10, 3, 1, GLASSES);
  }
}

/** 앞(아래쪽을 보는) 모습과 뒤(위쪽을 보는) 모습입니다. */
function drawFrontOrBack(p: Painter, look: CharacterLook, step: Step, back: boolean): void {
  const view = back ? 'back' : 'front';
  const leftLift = step === 'a' ? 1 : 0;
  const rightLift = step === 'b' ? 1 : 0;

  drawHairBehind(p, look, view);
  drawLegFront(p, 10, leftLift, look);
  drawLegFront(p, 16, rightLift, look);

  p.rect(10, 15, 12, 11, OUT);
  p.rect(11, 16, 10, 9, look.top);
  p.rect(11, 25, 10, 1, look.pants);
  if (back) drawOutfitBack(p, look);
  else drawOutfitFront(p, look);
  p.rect(20, 16, 1, 9, SHADE);
  drawOutfitSkirt(p, look, view);
  if (back && has(look, 'backpack')) drawBackpackOnBack(p, look);

  // 다리와 반대쪽 팔이 앞으로 나갑니다.
  drawArmFront(p, 7, rightLift, look);
  drawArmFront(p, 21, leftLift, look);
  if (back) drawAccessoriesBack(p, look);
  else drawAccessoriesFront(p, look);

  drawHeadShape(p, look.skin);
  if (back) {
    drawHairBack(p, look);
  } else {
    drawFace(p, look);
    drawHairFront(p, look);
  }
  drawCap(p, look, view);
}

/** 왼쪽을 보는 옆모습입니다. 오른쪽은 이 그림을 뒤집어 씁니다. */
function drawSide(p: Painter, look: CharacterLook, step: Step): void {
  // a: 앞쪽 다리가 앞으로, b: 뒤쪽 다리가 앞으로
  if (step === 'idle') {
    drawLegSide(p, 14, look, false);
  } else {
    const nearX = step === 'a' ? 11 : 16;
    const farX = step === 'a' ? 16 : 11;
    drawLegSide(p, farX, look, true);
    drawLegSide(p, nearX, look, false);
  }
  drawHairBehind(p, look, 'side');

  p.rect(12, 15, 9, 11, OUT);
  p.rect(13, 16, 7, 9, look.top);
  p.rect(13, 25, 7, 1, look.pants);
  drawOutfitSide(p, look);
  p.rect(19, 16, 1, 9, SHADE);
  drawOutfitSkirt(p, look, 'side');
  drawAccessoriesSideBehindArm(p, look);

  const armShift = step === 'a' ? 2 : step === 'b' ? -2 : 0;
  drawArmSide(p, 15 + armShift, look);

  drawHeadShape(p, look.skin);
  drawFaceSide(p, look);
  drawHairSide(p, look);
  drawCap(p, look, 'side');
}

function drawCharacterFrame(
  ctx: Ctx,
  originX: number,
  originY: number,
  look: CharacterLook,
  direction: Direction,
  step: Step,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(originX, originY, FRAME, FRAME);
  ctx.clip();
  const painter = createPainter(ctx, originX, originY, direction === 'right');
  if (direction === 'down') drawFrontOrBack(painter, look, step, false);
  else if (direction === 'up') drawFrontOrBack(painter, look, step, true);
  else drawSide(painter, look, step);
  ctx.restore();
}

// ---------- 공개 함수 ----------

const STEPS: readonly Step[] = ['a', 'idle', 'b'];

export function characterTextureKey(id: CharacterId): string {
  return `char-${id}`;
}

/** 모든 캐릭터의 스프라이트 시트를 만들고 0~11번 프레임을 등록합니다. 이미 있으면 건너뜁니다. */
export function generateCharacterTextures(scene: Phaser.Scene): void {
  for (const id of CHARACTER_IDS) {
    const look = CHARACTER_LOOKS[id];
    const texture = makeCanvasTexture(
      scene,
      characterTextureKey(id),
      FRAME * CHARACTER_FRAME_COLUMNS,
      FRAME * DIRECTIONS.length,
      (ctx) => {
        DIRECTIONS.forEach((direction, row) => {
          STEPS.forEach((step, col) => drawCharacterFrame(ctx, col * FRAME, row * FRAME, look, direction, step));
        });
      },
    );
    if (!texture) continue;
    DIRECTIONS.forEach((_direction, row) => {
      for (let col = 0; col < CHARACTER_FRAME_COLUMNS; col++) {
        texture.add(row * CHARACTER_FRAME_COLUMNS + col, 0, col * FRAME, row * FRAME, FRAME, FRAME);
      }
    });
  }
}
