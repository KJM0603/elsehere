import Phaser from 'phaser';

/** 장면이 끝날 때(SHUTDOWN) 정리 함수를 한 번 실행합니다. 장면은 건물을 드나들 때마다 다시 시작됩니다. */
export function onSceneShutdown(scene: Phaser.Scene, cleanup: () => void): void {
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
}

/**
 * 현재 게임 루프 시각(ms)입니다.
 * scene.time.now는 장면이 다시 시작된 직후 첫 프레임 전까지 이전 실행의 값이 남아 있어서, 시각 비교에는 이 값을 씁니다.
 */
export function gameTime(scene: Phaser.Scene): number {
  return scene.game.loop.time;
}
