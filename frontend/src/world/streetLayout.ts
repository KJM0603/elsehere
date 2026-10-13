import type { Placement } from './placement';

// 좌표 기준: x는 도로 방향, z는 도로를 가로지르는 방향(북쪽이 -z), 단위는 m.
// 도로는 z -5~5, 북쪽 인도는 z -9~-5, 남쪽 인도는 z 5~9, 남쪽 광장은 z 9 이후다.
// 북쪽 건물 받침(z -19~-9)은 인도보다 0.5m 높고, 그 위 건물 앞면까지 걸어갈 수 있다.
export const STREET_BOUNDS = { minX: -44, maxX: 44, minZ: -11, maxZ: 34 };
export const STREET_SPAWN = { x: 0, z: 16 };

const BUILDING_BASE = { minZ: -19, maxZ: -9, height: 0.5 };

/** 플레이어가 서는 바닥 높이. 건물 받침 위에서는 한 계단 올라선다. */
export function streetGroundHeight(_x: number, z: number): number {
  const isOnBuildingBase = z >= BUILDING_BASE.minZ && z <= BUILDING_BASE.maxZ;
  return isOnBuildingBase ? BUILDING_BASE.height : 0;
}

/** 카페 건물 앞면 중앙(출입문) 좌표와 받침 높이. 출입구와 간판 위치의 기준이다. */
export const CAFE_FRONT = { x: 10, z: -10, floorHeight: BUILDING_BASE.height };

// 차가 화면 밖에서 돌아 들어오도록 도로는 건물 줄보다 길게 깐다.
const ROAD_TILE_XS = Array.from({ length: 17 }, (_, index) => (index - 8) * 10);

const roadTiles: Placement[] = ROAD_TILE_XS.map((x) =>
  x === 0
    ? { model: 'crosswalk', x, z: 0, turns: 1, vocabularyId: 'crosswalk' }
    : { model: 'road', x, z: 0, turns: 1 },
);

const northBuildings: Placement[] = [
  { model: 'buildingC', x: -40, z: -14 },
  { model: 'buildingA', x: -30, z: -14 },
  { model: 'buildingG', x: -20, z: -14 },
  { model: 'buildingB', x: -10, z: -14 },
  { model: 'buildingD', x: 0, z: -14 },
  // 1층에 줄무늬 차양이 있어 카페 외관으로 쓴다.
  { model: 'buildingE', x: CAFE_FRONT.x, z: -14 },
  { model: 'buildingH', x: 20, z: -14 },
  { model: 'buildingF', x: 30, z: -14 },
  { model: 'buildingC', x: 40, z: -14 },
];

const streetFurniture: Placement[] = [
  { model: 'cityStreetlight', x: -25, z: -5.6, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: 25, z: -5.6, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: -25, z: 5.6, turns: 2, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: 25, z: 5.6, turns: 2, vocabularyId: 'streetLamp' },
  { model: 'trafficLight', x: -5.8, z: -5.8, vocabularyId: 'trafficLight' },
  { model: 'trafficLight', x: 5.8, z: 5.8, turns: 2, vocabularyId: 'trafficLight' },
  { model: 'fireHydrant', x: -8, z: 6.2, vocabularyId: 'fireHydrant' },
  { model: 'mailbox', x: 15, z: -7.2, vocabularyId: 'mailbox' },
  { model: 'doormat', x: CAFE_FRONT.x, y: CAFE_FRONT.floorHeight, z: CAFE_FRONT.z + 0.5 },
  { model: 'trashcan', x: -14, z: -6.2 },
  { model: 'cityBush', x: 4, z: -8.3 },
  { model: 'cityBush', x: 16, z: -8.3 },
  // 주차된 차는 주행 차선(±1.8)과 겹치지 않도록 도로 가장자리에 세운다.
  { model: 'sedan', x: -18, z: 3.95, turns: 1 },
  { model: 'taxi', x: 22, z: -3.95, turns: 3 },
  { model: 'hatchback', x: -34, z: -3.95, turns: 3 },
];

const plaza: Placement[] = [
  { model: 'fountain', x: 0, z: 22, vocabularyId: 'fountain' },
  { model: 'parkBench', x: -6, z: 22, turns: 1, vocabularyId: 'bench' },
  { model: 'parkBench', x: 6, z: 22, turns: 3, vocabularyId: 'bench' },
  { model: 'parkTreeLarge', x: -12, z: 14, vocabularyId: 'tree' },
  { model: 'parkTree', x: 12, z: 14, vocabularyId: 'tree' },
  { model: 'parkTree', x: -14, z: 28, vocabularyId: 'tree' },
  { model: 'parkTreeLarge', x: 14, z: 29, vocabularyId: 'tree' },
  { model: 'streetLantern', x: -4, z: 12, vocabularyId: 'streetLamp' },
  { model: 'streetLantern', x: 4, z: 12, vocabularyId: 'streetLamp' },
  { model: 'hedge', x: -22, z: 11 },
  { model: 'hedge', x: -26, z: 11 },
  { model: 'hedge', x: 22, z: 11 },
  { model: 'hedge', x: 26, z: 11 },
  { model: 'parkBush', x: -9, z: 31 },
  { model: 'parkBush', x: 9, z: 32 },
  { model: 'flowerA', x: -3, z: 27 },
  { model: 'flowerB', x: 3, z: 27 },
  { model: 'flowerA', x: 18, z: 18 },
  { model: 'flowerB', x: -18, z: 19 },
];

export const STREET_PLACEMENTS: readonly Placement[] = [
  ...roadTiles,
  ...northBuildings,
  ...streetFurniture,
  ...plaza,
];
