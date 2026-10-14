import type { BoxCollider, Placement } from './placement';

// 좌표 기준: x는 큰길 방향(동쪽 +x), z는 큰길을 가로지르는 방향(북쪽이 -z), 단위는 m.
// 동서로 난 큰길(z -5~5)과 남북으로 난 옆길(x -35~-25)이 x -30에서 만나는 교차로다.
// 인도 폭은 4m: 큰길 북쪽 z -9~-5, 남쪽 z 5~9, 옆길 서쪽 x -39~-35, 동쪽 x -25~-21.
// 네 블록 중 북서·북동·남서는 건물이 서고, 남동 블록에는 분수 광장이 있다.
// 건물 받침(높이 0.5m) 위로는 건물 앞면까지 걸어갈 수 있다.
export const STREET_BOUNDS = { minX: -62, maxX: 44, minZ: -50, maxZ: 34 };
export const STREET_SPAWN = { x: 0, z: 16 };

export const CROSS_STREET = { x: -30, halfWidth: 5, sidewalk: 4 };

const BASE_HEIGHT = 0.5;

/** 건물 받침이 깔린 구역. 건물 모델마다 10m 받침이 붙어 있어 블록 단위로 이어진다. */
const BUILDING_BASES: readonly BoxCollider[] = [
  { minX: -70, maxX: -39, minZ: -19, maxZ: -9 }, // 북서 블록
  { minX: -17, maxX: 70, minZ: -19, maxZ: -9 }, // 북동 블록(카페 포함)
  { minX: -70, maxX: -39, minZ: 9, maxZ: 19 }, // 남서 블록
  { minX: 26, maxX: 46, minZ: 9, maxZ: 19 }, // 남동 블록 동쪽 끝
];

/** 플레이어가 서는 바닥 높이. 건물 받침 위에서는 한 계단 올라선다. */
export function streetGroundHeight(x: number, z: number): number {
  const isOnBase = BUILDING_BASES.some(
    (base) => x >= base.minX && x <= base.maxX && z >= base.minZ && z <= base.maxZ,
  );
  return isOnBase ? BASE_HEIGHT : 0;
}

/** 카페 건물 앞면 중앙(출입문) 좌표와 받침 높이. 출입구와 간판 위치의 기준이다. */
export const CAFE_FRONT = { x: 10, z: -10, floorHeight: BASE_HEIGHT };

/**
 * 거리의 카페 건물 안에 실내(cafeLayout)를 그대로 놓는 기준점. 실내 남쪽 끝(z 5)이 건물
 * 앞면에 오고, 앞면 출입문(실내 x 1)이 CAFE_FRONT에 오도록 맞춘다.
 */
export const CAFE_INTERIOR_ORIGIN = {
  x: CAFE_FRONT.x - 1,
  y: BASE_HEIGHT,
  z: CAFE_FRONT.z - 5,
};

/** 카페 건물 외벽이 차지하는 바닥 사각형. 실내(x -6~6, z -5~5)를 감싼다. */
export const CAFE_BUILDING: BoxCollider = {
  minX: CAFE_INTERIOR_ORIGIN.x - 6.3,
  maxX: CAFE_INTERIOR_ORIGIN.x + 6.3,
  minZ: CAFE_INTERIOR_ORIGIN.z - 5.3,
  maxZ: CAFE_FRONT.z,
};

/**
 * 도로 타일은 받침 위에 아스팔트가 0.35m 높이로 올라와 있다(연석 0.5m). 그대로 두면 바닥 높이 0에
 * 놓는 차·택시·사람이 도로에 묻히므로, 아스팔트 면이 바닥과 같은 높이가 되도록 타일을 내린다.
 */
export const ROAD_SURFACE_HEIGHT = 0.35;
const ROAD_Y = -ROAD_SURFACE_HEIGHT;

// 차가 화면 밖에서 돌아 들어오도록 큰길은 건물 줄보다 길게 깐다. 교차로 칸은 큰길 타일 그대로 둔다.
const ROAD_TILE_XS = Array.from({ length: 17 }, (_, index) => (index - 8) * 10);

const mainRoad: Placement[] = ROAD_TILE_XS.map((x) =>
  x === 0
    ? { model: 'crosswalk', x, y: ROAD_Y, z: 0, turns: 1, vocabularyId: 'crosswalk' }
    : { model: 'road', x, y: ROAD_Y, z: 0, turns: 1 },
);

// 옆길은 큰길과 만나는 양쪽 첫 칸에 횡단보도를 둔다.
const CROSS_ROAD_ZS = [-60, -50, -40, -30, -20, -10, 10, 20, 30, 40];

const crossRoad: Placement[] = CROSS_ROAD_ZS.map((z) =>
  Math.abs(z) === 10
    ? { model: 'crosswalk', x: CROSS_STREET.x, y: ROAD_Y, z, vocabularyId: 'crosswalk' }
    : { model: 'road', x: CROSS_STREET.x, y: ROAD_Y, z },
);

// 건물 받침이 겹치지 않도록 중심을 10m 간격으로 둔다. 카페 자리는 비워 두고 CafeBuilding이 채운다.
const northWestBuildings: Placement[] = [
  { model: 'buildingA', x: -44, z: -14 },
  { model: 'buildingG', x: -54, z: -14 },
  { model: 'buildingC', x: -64, z: -14 },
  // 옆길을 따라 동쪽(옆길)을 보는 건물
  { model: 'buildingB', x: -44, z: -24, turns: 1 },
  { model: 'buildingF', x: -44, z: -34, turns: 1 },
  { model: 'buildingD', x: -44, z: -44, turns: 1 },
];

const northEastBuildings: Placement[] = [
  { model: 'buildingB', x: -12, z: -14 },
  { model: 'buildingD', x: -2, z: -14 },
  { model: 'buildingH', x: 21, z: -14 },
  { model: 'buildingF', x: 31, z: -14 },
  { model: 'buildingC', x: 41, z: -14 },
  // 옆길을 따라 서쪽(옆길)을 보는 건물
  { model: 'buildingG', x: -16, z: -24, turns: 3 },
  { model: 'buildingA', x: -16, z: -34, turns: 3 },
  { model: 'buildingH', x: -16, z: -44, turns: 3 },
];

// 남쪽 건물은 큰길(북쪽)을 본다.
const southBuildings: Placement[] = [
  { model: 'buildingH', x: -44, z: 14, turns: 2 },
  { model: 'buildingD', x: -54, z: 14, turns: 2 },
  { model: 'buildingA', x: -64, z: 14, turns: 2 },
  { model: 'buildingG', x: 31, z: 14, turns: 2 },
  { model: 'buildingC', x: 41, z: 14, turns: 2 },
];

// 옆길 북쪽 끝을 막는 건물. 이동 범위 밖이라 길이 이어지는 것처럼 보이게만 한다.
const farBuildings: Placement[] = [
  { model: 'buildingF', x: -30, z: -70 },
  { model: 'buildingH', x: -44, z: -54, turns: 1 },
  { model: 'buildingB', x: -16, z: -54, turns: 3 },
];

const streetFurniture: Placement[] = [
  { model: 'cityStreetlight', x: -50, z: -5.6, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: -18, z: -5.6, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: 25, z: -5.6, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: -50, z: 5.6, turns: 2, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: -18, z: 5.6, turns: 2, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: 25, z: 5.6, turns: 2, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: -35.6, z: -28, turns: 1, vocabularyId: 'streetLamp' },
  { model: 'cityStreetlight', x: -24.4, z: -40, turns: 3, vocabularyId: 'streetLamp' },
  { model: 'trafficLight', x: -5.8, z: -5.8, vocabularyId: 'trafficLight' },
  { model: 'trafficLight', x: 5.8, z: 5.8, turns: 2, vocabularyId: 'trafficLight' },
  // 교차로 네 모서리 신호등
  { model: 'trafficLight', x: -36, z: -6, vocabularyId: 'trafficLight' },
  { model: 'trafficLight', x: -24, z: -6, turns: 3, vocabularyId: 'trafficLight' },
  { model: 'trafficLight', x: -36, z: 6, turns: 1, vocabularyId: 'trafficLight' },
  { model: 'trafficLight', x: -24, z: 6, turns: 2, vocabularyId: 'trafficLight' },
  { model: 'fireHydrant', x: -8, z: 6.2, vocabularyId: 'fireHydrant' },
  { model: 'fireHydrant', x: -37.5, z: -16, vocabularyId: 'fireHydrant' },
  { model: 'mailbox', x: 16.5, z: -7.2, vocabularyId: 'mailbox' },
  { model: 'doormat', x: CAFE_FRONT.x, y: CAFE_FRONT.floorHeight, z: CAFE_FRONT.z + 0.5 },
  { model: 'trashcan', x: -14, z: -6.2 },
  { model: 'trashcan', x: -22.5, z: -20 },
  { model: 'cityBush', x: 2, z: -8.3 },
  { model: 'cityBush', x: 17.5, z: -8.3 },
  // 북동 블록 모퉁이 빈터
  { model: 'parkTree', x: -19, z: -12, vocabularyId: 'tree' },
  { model: 'parkBench', x: -19, z: -16, turns: 1, vocabularyId: 'bench' },
  // 주차된 차는 주행 차선(±1.8)과 겹치지 않도록 도로 가장자리에 세운다. 택시는 vehicles/에서 움직인다.
  { model: 'sedan', x: -18, z: 3.95, turns: 1 },
  { model: 'hatchback', x: -58, z: -3.95, turns: 3 },
  { model: 'stationwagon', x: -26.05, z: -24, turns: 2 },
  { model: 'sedan', x: -33.95, z: 22 },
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
  { model: 'hedge', x: -17, z: 11 },
  { model: 'hedge', x: 19, z: 11 },
  { model: 'hedge', x: 23, z: 22, turns: 1 },
  { model: 'parkBush', x: -9, z: 31 },
  { model: 'parkBush', x: 9, z: 32 },
  { model: 'flowerA', x: -3, z: 27 },
  { model: 'flowerB', x: 3, z: 27 },
  { model: 'flowerA', x: 18, z: 18 },
  { model: 'flowerB', x: -18, z: 19 },
];

export const STREET_PLACEMENTS: readonly Placement[] = [
  ...mainRoad,
  ...crossRoad,
  ...northWestBuildings,
  ...northEastBuildings,
  ...southBuildings,
  ...farBuildings,
  ...streetFurniture,
  ...plaza,
];

const CROSS_WEST_EDGE = CROSS_STREET.x - CROSS_STREET.halfWidth - CROSS_STREET.sidewalk;
const CROSS_EAST_EDGE = CROSS_STREET.x + CROSS_STREET.halfWidth + CROSS_STREET.sidewalk;

/**
 * 건물 줄 뒤쪽으로 걸어 들어가지 못하게 막는 보이지 않는 벽. 이동 범위는 옆길을 따라 북쪽으로
 * 길게 열려 있으므로 옆길 인도 바깥의 북쪽 블록 안쪽을 막는다.
 */
export const STREET_BLOCKERS: readonly BoxCollider[] = [
  { minX: -80, maxX: CROSS_WEST_EDGE, minZ: -80, maxZ: -19 },
  { minX: CROSS_EAST_EDGE, maxX: 80, minZ: -80, maxZ: -19 },
  CAFE_BUILDING,
];
