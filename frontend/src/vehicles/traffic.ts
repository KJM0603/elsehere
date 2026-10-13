/*
 * 거리 도로를 오가는 차량의 순수 이동 규칙. 미국식 우측통행으로 동쪽행은 남쪽 차선,
 * 서쪽행은 북쪽 차선을 달린다. 앞에 사람이나 차가 있으면 멈춰 기다린다.
 */

export type Lane = 'EASTBOUND' | 'WESTBOUND';

export const LANE_Z: Record<Lane, number> = { EASTBOUND: 1.8, WESTBOUND: -1.8 };
const LANE_DIRECTION: Record<Lane, 1 | -1> = { EASTBOUND: 1, WESTBOUND: -1 };

/** 화면 밖에서 반대편으로 돌아오는 x 구간 */
export const ROAD_LOOP = { minX: -80, maxX: 80 };
/** 이 거리(m) 안 같은 차선 앞쪽에 무언가 있으면 멈춘다. */
const STOPPING_DISTANCE = 7;
/** 차선 중심에서 이 거리(m) 안에 있는 사람은 차선 위에 있다고 본다. */
const LANE_HALF_WIDTH = 1.9;
const ACCELERATION = 4;
const BRAKING = 12;

export interface CarState {
  lane: Lane;
  x: number;
  speed: number;
  cruiseSpeed: number;
}

export interface Obstacle {
  x: number;
  z: number;
}

export function headingOf(lane: Lane): number {
  return LANE_DIRECTION[lane] === 1 ? Math.PI / 2 : -Math.PI / 2;
}

/** 진행 방향으로 잰 앞쪽 거리. 뒤에 있으면 음수다. */
function distanceAhead(car: CarState, x: number): number {
  return (x - car.x) * LANE_DIRECTION[car.lane];
}

export function isPathBlocked(car: CarState, obstacles: readonly Obstacle[]): boolean {
  return obstacles.some((obstacle) => {
    const isInLane = Math.abs(obstacle.z - LANE_Z[car.lane]) <= LANE_HALF_WIDTH;
    const ahead = distanceAhead(car, obstacle.x);
    return isInLane && ahead > 0 && ahead <= STOPPING_DISTANCE;
  });
}

/** 한 프레임 동안 속도를 조절하고 앞으로 나아간다. 도로 끝을 지나면 반대편에서 다시 들어온다. */
export function advanceCar(car: CarState, obstacles: readonly Obstacle[], delta: number): CarState {
  const targetSpeed = isPathBlocked(car, obstacles) ? 0 : car.cruiseSpeed;
  const speed =
    car.speed < targetSpeed
      ? Math.min(targetSpeed, car.speed + ACCELERATION * delta)
      : Math.max(targetSpeed, car.speed - BRAKING * delta);

  let x = car.x + speed * LANE_DIRECTION[car.lane] * delta;
  if (x > ROAD_LOOP.maxX) {
    x = ROAD_LOOP.minX;
  } else if (x < ROAD_LOOP.minX) {
    x = ROAD_LOOP.maxX;
  }
  return { ...car, x, speed };
}
