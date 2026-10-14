/*
 * 정류장 두 곳을 오가는 택시의 순수 이동 규칙. 택시는 주행 차선과 겹치지 않도록
 * 북쪽 가장자리 차선으로 달리고, 목적지에 가까워지면 속도를 줄여 멈춘다.
 */

/** 택시가 달리고 서는 북쪽 가장자리 차선 */
export const TAXI_LANE_Z = -3.95;

export interface TaxiStand {
  name: string;
  x: number;
}

// 정류장 이름은 예시 콘텐츠다.
export const TAXI_STANDS: readonly TaxiStand[] = [
  { name: '카페 앞', x: 22 },
  { name: '서쪽 상점가', x: -50 },
];

const CRUISE_SPEED = 8;
/** 목적지까지 남은 거리에 곱해 감속 속도를 정한다. */
const ARRIVAL_SLOWDOWN = 1.2;
const MIN_APPROACH_SPEED = 0.8;
const ARRIVAL_TOLERANCE = 0.05;

export interface TaxiState {
  x: number;
  /** 바라보는 방향(라디안). 동쪽 π/2, 서쪽 -π/2 */
  facing: number;
  standIndex: number;
  /** 달리는 중이면 목적지 정류장 번호, 서 있으면 null */
  destinationIndex: number | null;
}

export function initialTaxiState(): TaxiState {
  return { x: TAXI_STANDS[0].x, facing: -Math.PI / 2, standIndex: 0, destinationIndex: null };
}

/** 지금 정류장이 아닌 다른 정류장으로 출발한다. */
export function departTaxi(state: TaxiState): TaxiState {
  const destinationIndex = (state.standIndex + 1) % TAXI_STANDS.length;
  const direction = Math.sign(TAXI_STANDS[destinationIndex].x - state.x);
  return { ...state, destinationIndex, facing: direction >= 0 ? Math.PI / 2 : -Math.PI / 2 };
}

/**
 * 한 프레임만큼 목적지로 다가가고, 도착하면 정류장에 선다. 택시는 손님을 태웠을 때만 달리고
 * 가장자리 차선은 다른 차와 겹치지 않아 앞을 막는 것을 따로 살피지 않는다.
 */
export function advanceTaxi(state: TaxiState, delta: number): TaxiState {
  if (state.destinationIndex === null) {
    return state;
  }
  const targetX = TAXI_STANDS[state.destinationIndex].x;
  const remaining = targetX - state.x;
  if (Math.abs(remaining) <= ARRIVAL_TOLERANCE) {
    return { ...state, x: targetX, standIndex: state.destinationIndex, destinationIndex: null };
  }
  const speed = Math.max(
    MIN_APPROACH_SPEED,
    Math.min(CRUISE_SPEED, Math.abs(remaining) * ARRIVAL_SLOWDOWN),
  );
  const step = Math.min(Math.abs(remaining), speed * delta);
  return { ...state, x: state.x + Math.sign(remaining) * step };
}
