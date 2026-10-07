import type Phaser from 'phaser';
import { gameEvents } from '../core/events';
import { TILE_SIZE } from '../game/constants';
import type { NpcDefinition, NpcId } from '../game/types';
import { tileCenter } from './grid';
import { onSceneShutdown } from './lifecycle';
import { NpcSprite } from './NpcSprite';
import type { Player } from './Player';

/** NPC 발밑에만 작은 충돌 상자를 둡니다. */
const NPC_FEET_BODY = { width: 22, height: 14, bottomInset: 2 } as const;

/** 한 장면에 있는 NPC들을 만들고, 대화가 열리고 닫힐 때 해당 NPC가 플레이어를 바라보게 합니다. */
export class NpcRoster {
  readonly npcs: NpcSprite[];
  readonly bodies: Phaser.Physics.Arcade.StaticGroup;

  constructor(scene: Phaser.Scene, definitions: readonly NpcDefinition[], player: Player) {
    this.npcs = definitions.map((definition) => new NpcSprite(scene, definition));
    this.bodies = scene.physics.add.staticGroup();
    for (const definition of definitions) {
      const { x, y } = tileCenter(definition.tile);
      const bottom = y + TILE_SIZE / 2 - NPC_FEET_BODY.bottomInset;
      this.bodies.add(scene.add.zone(x, bottom - NPC_FEET_BODY.height / 2, NPC_FEET_BODY.width, NPC_FEET_BODY.height));
    }

    const unsubscribers = [
      gameEvents.on('dialogue:opened', ({ npcId }) => this.find(npcId)?.startTalking(player.center)),
      gameEvents.on('dialogue:closed', ({ npcId }) => this.find(npcId)?.stopTalking()),
    ];
    onSceneShutdown(scene, () => unsubscribers.forEach((unsubscribe) => unsubscribe()));
  }

  find(npcId: NpcId): NpcSprite | undefined {
    return this.npcs.find((npc) => npc.id === npcId);
  }
}
