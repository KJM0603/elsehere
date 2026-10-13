export interface ModelSpec {
  url: string;
  scale: number;
  /** 충돌 영역의 가로(x)·세로(z) 길이(m). 없으면 플레이어가 통과할 수 있는 장식이다. */
  footprint?: readonly [number, number];
}

// KayKit City Builder Bits는 미니어처 비율(타일 2m, 벤치 0.4m)이라 Tiny Treats 비율에 맞춰 5배로 키운다.
const CITY_SCALE = 5;

export const MODELS = {
  buildingA: { url: '/models/city/building_A.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingB: { url: '/models/city/building_B.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingC: { url: '/models/city/building_C.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingD: { url: '/models/city/building_D.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingE: { url: '/models/city/building_E.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingF: { url: '/models/city/building_F.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingG: { url: '/models/city/building_G.gltf', scale: CITY_SCALE, footprint: [10, 10] },
  buildingH: { url: '/models/city/building_H.gltf', scale: CITY_SCALE, footprint: [10, 10] },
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
  cityBush: { url: '/models/city/bush.gltf', scale: CITY_SCALE, footprint: [1, 1] },
  trashBag: { url: '/models/city/trash_A.gltf', scale: CITY_SCALE },
  fountain: { url: '/models/park/fountain.gltf', scale: 1, footprint: [4, 4] },
  parkTree: { url: '/models/park/tree.gltf', scale: 1, footprint: [1, 1] },
  parkTreeLarge: { url: '/models/park/tree_large.gltf', scale: 1, footprint: [1.2, 1.2] },
  parkBench: { url: '/models/park/bench.gltf', scale: 1, footprint: [2, 1] },
  streetLantern: { url: '/models/park/street_lantern.gltf', scale: 1, footprint: [0.6, 0.6] },
  hedge: { url: '/models/park/hedge_straight_long.gltf', scale: 1, footprint: [4, 1.5] },
  parkBush: { url: '/models/park/bush.gltf', scale: 1, footprint: [1, 1] },
  flowerA: { url: '/models/park/flower_A.gltf', scale: 1 },
  flowerB: { url: '/models/park/flower_B.gltf', scale: 1 },
  trashcan: { url: '/models/park/trashcan.gltf', scale: 1, footprint: [0.8, 0.8] },
  mailbox: { url: '/models/house/mailbox.gltf', scale: 1, footprint: [0.8, 0.8] },
  doormat: { url: '/models/house/doormat.gltf', scale: 1 },
} as const satisfies Record<string, ModelSpec>;

export type ModelName = keyof typeof MODELS;
