import { useConversationStore } from '../conversation/conversationStore';
import { useGameStore, type DialogueTrigger } from '../game/gameStore';
import { placePlayer, playerPose } from '../game/playerPose';
import { NPC_PROFILES, type NpcId } from './npcProfiles';
import { npcPoses } from './npcPoses';

/**
 * NPC와 1:1 대화를 시작한다(REQ-04). 플레이어를 NPC 정면에 세워 1인칭 카메라가
 * NPC 얼굴을 보게 하고, 대화 단계에서는 이동 입력을 받지 않는다.
 */
export function startDialogue(npcId: NpcId, trigger: DialogueTrigger) {
  const { phase, enterDialogue } = useGameStore.getState();
  if (phase !== 'EXPLORE_THIRD_PERSON') {
    return;
  }
  const profile = NPC_PROFILES[npcId];
  const npc = npcPoses[npcId];

  if (profile.turnsToPlayer) {
    npc.facing = Math.atan2(playerPose.x - npc.x, playerPose.z - npc.z);
  }
  const standX = npc.x + Math.sin(npc.facing) * profile.conversationDistance;
  const standZ = npc.z + Math.cos(npc.facing) * profile.conversationDistance;
  placePlayer(standX, standZ, npc.facing + Math.PI);

  // 대화를 마치면 플레이어 등 뒤에서 NPC 쪽을 보는 3인칭으로 돌아오도록 카메라 방향을 맞춘다.
  useGameStore.setState({ cameraYaw: npc.facing });
  enterDialogue(npcId, trigger);
  void useConversationStore.getState().begin(npcId, trigger);
}
