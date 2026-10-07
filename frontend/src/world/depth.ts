/**
 * 그리기 순서(depth)입니다.
 * 캐릭터와 서 있는 물체(나무, 가로등, 건물 등)는 땅에 닿는 기준선의 y 좌표를 depth로 써서
 * 아래쪽에 있는 것이 앞에 그려지도록 합니다. 지도 높이가 수천 px을 넘지 않으므로 아래 값과 겹치지 않습니다.
 */
export const DEPTH = {
  backdrop: -1000,
  ground: -500,
  shadow: -100,
  minimapMarker: 9000,
  /** 이 값 이상은 화면 UI 성격의 물체입니다. 미니맵에는 그리지 않습니다. */
  ui: 10000,
  label: 10000,
  hint: 10010,
  minimapFrame: 11000,
} as const;

/** 캐릭터 스프라이트 중심에서 발끝(물리 몸체 아래쪽)까지의 거리입니다. */
export const FEET_OFFSET_Y = 14;

/** 서 있는 물체는 그림 아래쪽 경계보다 이만큼 위를 기준선으로 삼습니다. 바로 옆 칸 캐릭터가 앞에 보이도록 합니다. */
const OBJECT_BASELINE_INSET = 8;

/** 왼쪽 위 y 좌표와 높이로 서 있는 물체의 depth를 구합니다. */
export function standingDepth(topY: number, heightPx: number): number {
  return topY + heightPx - OBJECT_BASELINE_INSET;
}

/** 캐릭터 스프라이트 중심 y 좌표로 depth를 구합니다. */
export function characterDepth(centerY: number): number {
  return centerY + FEET_OFFSET_Y;
}
