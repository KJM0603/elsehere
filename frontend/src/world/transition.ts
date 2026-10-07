import Phaser from 'phaser';

const FADE_MS = 250;
/** 페이지 배경색(--color-page)과 같은 색으로 어두워집니다. */
const FADE_COLOR = { r: 16, g: 23, b: 30 } as const;

export function fadeInCamera(scene: Phaser.Scene): void {
  scene.cameras.main.fadeIn(FADE_MS, FADE_COLOR.r, FADE_COLOR.g, FADE_COLOR.b);
}

/** 화면을 어둡게 한 뒤 다른 장면을 시작합니다. 중복 호출은 호출하는 쪽에서 막습니다. */
export function fadeToScene(scene: Phaser.Scene, key: string, data: object): void {
  const camera = scene.cameras.main;
  camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
  camera.fadeOut(FADE_MS, FADE_COLOR.r, FADE_COLOR.g, FADE_COLOR.b);
}
