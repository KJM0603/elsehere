import { useFrame } from '@react-three/fiber';
import { useGameStore } from '../game/gameStore';
import { distanceFromPlayer } from '../game/playerPose';
import { isAiExhausted } from '../usage/usageStore';
import { useAmbientGreetingStore } from './ambientGreetingStore';
import { NPC_PROFILES, type NpcId } from './npcProfiles';
import { npcPoses } from './npcPoses';
import { NOTICE_RADIUS, pedestrianStates, setPedestrianMode, STOP_DISTANCE } from './pedestrian';

/** 이 거리 안에 들어오면 행인이 먼저 말을 건다. 다가온 행인이 멈추는 거리보다 조금 멀다. */
const GREETING_RADIUS = STOP_DISTANCE + 0.6;
/** 말을 건 뒤 플레이어가 이만큼 멀어지면 무시한 것으로 본다. */
const IGNORE_RADIUS = 8;
const PEDESTRIANS: NpcId[] = ['alex'];

/**
 * 거리의 행인이 플레이어를 알아보면 다가가게 하고, 말을 걸 거리에 닿으면 먼저 말을 걸게 한다.
 * 말을 건 뒤 지나치면 거절로 처리한다(REQ-05).
 */
export function AmbientTriggerWatcher() {
  useFrame(() => {
    const { phase, sceneId } = useGameStore.getState();
    const { greetingNpcId, cooldownUntil, offerGreeting, dismissGreeting } =
      useAmbientGreetingStore.getState();

    if (greetingNpcId) {
      const pose = npcPoses[greetingNpcId];
      if (
        sceneId !== NPC_PROFILES[greetingNpcId].sceneId ||
        distanceFromPlayer(pose.x, pose.z) > IGNORE_RADIUS
      ) {
        dismissGreeting();
      }
      return;
    }

    // 행인과의 대화는 AI 응답이 필요하므로 사용량이 없으면 대답할 수 없는 말걸기를 하지 않는다.
    if (phase !== 'EXPLORE' || Date.now() < cooldownUntil || isAiExhausted()) {
      return;
    }
    for (const npcId of PEDESTRIANS) {
      if (NPC_PROFILES[npcId].sceneId !== sceneId) {
        continue;
      }
      const pose = npcPoses[npcId];
      const distance = distanceFromPlayer(pose.x, pose.z);
      if (distance <= GREETING_RADIUS) {
        offerGreeting(npcId);
        return;
      }
      const pedestrian = pedestrianStates[npcId];
      if (pedestrian?.mode === 'PATROL' && distance <= NOTICE_RADIUS) {
        setPedestrianMode(pedestrian, 'APPROACH');
      }
    }
  });

  return null;
}
