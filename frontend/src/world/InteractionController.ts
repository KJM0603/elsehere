import Phaser from 'phaser';
import { gameEvents } from '../core/events';
import { uiLock } from '../core/uiLock';
import { TILE_SIZE } from '../game/constants';
import { DEPTH } from './depth';
import { distance } from './grid';
import { gameTime } from './lifecycle';
import type { NpcSprite } from './NpcSprite';
import type { Player } from './Player';
import { HINT_STYLE } from './textStyles';

/** NPC와 플레이어 중심 사이가 이 거리 이하이면 말을 걸 수 있습니다. 카운터 한 칸 너머까지 닿습니다. */
export const INTERACT_RADIUS = 2.3 * TILE_SIZE;
/** UI 잠금이 풀린 직후에는 잠깐 말을 걸 수 없습니다. 대화를 닫은 키가 다시 대화를 여는 것을 막습니다. */
const UNLOCK_COOLDOWN_MS = 300;
/** 안내 문구 위치입니다. 플레이어가 NPC보다 아래에 있으면 머리 위에, 아니면 발밑에 띄워 플레이어를 가리지 않게 합니다. */
const HINT_BELOW_OFFSET_Y = 18;
const HINT_ABOVE_OFFSET_Y = -50;

/** Space / Enter / E 또는 NPC 클릭으로 가장 가까운 NPC에게 말을 겁니다. */
export class InteractionController {
  private readonly scene: Phaser.Scene;
  private readonly player: Player;
  private readonly npcs: readonly NpcSprite[];
  private readonly keys: Phaser.Input.Keyboard.Key[];
  private readonly hint: Phaser.GameObjects.Text;
  private focused: NpcSprite | null = null;
  private lastLockedAt: number;
  private enabled = true;

  constructor(scene: Phaser.Scene, player: Player, npcs: readonly NpcSprite[]) {
    this.scene = scene;
    this.player = player;
    this.npcs = npcs;

    const codes = Phaser.Input.Keyboard.KeyCodes;
    this.keys = [codes.SPACE, codes.ENTER, codes.E].map((code) => scene.input.keyboard!.addKey(code, false));
    this.hint = scene.add
      .text(0, 0, 'Space 대화하기', HINT_STYLE)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hint)
      .setVisible(false);

    // 장면이 막 시작된 순간에도 잠깐 쉬었다가 입력을 받습니다.
    this.lastLockedAt = gameTime(scene);
    for (const npc of npcs) {
      npc.sprite.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.handleClick(npc));
    }
  }

  update(): void {
    // 잠겨 있는 동안 눌린 키가 잠금 해제 후 한꺼번에 처리되지 않도록 매 프레임 소비합니다.
    const pressed = this.consumeInteractKey();
    const now = gameTime(this.scene);

    if (!this.enabled || uiLock.isLocked()) {
      this.lastLockedAt = now;
      // DOM 입력창이 keyup을 삼켜도 키가 눌린 채로 남지 않게 합니다.
      for (const key of this.keys) key.reset();
      this.setFocus(null);
      return;
    }

    const target = this.findNearestInRange();
    this.setFocus(target);
    if (pressed && target && this.isCooledDown(now)) this.interact(target);
  }

  /** 장면을 떠날 때 더 이상 말을 걸지 못하게 합니다. */
  disable(): void {
    this.enabled = false;
    this.setFocus(null);
  }

  private handleClick(npc: NpcSprite): void {
    if (!this.enabled || uiLock.isLocked() || !this.isCooledDown(gameTime(this.scene))) return;
    if (!this.isInRange(npc)) {
      gameEvents.emit('ui:toast', { message: `${npc.definition.name}에게 조금 더 가까이 가서 말을 걸어 보세요.` });
      return;
    }
    this.interact(npc);
  }

  private interact(npc: NpcSprite): void {
    // 대화창이 잠금을 걸기 전에 같은 입력이 두 번 처리되지 않게 합니다.
    this.lastLockedAt = gameTime(this.scene);
    this.player.faceToward(npc.position);
    gameEvents.emit('npc:interact', { npcId: npc.id });
  }

  private consumeInteractKey(): boolean {
    let pressed = false;
    for (const key of this.keys) {
      // OS 키 반복은 새로 누른 것으로 치지 않습니다. (대화를 닫은 키를 계속 누르고 있어도 다시 열리지 않게)
      if (Phaser.Input.Keyboard.JustDown(key) && !key.originalEvent?.repeat) pressed = true;
    }
    return pressed;
  }

  private isCooledDown(now: number): boolean {
    return now - this.lastLockedAt >= UNLOCK_COOLDOWN_MS;
  }

  private isInRange(npc: NpcSprite): boolean {
    return distance(this.player.center, npc.position) <= INTERACT_RADIUS;
  }

  private findNearestInRange(): NpcSprite | null {
    let nearest: NpcSprite | null = null;
    let nearestDistance = INTERACT_RADIUS;
    for (const npc of this.npcs) {
      const d = distance(this.player.center, npc.position);
      if (d <= nearestDistance) {
        nearest = npc;
        nearestDistance = d;
      }
    }
    return nearest;
  }

  private setFocus(npc: NpcSprite | null): void {
    if (this.focused !== npc) {
      this.focused?.setFocused(false);
      npc?.setFocused(true);
      this.focused = npc;
    }
    if (npc) this.placeHint(npc);
    else this.hint.setVisible(false);
  }

  private placeHint(npc: NpcSprite): void {
    const { x, y } = npc.position;
    const playerIsBelow = this.player.center.y > y + TILE_SIZE / 2;
    if (playerIsBelow) this.hint.setOrigin(0.5, 1).setPosition(x, y + HINT_ABOVE_OFFSET_Y);
    else this.hint.setOrigin(0.5, 0).setPosition(x, y + HINT_BELOW_OFFSET_Y);
    this.hint.setVisible(true);
  }
}
