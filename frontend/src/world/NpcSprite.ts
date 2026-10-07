import Phaser from 'phaser';
import { SPECIAL_TEXTURE_KEYS } from '../game/constants';
import type { Direction, NpcDefinition, NpcId } from '../game/types';
import { characterTexture, directionToward, glanceDirections, idleFrame } from './characters';
import { DEPTH, characterDepth } from './depth';
import { tileCenter } from './grid';
import type { PixelPoint } from './grid';
import { NAME_LABEL_STYLE } from './textStyles';

const SHADOW_OFFSET_Y = 13;
const LABEL_OFFSET_Y = -17;
const BUBBLE_OFFSET_Y = -32;
const GLANCE_DELAY_MS = { min: 4500, max: 9000 } as const;
const GLANCE_DURATION_MS = 900;

/** 제자리에 서 있는 NPC입니다. 이름표, 대화 가능 표시, 대화 중 바라보기를 담당합니다. */
export class NpcSprite {
  readonly definition: NpcDefinition;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly scene: Phaser.Scene;
  private readonly bubble: Phaser.GameObjects.Image;
  private talking = false;
  private focused = false;

  constructor(scene: Phaser.Scene, definition: NpcDefinition) {
    this.scene = scene;
    this.definition = definition;
    const { x, y } = tileCenter(definition.tile);

    scene.add.image(x, y + SHADOW_OFFSET_Y, SPECIAL_TEXTURE_KEYS.shadow).setDepth(DEPTH.shadow);
    this.sprite = scene.add
      .sprite(x, y, characterTexture(definition.id), idleFrame(definition.facing))
      .setDepth(characterDepth(y))
      .setInteractive({ useHandCursor: true });

    scene.add
      .text(x, y + LABEL_OFFSET_Y, definition.name, NAME_LABEL_STYLE)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.label);

    this.bubble = scene.add
      .image(x, y + BUBBLE_OFFSET_Y, SPECIAL_TEXTURE_KEYS.interactBubble)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.label)
      .setVisible(false);
    scene.tweens.add({
      targets: this.bubble,
      y: this.bubble.y - 3,
      duration: 450,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });

    this.scheduleGlance();
  }

  get id(): NpcId {
    return this.definition.id;
  }

  get position(): PixelPoint {
    return { x: this.sprite.x, y: this.sprite.y };
  }

  /** 플레이어가 가장 가까이에서 말을 걸 수 있는 NPC인지 표시합니다. */
  setFocused(focused: boolean): void {
    this.focused = focused;
    this.bubble.setVisible(focused);
  }

  startTalking(listener: PixelPoint): void {
    this.talking = true;
    this.face(directionToward(this.position, listener));
  }

  stopTalking(): void {
    this.talking = false;
    this.face(this.definition.facing);
  }

  private face(direction: Direction): void {
    this.sprite.setFrame(idleFrame(direction));
  }

  /** 가끔 고개를 돌려 둘러보는 작은 움직임입니다. 대화 중이거나 플레이어가 다가와 있으면 쉬어요. */
  private scheduleGlance(): void {
    const delay = Phaser.Math.Between(GLANCE_DELAY_MS.min, GLANCE_DELAY_MS.max);
    this.scene.time.delayedCall(delay, () => {
      if (!this.talking && !this.focused) this.glance();
      this.scheduleGlance();
    });
  }

  private glance(): void {
    const direction = Phaser.Utils.Array.GetRandom(glanceDirections(this.definition.facing)) as Direction;
    this.face(direction);
    this.scene.time.delayedCall(GLANCE_DURATION_MS, () => {
      if (!this.talking) this.face(this.definition.facing);
    });
  }
}
