import { npcPoses } from '../npc/npcPoses';
import { startDialogue } from '../npc/startDialogue';
import { CAFE_EXIT, CAFE_SPAWN } from '../world/cafeLayout';
import type { SceneId } from '../world/scenes';
import { SEATS } from '../world/seats';
import { boardTaxi, currentTaxi, useTaxiRideStore } from '../vehicles/taxiRide';
import { CAFE_FRONT } from '../world/streetLayout';
import { useGameStore } from './gameStore';

export interface InteractionPoint {
  id: string;
  sceneId: SceneId;
  /** 걸어 다니는 NPC처럼 위치가 바뀔 수 있어 매번 계산한다. */
  getPosition: () => { x: number; z: number };
  /** 이 거리(m) 안에 들어오면 안내가 뜬다. */
  radius: number;
  /** 문처럼 걸어 들어가기만 해도 실행되는 거리(m). 없으면 F키로만 실행한다. */
  walkInRadius?: number;
  /** 지금 쓸 수 있는 상호작용인지(예: 택시가 정류장에 서 있을 때만). 없으면 항상 쓸 수 있다. */
  isAvailable?: () => boolean;
  label: string;
  run: () => void;
}

const FACING_NORTH = Math.PI;
const FACING_SOUTH = 0;

// 카운터 앞, 직원 정면에서 말을 걸 수 있다.
const EMMA_TALK_SPOT = { x: npcPoses.emma.x, z: -0.9 };

export const INTERACTION_POINTS: InteractionPoint[] = [
  {
    id: 'enter-cafe',
    sceneId: 'street',
    // 출입문 바로 앞. 문으로 걸어 들어가면 바로 입장한다.
    getPosition: () => ({ x: CAFE_FRONT.x, z: CAFE_FRONT.z + 0.3 }),
    radius: 2.2,
    walkInRadius: 0.45,
    label: '카페 들어가기',
    run: () =>
      useGameStore
        .getState()
        .moveToScene('cafe', { x: CAFE_SPAWN.x, z: CAFE_SPAWN.z, facing: FACING_NORTH }),
  },
  {
    id: 'exit-cafe',
    sceneId: 'cafe',
    getPosition: () => CAFE_EXIT,
    radius: 1.2,
    walkInRadius: 0.5,
    label: '거리로 나가기',
    run: () =>
      useGameStore
        .getState()
        .moveToScene('street', { x: CAFE_FRONT.x, z: CAFE_FRONT.z + 3.2, facing: FACING_SOUTH }),
  },
  {
    id: 'talk-emma',
    sceneId: 'cafe',
    getPosition: () => EMMA_TALK_SPOT,
    radius: 1.6,
    label: 'Emma에게 말 걸기',
    run: () => startDialogue('emma', 'PLAYER_INITIATED'),
  },
  {
    id: 'talk-alex',
    sceneId: 'street',
    getPosition: () => npcPoses.alex,
    radius: 2.2,
    label: 'Alex에게 말 걸기',
    run: () => startDialogue('alex', 'PLAYER_INITIATED'),
  },
];

// 정차한 택시의 인도 쪽 문 앞에서 탄다.
INTERACTION_POINTS.push({
  id: 'board-taxi',
  sceneId: 'street',
  getPosition: () => ({ x: currentTaxi().x, z: -5.6 }),
  radius: 2.4,
  isAvailable: () => !useTaxiRideStore.getState().isDriving,
  label: '택시 타기',
  run: boardTaxi,
});

// 의자·벤치마다 앉기 상호작용을 둔다.
for (const seat of SEATS) {
  INTERACTION_POINTS.push({
    id: `sit-${seat.id}`,
    sceneId: seat.sceneId,
    getPosition: () => seat,
    radius: 1.3,
    label: seat.label,
    run: () => useGameStore.getState().sitDown(seat),
  });
}

/** 앉아 있는 동안에만 쓰는 일어나기. 장면과 상관없이 현재 자리에서 실행한다. */
export const STAND_UP_INTERACTION_ID = 'stand-up';

const STAND_UP_INTERACTION: InteractionPoint = {
  id: STAND_UP_INTERACTION_ID,
  sceneId: 'street',
  getPosition: () => ({ x: 0, z: 0 }),
  radius: 0,
  label: '일어나기',
  run: () => useGameStore.getState().standUp(),
};

export function findInteraction(interactionId: string | null): InteractionPoint | undefined {
  if (interactionId === STAND_UP_INTERACTION_ID) {
    return STAND_UP_INTERACTION;
  }
  return INTERACTION_POINTS.find((point) => point.id === interactionId);
}
