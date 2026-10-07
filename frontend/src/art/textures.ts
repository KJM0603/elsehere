import Phaser from 'phaser';
import {
  CHARACTER_IDS,
  PLACE_IDS,
  SPECIAL_TEXTURE_KEYS,
  TILE_SIZE,
  TILE_TEXTURE_KEYS,
} from '../game/constants';
import type { PlaceId } from '../game/types';
import { BUILDING_DRAWERS, BUILDING_HEIGHT, BUILDING_WIDTH } from './buildings';
import { characterTextureKey, generateCharacterTextures } from './characters';
import { OBJECT_TILE_DRAWERS, drawFountain, drawInteractBubble, drawShadow } from './objects';
import { makeCanvasTexture, type Ctx } from './pixel';
import { GROUND_TILE_DRAWERS } from './tiles';

// 외부 이미지 없이 게임에 필요한 모든 텍스처를 코드로 만듭니다.

type TileTextureKey = (typeof TILE_TEXTURE_KEYS)[number];

/** 계약에 있는 모든 타일 키를 빠짐없이 그리는지 타입으로 확인합니다. */
const TILE_DRAWERS: Record<TileTextureKey, (ctx: Ctx) => void> = {
  ...GROUND_TILE_DRAWERS,
  ...OBJECT_TILE_DRAWERS,
};

export function buildingTextureKey(placeId: PlaceId): string {
  return `building-${placeId}`;
}

/** 모든 텍스처를 만듭니다. 이미 있는 키는 건너뛰므로 여러 번 불러도 안전합니다. */
export function generateAllTextures(scene: Phaser.Scene): void {
  for (const key of TILE_TEXTURE_KEYS) {
    makeCanvasTexture(scene, key, TILE_SIZE, TILE_SIZE, TILE_DRAWERS[key]);
  }

  makeCanvasTexture(scene, SPECIAL_TEXTURE_KEYS.fountain, TILE_SIZE * 2, TILE_SIZE * 2, drawFountain);
  makeCanvasTexture(scene, SPECIAL_TEXTURE_KEYS.interactBubble, 16, 16, drawInteractBubble);
  makeCanvasTexture(scene, SPECIAL_TEXTURE_KEYS.shadow, 24, 8, drawShadow);

  for (const placeId of PLACE_IDS) {
    makeCanvasTexture(scene, buildingTextureKey(placeId), BUILDING_WIDTH, BUILDING_HEIGHT, BUILDING_DRAWERS[placeId]);
  }

  generateCharacterTextures(scene);

  if (import.meta.env.DEV) warnMissingTextures(scene);
}

/** 개발 중에 빠진 텍스처가 있으면 콘솔에 알려 줍니다. */
function warnMissingTextures(scene: Phaser.Scene): void {
  const expected = [
    ...TILE_TEXTURE_KEYS,
    ...Object.values(SPECIAL_TEXTURE_KEYS),
    ...PLACE_IDS.map(buildingTextureKey),
    ...CHARACTER_IDS.map(characterTextureKey),
  ];
  const missing = expected.filter((key) => !scene.textures.exists(key));
  if (missing.length > 0) console.warn('[art] 만들어지지 않은 텍스처가 있어요:', missing);
}
