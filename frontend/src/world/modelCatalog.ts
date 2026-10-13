export interface ModelSpec {
  url: string;
  scale: number;
  /** 충돌 영역의 가로(x)·세로(z) 길이(m). 없으면 플레이어가 통과할 수 있는 장식이다. */
  footprint?: readonly [number, number];
  /**
   * 앉을 수 있는 가구. 앉은 몸의 바닥 기준 높이(m), 가구 중심에서 앞쪽으로 당겨 앉는 거리(m),
   * 모델 정면 대비 앉은 사람이 보는 방향 보정(라디안)
   */
  seat?: { height: number; forwardOffset: number; facingOffset: number };
}

// KayKit City Builder Bits는 미니어처 비율(타일 2m, 벤치 0.4m)이라 Tiny Treats 비율에 맞춰 5배로 키운다.
const CITY_SCALE = 5;

// 건물 모델은 10m 받침 위에 건물이 앉아 있고, 건물 앞면은 받침 가장자리보다 1~1.75m 안쪽이다.
// 충돌 영역은 받침이 아닌 건물 본체에 맞춰 받침 위(문 앞)까지 걸어갈 수 있게 한다.
// 세로 길이는 앞면까지 거리의 두 배다(뒤쪽은 다른 건물·이동 범위에 막혀 상관없다).
export const MODELS = {
  buildingA: { url: '/models/city/building_A.gltf', scale: CITY_SCALE, footprint: [6.1, 8] },
  buildingB: { url: '/models/city/building_B.gltf', scale: CITY_SCALE, footprint: [8.1, 6.5] },
  buildingC: { url: '/models/city/building_C.gltf', scale: CITY_SCALE, footprint: [6.1, 6.5] },
  buildingD: { url: '/models/city/building_D.gltf', scale: CITY_SCALE, footprint: [8.1, 6.5] },
  buildingE: { url: '/models/city/building_E.gltf', scale: CITY_SCALE, footprint: [10.1, 8] },
  buildingF: { url: '/models/city/building_F.gltf', scale: CITY_SCALE, footprint: [10.1, 6.5] },
  buildingG: { url: '/models/city/building_G.gltf', scale: CITY_SCALE, footprint: [10.1, 8] },
  buildingH: { url: '/models/city/building_H.gltf', scale: CITY_SCALE, footprint: [10.1, 6.5] },
  road: { url: '/models/city/road_straight.gltf', scale: CITY_SCALE },
  crosswalk: { url: '/models/city/road_straight_crossing.gltf', scale: CITY_SCALE },
  cityStreetlight: {
    url: '/models/city/streetlight.gltf',
    scale: CITY_SCALE,
    footprint: [0.6, 0.6],
  },
  fireHydrant: { url: '/models/city/firehydrant.gltf', scale: CITY_SCALE, footprint: [0.7, 0.7] },
  trafficLight: {
    url: '/models/city/trafficlight_A.gltf',
    scale: CITY_SCALE,
    footprint: [0.7, 0.7],
  },
  sedan: { url: '/models/city/car_sedan.gltf', scale: CITY_SCALE, footprint: [2.1, 4.7] },
  taxi: { url: '/models/city/car_taxi.gltf', scale: CITY_SCALE, footprint: [2.1, 4.7] },
  hatchback: { url: '/models/city/car_hatchback.gltf', scale: CITY_SCALE, footprint: [2.1, 4.2] },
  stationwagon: {
    url: '/models/city/car_stationwagon.gltf',
    scale: CITY_SCALE,
    footprint: [2.1, 4.7],
  },
  policeCar: { url: '/models/city/car_police.gltf', scale: CITY_SCALE, footprint: [2.1, 4.7] },
  cityBush: { url: '/models/city/bush.gltf', scale: CITY_SCALE, footprint: [1, 1] },
  trashBag: { url: '/models/city/trash_A.gltf', scale: CITY_SCALE },
  fountain: { url: '/models/park/fountain.gltf', scale: 1, footprint: [4, 4] },
  parkTree: { url: '/models/park/tree.gltf', scale: 1, footprint: [1, 1] },
  parkTreeLarge: { url: '/models/park/tree_large.gltf', scale: 1, footprint: [1.2, 1.2] },
  parkBench: {
    url: '/models/park/bench.gltf',
    scale: 1,
    footprint: [2, 1],
    seat: { height: 0.38, forwardOffset: 0.25, facingOffset: 0 },
  },
  streetLantern: { url: '/models/park/street_lantern.gltf', scale: 1, footprint: [0.6, 0.6] },
  hedge: { url: '/models/park/hedge_straight_long.gltf', scale: 1, footprint: [4, 1.5] },
  parkBush: { url: '/models/park/bush.gltf', scale: 1, footprint: [1, 1] },
  flowerA: { url: '/models/park/flower_A.gltf', scale: 1 },
  flowerB: { url: '/models/park/flower_B.gltf', scale: 1 },
  trashcan: { url: '/models/park/trashcan.gltf', scale: 1, footprint: [0.8, 0.8] },
  mailbox: { url: '/models/house/mailbox.gltf', scale: 1, footprint: [0.8, 0.8] },
  doormat: { url: '/models/house/doormat.gltf', scale: 1 },
  cafeFloor: { url: '/models/bakery/floor_wood.gltf', scale: 1 },
  cafeWall: { url: '/models/bakery/wall_panelled_bakery_straight.gltf', scale: 1 },
  cafeWindowWall: { url: '/models/bakery/wall_panelled_bakery_window_large.gltf', scale: 1 },
  cafeCornerWall: { url: '/models/bakery/wall_panelled_bakery_corner_inner.gltf', scale: 1 },
  cafeDoorway: { url: '/models/bakery/wall_panelled_bakery_doorway.gltf', scale: 1 },
  countertop: {
    url: '/models/bakery/countertop_straight_A_large.gltf',
    scale: 1,
    footprint: [2, 1.5],
  },
  counterTable: { url: '/models/bakery/counter_table.gltf', scale: 1, footprint: [2, 1.5] },
  displayCase: { url: '/models/bakery/display_case_long.gltf', scale: 1, footprint: [2, 1.35] },
  coffeeMachine: { url: '/models/bakery/coffee_machine.gltf', scale: 1 },
  cashRegister: { url: '/models/bakery/cash_register.gltf', scale: 1 },
  wallShelf: { url: '/models/bakery/wall_shelf_bakery_A.gltf', scale: 1 },
  wallSign: { url: '/models/bakery/wall_sign_large.gltf', scale: 1 },
  roundTable: { url: '/models/bakery/table_round_A.gltf', scale: 1, footprint: [1.4, 1.4] },
  chair: {
    url: '/models/bakery/chair.gltf',
    scale: 1,
    footprint: [0.8, 0.8],
    seat: { height: 0.38, forwardOffset: 0.25, facingOffset: 0 },
  },
  mug: { url: '/models/bakery/mug_A_blue.gltf', scale: 1 },
  cupStack: { url: '/models/bakery/coffee_cup_takeaway_stacked.gltf', scale: 1 },
  rug: { url: '/models/bakery/rug.gltf', scale: 1 },
  pastryStand: { url: '/models/bakery/pastry_stand_A_decorated.gltf', scale: 1 },
  croissant: { url: '/models/goods/croissant.gltf', scale: 1 },
  cake: { url: '/models/goods/cake_strawberry.gltf', scale: 1 },
  muffin: { url: '/models/goods/muffin.gltf', scale: 1 },
  donut: { url: '/models/goods/donut_pink.gltf', scale: 1 },
  cupcake: { url: '/models/goods/cupcake.gltf', scale: 1 },
  pottedPlant: {
    url: '/models/plants/monstera_plant_large_potted.gltf',
    scale: 0.6,
    footprint: [1, 1],
  },
} as const satisfies Record<string, ModelSpec>;

export type ModelName = keyof typeof MODELS;
