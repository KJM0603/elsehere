import type Phaser from 'phaser';
import { DEPTH } from './depth';
import type { Player } from './Player';

const FOLLOW_LERP = 0.15;
/** 실내 바깥 영역 색입니다. 페이지 배경(--color-page)과 같아서 방이 화면 가운데 떠 있는 것처럼 보입니다. */
const OUTSIDE_COLOR = '#10171e';
const ROOM_EDGE = { thickness: 6, color: 0x070b0f, shadowColor: 0x000000, shadowAlpha: 0.35, shadowOffset: 10 } as const;

/** 지도 범위 안에서 플레이어를 부드럽게 따라갑니다. */
export function followPlayer(camera: Phaser.Cameras.Scene2D.Camera, player: Player, width: number, height: number): void {
  camera.setBounds(0, 0, width, height);
  camera.setRoundPixels(true);
  camera.startFollow(player.sprite, true, FOLLOW_LERP, FOLLOW_LERP);
}

/**
 * 실내를 화면에 맞춥니다. 방이 화면보다 작으면 가운데 고정하고, 크면 플레이어를 따라갑니다.
 * (카메라 bounds가 화면보다 작으면 Phaser가 왼쪽 위에 붙여 버리므로 직접 가운데에 둡니다.)
 */
export function frameRoom(scene: Phaser.Scene, player: Player, width: number, height: number): void {
  const camera = scene.cameras.main;
  camera.setBackgroundColor(OUTSIDE_COLOR);
  drawRoomEdge(scene, width, height);

  if (width <= camera.width && height <= camera.height) {
    camera.setRoundPixels(true);
    camera.centerOn(Math.round(width / 2), Math.round(height / 2));
    return;
  }
  followPlayer(camera, player, width, height);
}

/** 방 둘레에 어두운 테두리와 그림자를 그려 바깥 영역이 의도된 여백으로 보이게 합니다. */
function drawRoomEdge(scene: Phaser.Scene, width: number, height: number): void {
  const { thickness, color, shadowColor, shadowAlpha, shadowOffset } = ROOM_EDGE;
  const graphics = scene.add.graphics().setDepth(DEPTH.backdrop);
  graphics.fillStyle(shadowColor, shadowAlpha);
  graphics.fillRect(-thickness + shadowOffset, -thickness + shadowOffset, width + thickness * 2, height + thickness * 2);
  graphics.fillStyle(color, 1);
  graphics.fillRect(-thickness, -thickness, width + thickness * 2, height + thickness * 2);
}
