import type Phaser from 'phaser';
import { getPlace } from '../content';
import { BUILDING_DOOR_OFFSET, BUILDING_SIZE_TILES, TILE_SIZE } from '../game/constants';
import type { BuildingPlacement, PlaceId, TilePoint } from '../game/types';
import { standingDepth } from './depth';
import { isSameTile, tileCenter } from './grid';
import type { Player } from './Player';
import { ProximityLabel } from './ProximityLabel';
import { findTriggeredTile } from './TileTrigger';

const LABEL_RADIUS = 2.5 * TILE_SIZE;

export function doorTileOf(building: BuildingPlacement): TilePoint {
  return { x: building.tile.x + BUILDING_DOOR_OFFSET.x, y: building.tile.y + BUILDING_DOOR_OFFSET.y };
}

/** 출입문 바로 아래 칸입니다. 건물에서 나왔을 때 이 칸에 섭니다. */
export function tileBelowDoor(building: BuildingPlacement): TilePoint {
  const door = doorTileOf(building);
  return { x: door.x, y: door.y + 1 };
}

/** 건물 그림을 왼쪽 위 타일에 맞춰 놓고, 아래쪽 기준선으로 depth를 정합니다. */
export function addBuildingImages(scene: Phaser.Scene, buildings: readonly BuildingPlacement[]): void {
  for (const building of buildings) {
    const x = building.tile.x * TILE_SIZE;
    const y = building.tile.y * TILE_SIZE;
    const image = scene.add.image(x, y, `building-${building.placeId}`).setOrigin(0, 0);
    image.setDepth(standingDepth(y, BUILDING_SIZE_TILES.height * TILE_SIZE));
  }
}

/** 건물이 차지하는 칸을 모두 막고, 출입문 칸만 열어 둡니다. */
export function markBuildingFootprints(solid: boolean[][], buildings: readonly BuildingPlacement[]): void {
  for (const building of buildings) {
    const door = doorTileOf(building);
    for (let dy = 0; dy < BUILDING_SIZE_TILES.height; dy += 1) {
      for (let dx = 0; dx < BUILDING_SIZE_TILES.width; dx += 1) {
        const tile = { x: building.tile.x + dx, y: building.tile.y + dy };
        if (solid[tile.y]?.[tile.x] === undefined) continue;
        solid[tile.y][tile.x] = !isSameTile(tile, door);
      }
    }
  }
}

interface Entrance {
  placeId: PlaceId;
  door: TilePoint;
  label: ProximityLabel;
}

/** 마을 건물 입구입니다. 가까이 가면 장소 이름을 띄우고, 문을 밟으면 들어갈 장소를 알려 줍니다. */
export class BuildingEntrances {
  private readonly entrances: Entrance[];

  constructor(scene: Phaser.Scene, buildings: readonly BuildingPlacement[]) {
    this.entrances = buildings.map((building) => {
      const door = doorTileOf(building);
      const place = getPlace(building.placeId);
      const doorCenter = tileCenter(door);
      const label = new ProximityLabel(
        scene,
        tileCenter(tileBelowDoor(building)),
        { x: doorCenter.x, y: door.y * TILE_SIZE - 2 },
        `${place.name.ko} · ${place.name.en}\n↑ 들어가기`,
        LABEL_RADIUS,
      );
      return { placeId: building.placeId, door, label };
    });
  }

  update(player: Player, enabled: boolean): void {
    for (const entrance of this.entrances) entrance.label.update(player.center, enabled);
  }

  findEntered(player: Player): PlaceId | undefined {
    const door = findTriggeredTile(
      player,
      this.entrances.map((entrance) => entrance.door),
      'up',
    );
    return door && this.entrances.find((entrance) => isSameTile(entrance.door, door))?.placeId;
  }
}
