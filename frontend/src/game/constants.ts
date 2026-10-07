// 여러 모듈이 함께 사용하는 고정 값입니다. 키 이름을 바꾸면 사용하는 모든 모듈을 함께 수정해야 합니다.

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 640;
export const TILE_SIZE = 32;
export const PLAYER_SPEED = 140;

export const SCENE_KEYS = {
  boot: 'BootScene',
  town: 'TownScene',
  interior: 'InteriorScene',
} as const;

export const PLACE_IDS = ['cafe', 'restaurant', 'hospital', 'store'] as const;

export const NPC_IDS = [
  'guide',
  'passerby',
  'barista',
  'cafe_guest',
  'waiter',
  'receptionist',
  'doctor',
  'clerk',
] as const;

/** 캐릭터 스프라이트 시트 키는 `char-${CharacterId}` 형식입니다. */
export const CHARACTER_IDS = ['player', ...NPC_IDS] as const;

/**
 * 캐릭터 스프라이트 시트 규격입니다.
 * - 프레임 크기: TILE_SIZE x TILE_SIZE
 * - 3열(걷기 프레임 0, 1, 2. 1번이 정지 자세) x 4행(DIRECTIONS 순서)
 * - 프레임 이름은 0부터 11까지의 숫자입니다. (행 * 3 + 열)
 * - 걷기 애니메이션 키: `${textureKey}-walk-${direction}`
 */
export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;
export const CHARACTER_FRAME_COLUMNS = 3;

/** 건물 외관 텍스처 키는 `building-${PlaceId}` 형식이며 크기는 아래와 같습니다. */
export const BUILDING_SIZE_TILES = { width: 6, height: 5 } as const;
/** 건물 왼쪽 위 기준 출입문 타일 위치입니다. 출입문은 건물 맨 아래 줄에 있습니다. */
export const BUILDING_DOOR_OFFSET = { x: 3, y: 4 } as const;

export interface TileLegendEntry {
  /** 이 칸에 그릴 텍스처 키입니다. 바닥 위에 올리는 물체라면 base 위에 겹쳐 그립니다. */
  texture: string;
  /** 바닥 텍스처 키입니다. 지정하지 않으면 texture 자체가 바닥입니다. */
  base?: string;
  solid: boolean;
}

/**
 * 마을 지도 문자 범례입니다. 모든 텍스처는 TILE_SIZE 정사각형입니다.
 * 분수대(obj-fountain)는 예외로 2x2 타일(64x64) 크기이며 'O' 문자가 왼쪽 위 칸을 뜻합니다.
 * 'O' 오른쪽과 아래 칸은 'o'로 표기하며, 분수대가 덮는 영역 전체가 막혀 있습니다.
 */
export const TOWN_TILE_LEGEND: Record<string, TileLegendEntry> = {
  g: { texture: 'tile-grass', solid: false },
  f: { texture: 'tile-grass-flowers', solid: false },
  p: { texture: 'tile-plaza', solid: false },
  r: { texture: 'tile-road', solid: false },
  s: { texture: 'tile-sidewalk', solid: false },
  w: { texture: 'tile-water', solid: true },
  T: { texture: 'obj-tree', base: 'tile-grass', solid: true },
  b: { texture: 'obj-bush', base: 'tile-grass', solid: true },
  F: { texture: 'obj-fence', base: 'tile-grass', solid: true },
  B: { texture: 'obj-bench', base: 'tile-plaza', solid: true },
  L: { texture: 'obj-lamp', base: 'tile-sidewalk', solid: true },
  O: { texture: 'obj-fountain', base: 'tile-plaza', solid: true },
  o: { texture: 'tile-plaza', solid: true },
};

/**
 * 실내 지도 문자 범례입니다. '.' 칸에는 장소별 floorTexture를 사용하며,
 * 물체의 base가 'floor'이면 해당 장소의 floorTexture 위에 그립니다.
 * 'E'는 출구 칸입니다. 플레이어가 밟으면 마을로 돌아갑니다.
 */
export const INTERIOR_FLOOR = 'floor';
export const INTERIOR_TILE_LEGEND: Record<string, TileLegendEntry> = {
  '#': { texture: 'tile-wall', solid: true },
  '.': { texture: INTERIOR_FLOOR, solid: false },
  E: { texture: 'tile-exit-mat', solid: false },
  C: { texture: 'obj-counter', base: INTERIOR_FLOOR, solid: true },
  R: { texture: 'obj-register', base: INTERIOR_FLOOR, solid: true },
  t: { texture: 'obj-table', base: INTERIOR_FLOOR, solid: true },
  h: { texture: 'obj-chair', base: INTERIOR_FLOOR, solid: false },
  b: { texture: 'obj-bed', base: INTERIOR_FLOOR, solid: true },
  S: { texture: 'obj-shelf', base: INTERIOR_FLOOR, solid: true },
  P: { texture: 'obj-plant', base: INTERIOR_FLOOR, solid: true },
  K: { texture: 'obj-fridge', base: INTERIOR_FLOOR, solid: true },
  D: { texture: 'obj-desk', base: INTERIOR_FLOOR, solid: true },
  M: { texture: 'obj-coffee-machine', base: INTERIOR_FLOOR, solid: true },
  W: { texture: 'obj-window', base: 'tile-wall', solid: true },
};

/** 실내 바닥 텍스처 키입니다. PlaceDefinition.floorTexture에 사용합니다. */
export const FLOOR_TEXTURES = ['floor-wood', 'floor-tile', 'floor-checker', 'floor-carpet'] as const;

/** 아트 모듈이 반드시 생성해야 하는 TILE_SIZE 정사각형 텍스처 목록입니다. */
export const TILE_TEXTURE_KEYS = [
  'tile-grass',
  'tile-grass-flowers',
  'tile-plaza',
  'tile-road',
  'tile-sidewalk',
  'tile-water',
  'tile-wall',
  'tile-exit-mat',
  ...FLOOR_TEXTURES,
  'obj-tree',
  'obj-bush',
  'obj-fence',
  'obj-bench',
  'obj-lamp',
  'obj-counter',
  'obj-register',
  'obj-table',
  'obj-chair',
  'obj-bed',
  'obj-shelf',
  'obj-plant',
  'obj-fridge',
  'obj-desk',
  'obj-coffee-machine',
  'obj-window',
] as const;

/** 그 밖에 아트 모듈이 생성해야 하는 텍스처입니다. */
export const SPECIAL_TEXTURE_KEYS = {
  fountain: 'obj-fountain', // 64x64
  interactBubble: 'ui-interact-bubble', // 16x16, NPC 머리 위 말풍선 아이콘
  shadow: 'fx-shadow', // 24x8, 캐릭터 발밑 그림자
} as const;

export const UI_LOCK_REASONS = {
  dialogue: 'dialogue',
  notebook: 'notebook',
  help: 'help',
  title: 'title',
  map: 'map',
} as const;
