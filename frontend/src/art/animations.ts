import Phaser from 'phaser';
import { CHARACTER_FRAME_COLUMNS, CHARACTER_IDS, DIRECTIONS } from '../game/constants';
import type { CharacterId, Direction } from '../game/types';
import { characterTextureKey } from './characters';

/** 걷기 애니메이션 키입니다. 예: 'char-player-walk-down' */
export function walkAnimationKey(id: CharacterId, direction: Direction): string {
  return `${characterTextureKey(id)}-walk-${direction}`;
}

/** 정지 자세 프레임 번호입니다. (각 방향 행의 가운데 열) */
export function idleFrame(direction: Direction): number {
  return DIRECTIONS.indexOf(direction) * CHARACTER_FRAME_COLUMNS + 1;
}

/** 모든 캐릭터의 방향별 걷기 애니메이션을 만듭니다. 이미 있으면 건너뜁니다. */
export function createCharacterAnimations(scene: Phaser.Scene): void {
  for (const id of CHARACTER_IDS) {
    const textureKey = characterTextureKey(id);
    if (!scene.textures.exists(textureKey)) continue;
    DIRECTIONS.forEach((direction, row) => {
      const key = walkAnimationKey(id, direction);
      if (scene.anims.exists(key)) return;
      const base = row * CHARACTER_FRAME_COLUMNS;
      scene.anims.create({
        key,
        // 걷기 A → 정지 → 걷기 B → 정지 순서로 반복합니다.
        frames: [0, 1, 2, 1].map((col) => ({ key: textureKey, frame: base + col })),
        frameRate: 8,
        repeat: -1,
      });
    });
  }
}
