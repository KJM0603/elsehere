import type { Placement } from './placement';

// 카페 실내 좌표: x -6~6, z -5~5. 북쪽(-z) 벽에 카운터가 있고 남쪽(+z) 벽은
// 카메라 시야를 가리지 않도록 세우지 않는다(단면 시점).
export const CAFE_BOUNDS = { minX: -5.6, maxX: 5.6, minZ: -4.6, maxZ: 5.2 };
// 입장 직후 출구 안내가 뜨지 않도록 출구 반경 밖에서 시작한다.
export const CAFE_SPAWN = { x: 0, z: 3.2 };
export const CAFE_EXIT = { x: 0, z: 4.7 };

const FLOOR_XS = [-5, -3, -1, 1, 3, 5];
const FLOOR_ZS = [-4, -2, 0, 2, 4];

const floor: Placement[] = FLOOR_XS.flatMap((x) =>
  FLOOR_ZS.map((z): Placement => ({ model: 'cafeFloor', x, z })),
);

const walls: Placement[] = [
  { model: 'cafeCornerWall', x: -6, z: -5 },
  { model: 'cafeWall', x: -3, z: -5 },
  { model: 'cafeWall', x: -1, z: -5 },
  { model: 'cafeWall', x: 1, z: -5 },
  { model: 'cafeWall', x: 3, z: -5 },
  { model: 'cafeCornerWall', x: 6, z: -5, turns: 3 },
  { model: 'cafeWall', x: -6, z: -2, turns: 1 },
  { model: 'cafeWindowWall', x: -6, z: 0, turns: 1 },
  { model: 'cafeWindowWall', x: -6, z: 2, turns: 1 },
  { model: 'cafeWall', x: -6, z: 4, turns: 1 },
  { model: 'cafeWall', x: 6, z: -2, turns: 3 },
  { model: 'cafeWindowWall', x: 6, z: 0, turns: 3 },
  { model: 'cafeWindowWall', x: 6, z: 2, turns: 3 },
  { model: 'cafeWall', x: 6, z: 4, turns: 3 },
];

const COUNTER_Z = -2.2;
const COUNTER_TOP = 1;

const counter: Placement[] = [
  { model: 'countertop', x: -5, z: COUNTER_Z },
  { model: 'countertop', x: -3, z: COUNTER_Z },
  { model: 'countertop', x: -1, z: COUNTER_Z },
  { model: 'countertop', x: 1, z: COUNTER_Z },
  { model: 'displayCase', x: 3, z: COUNTER_Z },
  { model: 'counterTable', x: 5, z: COUNTER_Z },
  {
    model: 'coffeeMachine',
    x: -3,
    y: COUNTER_TOP,
    z: COUNTER_Z - 0.2,
    vocabularyId: 'coffeeMachine',
  },
  { model: 'cupStack', x: -4.4, y: COUNTER_TOP, z: COUNTER_Z },
  { model: 'pastryStand', x: -1.2, y: COUNTER_TOP, z: COUNTER_Z },
  { model: 'cashRegister', x: 1, y: COUNTER_TOP, z: COUNTER_Z - 0.1, vocabularyId: 'cashRegister' },
  { model: 'croissant', x: 2.5, y: 1.55, z: COUNTER_Z, vocabularyId: 'croissant' },
  { model: 'cake', x: 3.4, y: 1.55, z: COUNTER_Z, vocabularyId: 'cake' },
  { model: 'muffin', x: 4.7, y: COUNTER_TOP, z: COUNTER_Z },
  { model: 'donut', x: 5.3, y: COUNTER_TOP, z: COUNTER_Z },
];

const wallDecor: Placement[] = [
  { model: 'wallSign', x: -1, y: 3.3, z: -4.7, vocabularyId: 'menuBoard' },
  { model: 'wallShelf', x: -4, y: 2.4, z: -4.7 },
  { model: 'cupcake', x: -4.4, y: 2.42, z: -4.4 },
  { model: 'muffin', x: -3.6, y: 2.42, z: -4.4 },
];

const seating: Placement[] = [
  { model: 'rug', x: 0, z: 1.5 },
  { model: 'roundTable', x: -3.6, z: 1.6 },
  { model: 'chair', x: -4.7, z: 1.6, turns: 1 },
  { model: 'chair', x: -2.5, z: 1.6, turns: 3 },
  { model: 'mug', x: -3.6, y: 1, z: 1.6, vocabularyId: 'mug' },
  { model: 'roundTable', x: 3.6, z: 1.6 },
  { model: 'chair', x: 2.5, z: 1.6, turns: 1 },
  { model: 'chair', x: 4.7, z: 1.6, turns: 3 },
  { model: 'pottedPlant', x: -5, z: 4.4, vocabularyId: 'plant' },
  { model: 'pottedPlant', x: 5, z: 4.4, vocabularyId: 'plant' },
];

export const CAFE_PLACEMENTS: readonly Placement[] = [
  ...floor,
  ...walls,
  ...counter,
  ...wallDecor,
  ...seating,
];
