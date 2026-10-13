import { useFrame } from '@react-three/fiber';
import { useAmbientGreetingStore } from '../npc/ambientGreetingStore';
import { useGameStore } from './gameStore';
import { INTERACTION_POINTS, STAND_UP_INTERACTION_ID } from './interactions';
import { distanceFromPlayer } from './playerPose';

/** 매 프레임 플레이어와 가장 가까운 상호작용 지점을 찾아 저장소에 알린다. */
export function InteractionDetector() {
  useFrame(() => {
    const { phase, sceneId, seatedAt, nearbyInteractionId, setNearbyInteraction } =
      useGameStore.getState();
    let nearestId: string | null = null;
    let nearestDistance = Infinity;

    if (seatedAt) {
      if (nearbyInteractionId !== STAND_UP_INTERACTION_ID) {
        setNearbyInteraction(STAND_UP_INTERACTION_ID);
      }
      return;
    }

    // 행인이 먼저 말을 건 동안에는 대답하기/무시하기 선택지가 F키를 쓴다.
    const isBeingGreeted = useAmbientGreetingStore.getState().greetingNpcId !== null;

    if (phase === 'EXPLORE' && !isBeingGreeted) {
      for (const point of INTERACTION_POINTS) {
        if (point.sceneId !== sceneId || point.isAvailable?.() === false) {
          continue;
        }
        const position = point.getPosition();
        const distance = distanceFromPlayer(position.x, position.z);
        if (point.walkInRadius !== undefined && distance <= point.walkInRadius) {
          point.run();
          return;
        }
        if (distance <= point.radius && distance < nearestDistance) {
          nearestId = point.id;
          nearestDistance = distance;
        }
      }
    }

    if (nearestId !== nearbyInteractionId) {
      setNearbyInteraction(nearestId);
    }
  });

  return null;
}
