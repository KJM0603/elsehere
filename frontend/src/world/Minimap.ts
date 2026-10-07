import type Phaser from 'phaser';
import { uiLock } from '../core/uiLock';
import { GAME_HEIGHT, GAME_WIDTH, UI_LOCK_REASONS } from '../game/constants';
import { DEPTH } from './depth';
import type { NpcSprite } from './NpcSprite';
import type { Player } from './Player';

const VIEW = { width: 200, height: 150, margin: 12, border: 3 } as const;
const COLORS = {
  background: '#1b2631',
  frameFill: 0x10171e,
  frameLine: 0xfdf6e3,
  player: 0xff5a3c,
  playerOutline: 0xffffff,
  npc: 0xffd34d,
} as const;
/** 미니맵 위에 보일 표시 크기(화면 px)입니다. 확대 비율로 나눠 월드 크기로 바꿉니다. */
const MARKER_SCREEN_SIZE = { player: 4, playerOutline: 1.5, npc: 2.5 } as const;

/**
 * 캔버스 오른쪽 아래에 마을 전체를 보여 주는 두 번째 카메라입니다.
 * 플레이어와 NPC 위치 표시는 미니맵에만, 이름표 같은 UI 물체는 메인 카메라에만 그립니다.
 */
export class Minimap {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly playerMarker: Phaser.GameObjects.Arc;
  private readonly player: Player;
  private readonly mainCamera: Phaser.Cameras.Scene2D.Camera;
  private hidden = false;

  constructor(scene: Phaser.Scene, worldWidth: number, worldHeight: number, player: Player, npcs: readonly NpcSprite[]) {
    this.player = player;
    this.mainCamera = scene.cameras.main;
    const x = GAME_WIDTH - VIEW.width - VIEW.margin;
    const y = GAME_HEIGHT - VIEW.height - VIEW.margin;
    const zoom = Math.min(VIEW.width / worldWidth, VIEW.height / worldHeight);

    this.camera = scene.cameras.add(x, y, VIEW.width, VIEW.height, false, 'minimap');
    this.camera.setZoom(zoom).centerOn(worldWidth / 2, worldHeight / 2).setBackgroundColor(COLORS.background);
    // 미니맵 영역을 눌러도 아래쪽 메인 화면의 물체가 클릭되도록 합니다.
    this.camera.inputEnabled = false;

    this.frame = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.minimapFrame);
    this.frame.fillStyle(COLORS.frameFill, 0.9);
    this.frame.fillRect(x - VIEW.border, y - VIEW.border, VIEW.width + VIEW.border * 2, VIEW.height + VIEW.border * 2);
    this.frame.lineStyle(2, COLORS.frameLine, 1);
    this.frame.strokeRect(x - VIEW.border, y - VIEW.border, VIEW.width + VIEW.border * 2, VIEW.height + VIEW.border * 2);

    const npcMarkers = npcs.map((npc) =>
      scene.add
        .circle(npc.position.x, npc.position.y, MARKER_SCREEN_SIZE.npc / zoom, COLORS.npc)
        .setDepth(DEPTH.minimapMarker),
    );
    this.playerMarker = scene.add
      .circle(player.center.x, player.center.y, MARKER_SCREEN_SIZE.player / zoom, COLORS.player)
      .setStrokeStyle(MARKER_SCREEN_SIZE.playerOutline / zoom, COLORS.playerOutline)
      .setDepth(DEPTH.minimapMarker + 1);
    scene.tweens.add({
      targets: this.playerMarker,
      scale: 1.35,
      duration: 500,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    scene.cameras.main.ignore([this.playerMarker, ...npcMarkers]);
  }

  /** 지금까지 만든 UI 성격의 물체(DEPTH.ui 이상)를 미니맵에서 숨깁니다. 장면 구성이 끝난 뒤 호출합니다. */
  ignoreWorldUi(scene: Phaser.Scene): void {
    const uiObjects = scene.children.list.filter((object) => {
      const depth = (object as Partial<Phaser.GameObjects.Components.Depth>).depth ?? 0;
      return depth >= DEPTH.ui;
    });
    this.camera.ignore(uiObjects);
  }

  update(): void {
    this.playerMarker.setPosition(this.player.center.x, this.player.center.y);
    // 메인 카메라가 밝아지거나 어두워지는 동안에는 미니맵만 떠 보이지 않게 숨깁니다.
    const visible = !this.hidden && !this.mainCamera.fadeEffect.isRunning && !uiLock.has(UI_LOCK_REASONS.dialogue);
    this.camera.setVisible(visible);
    this.frame.setVisible(visible);
  }

  /** 장면을 떠날 때 미니맵을 바로 숨깁니다. (메인 카메라만 어두워지므로) */
  hide(): void {
    this.hidden = true;
    this.update();
  }
}
