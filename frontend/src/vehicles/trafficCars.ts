import { useGameStore } from '../game/gameStore';
import { playerPose } from '../game/playerPose';
import { npcPoses } from '../npc/npcPoses';
import { MODELS, type ModelName } from '../world/modelCatalog';
import type { BoxCollider } from '../world/placement';
import { advanceCar, LANE_Z, type CarState, type Obstacle } from './traffic';

export interface TrafficCar {
  id: string;
  model: ModelName;
  /** 매 프레임 바뀌는 주행 상태. 렌더링을 일으키지 않도록 변경 가능한 값으로 둔다. */
  state: CarState;
}

// 같은 차선은 같은 속도로 달려 서로 따라잡지 않게 한다.
const EAST_SPEED = 6;
const WEST_SPEED = 6.5;

export const TRAFFIC_CARS: TrafficCar[] = [
  {
    id: 'east-sedan',
    model: 'sedan',
    state: { lane: 'EASTBOUND', x: -45, speed: EAST_SPEED, cruiseSpeed: EAST_SPEED },
  },
  {
    id: 'east-wagon',
    model: 'stationwagon',
    state: { lane: 'EASTBOUND', x: 15, speed: EAST_SPEED, cruiseSpeed: EAST_SPEED },
  },
  {
    id: 'west-hatchback',
    model: 'hatchback',
    state: { lane: 'WESTBOUND', x: 40, speed: WEST_SPEED, cruiseSpeed: WEST_SPEED },
  },
  {
    id: 'west-police',
    model: 'policeCar',
    state: { lane: 'WESTBOUND', x: -20, speed: WEST_SPEED, cruiseSpeed: WEST_SPEED },
  },
];

/** 달리는 차를 플레이어 충돌 판정에 넣기 위한 현재 위치의 사각형(차는 x축 방향으로 놓인다) */
export function trafficCarColliders(): BoxCollider[] {
  return TRAFFIC_CARS.map((car) => {
    const spec = MODELS[car.model];
    const [width, length] = 'footprint' in spec ? spec.footprint : [2, 4];
    const z = LANE_Z[car.state.lane];
    return {
      minX: car.state.x - length / 2,
      maxX: car.state.x + length / 2,
      minZ: z - width / 2,
      maxZ: z + width / 2,
    };
  });
}

/** 이 차 앞을 막을 수 있는 것: 거리에 있는 플레이어, 길을 건너는 행인, 다른 차들 */
function obstaclesFor(car: TrafficCar): Obstacle[] {
  const obstacles: Obstacle[] = [{ x: npcPoses.alex.x, z: npcPoses.alex.z }];
  if (useGameStore.getState().sceneId === 'street') {
    obstacles.push({ x: playerPose.x, z: playerPose.z });
  }
  for (const other of TRAFFIC_CARS) {
    if (other !== car) {
      obstacles.push({ x: other.state.x, z: LANE_Z[other.state.lane] });
    }
  }
  return obstacles;
}

/** 한 프레임만큼 차를 움직이고 갱신된 상태를 돌려준다. */
export function stepTrafficCar(carId: string, delta: number): CarState | undefined {
  const car = TRAFFIC_CARS.find((candidate) => candidate.id === carId);
  if (!car) {
    return undefined;
  }
  car.state = advanceCar(car.state, obstaclesFor(car), delta);
  return car.state;
}
