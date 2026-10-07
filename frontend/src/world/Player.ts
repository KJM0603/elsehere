import Phaser from 'phaser';
import { uiLock } from '../core/uiLock';
import { PLAYER_SPEED, SPECIAL_TEXTURE_KEYS } from '../game/constants';
import type { Direction, TilePoint } from '../game/types';
import { characterTexture, directionToward, idleFrame, walkAnimationKey } from './characters';
import { DEPTH, characterDepth } from './depth';
import { tileCenter } from './grid';
import type { PixelPoint } from './grid';
import { onSceneShutdown } from './lifecycle';

type Key = Phaser.Input.Keyboard.Key;

/** 발밑만 막히도록 작은 몸체를 씁니다. 그래서 윗몸은 벽이나 카운터 위로 자연스럽게 겹쳐 보입니다. */
const FEET_BODY = { width: 16, height: 10, offsetX: 8, offsetY: 20 } as const;
const SHADOW_OFFSET_Y = 13;

interface MovementKeys {
  up: Key;
  down: Key;
  left: Key;
  right: Key;
  w: Key;
  a: Key;
  s: Key;
  d: Key;
}

/** 방향키와 WASD로 8방향 이동하는 플레이어입니다. UI가 잠겨 있으면 움직이지 않습니다. */
export class Player {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly keys: MovementKeys;
  private facing: Direction;
  private frozen = false;

  constructor(scene: Phaser.Scene, tile: TilePoint, facing: Direction) {
    const { x, y } = tileCenter(tile);
    this.facing = facing;
    this.sprite = scene.physics.add.sprite(x, y, characterTexture('player'), idleFrame(facing));
    this.sprite.setCollideWorldBounds(true);
    this.body.setSize(FEET_BODY.width, FEET_BODY.height).setOffset(FEET_BODY.offsetX, FEET_BODY.offsetY);

    this.shadow = scene.add.image(x, y + SHADOW_OFFSET_Y, SPECIAL_TEXTURE_KEYS.shadow).setDepth(DEPTH.shadow);
    this.keys = createMovementKeys(scene);
    this.syncDecorations();

    // 물리 계산이 끝난 뒤 위치에 맞춰 그림자와 depth를 옮깁니다.
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncDecorations, this);
    onSceneShutdown(scene, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncDecorations, this));
  }

  /** 스프라이트 중심입니다. NPC와의 거리 계산에 씁니다. */
  get center(): PixelPoint {
    return { x: this.sprite.x, y: this.sprite.y };
  }

  /** 발밑 몸체의 중심입니다. 문이나 출구를 밟았는지 판단할 때 씁니다. */
  get feet(): PixelPoint {
    return { x: this.body.center.x, y: this.body.center.y };
  }

  get feetTop(): number {
    return this.body.top;
  }

  get feetBottom(): number {
    return this.body.bottom;
  }

  update(): void {
    if (this.frozen || uiLock.isLocked()) {
      this.resetKeys();
      this.stand();
      return;
    }

    const input = this.readInput();
    if (input.x === 0 && input.y === 0) {
      this.stand();
      return;
    }

    const velocity = new Phaser.Math.Vector2(input.x, input.y).normalize().scale(PLAYER_SPEED);
    this.body.setVelocity(velocity.x, velocity.y);
    this.facing = pickFacing(input, this.facing);
    this.playWalk();
  }

  isPressing(direction: Direction): boolean {
    const { up, down, left, right, w, a, s, d } = this.keys;
    switch (direction) {
      case 'up':
        return up.isDown || w.isDown;
      case 'down':
        return down.isDown || s.isDown;
      case 'left':
        return left.isDown || a.isDown;
      case 'right':
        return right.isDown || d.isDown;
    }
  }

  faceToward(point: PixelPoint): void {
    this.facing = directionToward(this.center, point);
    this.stand();
  }

  /** 장면을 떠나는 동안 입력을 막고 멈춰 세웁니다. */
  freeze(): void {
    this.frozen = true;
    this.stand();
  }

  private get body(): Phaser.Physics.Arcade.Body {
    return this.sprite.body as Phaser.Physics.Arcade.Body;
  }

  /** 잠금 중 DOM 입력창이 keyup을 삼켜도 키가 눌린 채로 남지 않게 합니다. 실제로 누르고 있으면 다음 keydown에서 다시 눌립니다. */
  private resetKeys(): void {
    for (const key of Object.values(this.keys)) key.reset();
  }

  private readInput(): PixelPoint {
    const x = Number(this.isPressing('right')) - Number(this.isPressing('left'));
    const y = Number(this.isPressing('down')) - Number(this.isPressing('up'));
    return { x, y };
  }

  private stand(): void {
    this.body.setVelocity(0, 0);
    this.sprite.anims.stop();
    this.sprite.setFrame(idleFrame(this.facing));
  }

  private playWalk(): void {
    const key = walkAnimationKey('player', this.facing);
    if (this.sprite.scene.anims.exists(key)) this.sprite.anims.play(key, true);
  }

  private syncDecorations(): void {
    this.shadow.setPosition(this.sprite.x, this.sprite.y + SHADOW_OFFSET_Y);
    this.sprite.setDepth(characterDepth(this.sprite.y));
  }
}

function createMovementKeys(scene: Phaser.Scene): MovementKeys {
  const codes = Phaser.Input.Keyboard.KeyCodes;
  // 캡처를 끄면 DOM 입력창에 글자를 칠 때 Phaser가 키를 가로채지 않습니다.
  return scene.input.keyboard!.addKeys(
    {
      up: codes.UP,
      down: codes.DOWN,
      left: codes.LEFT,
      right: codes.RIGHT,
      w: codes.W,
      a: codes.A,
      s: codes.S,
      d: codes.D,
    },
    false,
  ) as MovementKeys;
}

/** 대각선으로 움직일 때는 지금 보는 방향을 최대한 유지해 방향이 깜빡이지 않게 합니다. */
function pickFacing(input: PixelPoint, current: Direction): Direction {
  const candidates: Direction[] = [];
  if (input.x < 0) candidates.push('left');
  if (input.x > 0) candidates.push('right');
  if (input.y < 0) candidates.push('up');
  if (input.y > 0) candidates.push('down');
  return candidates.includes(current) ? current : candidates[0];
}
