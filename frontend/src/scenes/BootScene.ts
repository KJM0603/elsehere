import Phaser from 'phaser';
import { createCharacterAnimations } from '../art/animations';
import { generateAllTextures } from '../art/textures';
import { validateContent } from '../content/validate';
import { SCENE_KEYS } from '../game/constants';

/** 외부 이미지 없이 모든 텍스처와 애니메이션을 코드로 만든 뒤 마을로 이동합니다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.boot);
  }

  create(): void {
    // 개발 중에는 지도, NPC, 대화, 미션이 서로 맞물리는지 먼저 검사합니다.
    if (import.meta.env.DEV) {
      const problems = validateContent();
      if (problems.length) console.warn(`[content] 콘텐츠 문제 ${problems.length}개:\n${problems.join('\n')}`);
    }

    generateAllTextures(this);
    createCharacterAnimations(this);

    // 캔버스 글자도 픽셀 폰트로 그리도록 폰트를 먼저 불러옵니다. 실패해도 기본 글꼴로 시작합니다.
    Promise.all([document.fonts.load('12px Galmuri11'), document.fonts.load('16px Galmuri14')])
      .catch(() => undefined)
      .finally(() => this.scene.start(SCENE_KEYS.town));
  }
}
