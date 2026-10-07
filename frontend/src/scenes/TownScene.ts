import Phaser from 'phaser';
import { getNpcsAt, TOWN_MAP } from '../content';
import { gameEvents } from '../core/events';
import { uiLock } from '../core/uiLock';
import { SCENE_KEYS, TOWN_TILE_LEGEND } from '../game/constants';
import type { Direction, PlaceId, TilePoint } from '../game/types';
import { progress } from '../state/progress';
import { addBuildingImages, BuildingEntrances, markBuildingFootprints, tileBelowDoor } from '../world/buildings';
import { followPlayer } from '../world/camera';
import { createSolidBodies } from '../world/collision';
import { TileGrid } from '../world/grid';
import { InteractionController } from '../world/InteractionController';
import { gameTime } from '../world/lifecycle';
import { Minimap } from '../world/Minimap';
import { NpcRoster } from '../world/NpcRoster';
import { Player } from '../world/Player';
import { buildSolidGrid, renderTileMap } from '../world/TileMapRenderer';
import { fadeInCamera, fadeToScene } from '../world/transition';
import type { InteriorSceneData } from './InteriorScene';

export interface TownSceneData {
  /** 건물에서 나왔다면 그 장소입니다. 해당 건물 문 앞에서 시작합니다. */
  fromPlace?: PlaceId;
}

/** 장면이 시작된 직후 바로 문으로 들어가지 않도록 잠깐 기다립니다. */
const DOOR_ARM_DELAY_MS = 300;

/** 마을 지도입니다. 광장에서 시작해 건물 문으로 들어가면 실내 장면으로 바뀝니다. */
export class TownScene extends Phaser.Scene {
  private fromPlace: PlaceId | undefined;
  private leaving = false;
  private doorsArmedAt = 0;
  private player!: Player;
  private interaction!: InteractionController;
  private entrances!: BuildingEntrances;
  private minimap!: Minimap;

  constructor() {
    super(SCENE_KEYS.town);
  }

  init(data?: TownSceneData): void {
    this.fromPlace = data?.fromPlace;
    this.leaving = false;
  }

  create(): void {
    this.input.keyboard!.disableGlobalCapture();

    const grid = new TileGrid(TOWN_MAP.layout);
    renderTileMap(this, grid, { legend: TOWN_TILE_LEGEND });
    addBuildingImages(this, TOWN_MAP.buildings);

    const solid = buildSolidGrid(grid, TOWN_TILE_LEGEND);
    markBuildingFootprints(solid, TOWN_MAP.buildings);
    const walls = createSolidBodies(this, solid);
    this.physics.world.setBounds(0, 0, grid.widthPx, grid.heightPx);

    const start = this.startPose();
    this.player = new Player(this, start.tile, start.facing);
    const roster = new NpcRoster(this, getNpcsAt('town'), this.player);
    this.physics.add.collider(this.player.sprite, walls);
    this.physics.add.collider(this.player.sprite, roster.bodies);

    this.interaction = new InteractionController(this, this.player, roster.npcs);
    this.entrances = new BuildingEntrances(this, TOWN_MAP.buildings);

    followPlayer(this.cameras.main, this.player, grid.widthPx, grid.heightPx);
    this.minimap = new Minimap(this, grid.widthPx, grid.heightPx, this.player, roster.npcs);
    this.minimap.ignoreWorldUi(this);
    fadeInCamera(this);
    // 첫 렌더 전에 미니맵 표시 여부를 정해, 페이드 중 미니맵만 먼저 보이지 않게 합니다.
    this.minimap.update();

    this.doorsArmedAt = gameTime(this) + DOOR_ARM_DELAY_MS;
    progress.markVisited('town');
    gameEvents.emit('location:changed', { location: 'town' });
  }

  update(): void {
    this.player.update();
    this.interaction.update();
    this.entrances.update(this.player, !this.leaving && !uiLock.isLocked());
    this.minimap.update();

    if (this.leaving || uiLock.isLocked() || gameTime(this) < this.doorsArmedAt) return;
    const placeId = this.entrances.findEntered(this.player);
    if (placeId) this.enterPlace(placeId);
  }

  private startPose(): { tile: TilePoint; facing: Direction } {
    const building = TOWN_MAP.buildings.find((item) => item.placeId === this.fromPlace);
    if (building) return { tile: tileBelowDoor(building), facing: 'down' };
    return { tile: TOWN_MAP.spawn, facing: 'down' };
  }

  private enterPlace(placeId: PlaceId): void {
    this.leaving = true;
    this.player.freeze();
    this.interaction.disable();
    this.minimap.hide();
    const data: InteriorSceneData = { placeId };
    fadeToScene(this, SCENE_KEYS.interior, data);
  }
}
