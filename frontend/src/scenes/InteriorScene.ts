import Phaser from 'phaser';
import { getNpcsAt, getPlace } from '../content';
import { gameEvents } from '../core/events';
import { uiLock } from '../core/uiLock';
import { INTERIOR_TILE_LEGEND, SCENE_KEYS, TILE_SIZE } from '../game/constants';
import type { PlaceId, TilePoint } from '../game/types';
import { progress } from '../state/progress';
import { frameRoom } from '../world/camera';
import { createSolidBodies } from '../world/collision';
import { tileCenter, TileGrid } from '../world/grid';
import { InteractionController } from '../world/InteractionController';
import { gameTime } from '../world/lifecycle';
import { NpcRoster } from '../world/NpcRoster';
import { Player } from '../world/Player';
import { ProximityLabel } from '../world/ProximityLabel';
import { findTriggeredTile } from '../world/TileTrigger';
import { buildSolidGrid, renderTileMap } from '../world/TileMapRenderer';
import { fadeInCamera, fadeToScene } from '../world/transition';
import type { TownSceneData } from './TownScene';

export interface InteriorSceneData {
  placeId: PlaceId;
}

const EXIT_CHAR = 'E';
/** 들어오자마자 출구가 작동하지 않도록 잠깐 기다립니다. */
const EXIT_ARM_DELAY_MS = 300;
const EXIT_LABEL_RADIUS = 1.6 * TILE_SIZE;
const EXIT_LABEL_GAP = 30;

/** 건물 내부입니다. 출구(E)를 밟으면 마을의 같은 건물 문 앞으로 돌아갑니다. */
export class InteriorScene extends Phaser.Scene {
  private placeId: PlaceId = 'cafe';
  private leaving = false;
  private exitArmed = false;
  private exitArmedAfter = 0;
  private exits: TilePoint[] = [];
  private exitLabels: ProximityLabel[] = [];
  private player!: Player;
  private interaction!: InteractionController;

  constructor() {
    super(SCENE_KEYS.interior);
  }

  init(data: InteriorSceneData): void {
    this.placeId = data.placeId;
    this.leaving = false;
    this.exitArmed = false;
    this.exits = [];
    this.exitLabels = [];
  }

  create(): void {
    this.input.keyboard!.disableGlobalCapture();

    const place = getPlace(this.placeId);
    const grid = new TileGrid(place.layout);
    renderTileMap(this, grid, { legend: INTERIOR_TILE_LEGEND, floorTexture: place.floorTexture });
    const walls = createSolidBodies(this, buildSolidGrid(grid, INTERIOR_TILE_LEGEND));
    this.physics.world.setBounds(0, 0, grid.widthPx, grid.heightPx);

    this.player = new Player(this, place.entry, 'up');
    const roster = new NpcRoster(this, getNpcsAt(this.placeId), this.player);
    this.physics.add.collider(this.player.sprite, walls);
    this.physics.add.collider(this.player.sprite, roster.bodies);
    this.interaction = new InteractionController(this, this.player, roster.npcs);

    this.exits = grid.findAll(EXIT_CHAR);
    // 출구 안내는 방 아래쪽 여백에 띄워 출구 앞에 선 플레이어를 가리지 않게 합니다.
    this.exitLabels = this.exits.map((exit) => {
      const center = tileCenter(exit);
      const below = { x: center.x, y: (exit.y + 1) * TILE_SIZE + EXIT_LABEL_GAP };
      return new ProximityLabel(this, center, below, '↓ 나가기', EXIT_LABEL_RADIUS);
    });

    frameRoom(this, this.player, grid.widthPx, grid.heightPx);
    fadeInCamera(this);

    this.exitArmedAfter = gameTime(this) + EXIT_ARM_DELAY_MS;
    progress.markVisited(this.placeId);
    gameEvents.emit('location:changed', { location: this.placeId });
  }

  update(): void {
    this.player.update();
    this.interaction.update();
    const labelsEnabled = !this.leaving && !uiLock.isLocked();
    for (const label of this.exitLabels) label.update(this.player.center, labelsEnabled);

    if (this.leaving || uiLock.isLocked()) return;
    this.updateExitArming();
    if (this.exitArmed && findTriggeredTile(this.player, this.exits, 'down')) this.leave();
  }

  /** 들어온 뒤 잠시 기다렸다가 출구를 켭니다. (입구 칸은 출구가 아니므로 시간만 확인합니다) */
  private updateExitArming(): void {
    if (this.exitArmed || gameTime(this) < this.exitArmedAfter) return;
    this.exitArmed = true;
  }

  private leave(): void {
    this.leaving = true;
    this.player.freeze();
    this.interaction.disable();
    const data: TownSceneData = { fromPlace: this.placeId };
    fadeToScene(this, SCENE_KEYS.town, data);
  }
}
