import { useFrame } from '@react-three/fiber';
import { useGameStore } from './gameStore';
import { INTERACTION_POINTS } from './interactions';
import { distanceFromPlayer } from './playerPose';

/** 매 프레임 플레이어와 가장 가까운 상호작용 지점을 찾아 저장소에 알린다. */
export function InteractionDetector() {
  useFrame(() => {
    const { phase, sceneId, nearbyInteractionId, setNearbyInteraction } = useGameStore.getState();
    let nearestId: string | null = null;
    let nearestDistance = Infinity;

    if (phase === 'EXPLORE_THIRD_PERSON') {
      for (const point of INTERACTION_POINTS) {
        if (point.sceneId !== sceneId) {
          continue;
        }
        const position = point.getPosition();
        const distance = distanceFromPlayer(position.x, position.z);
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
