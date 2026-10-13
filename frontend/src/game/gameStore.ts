import { create } from 'zustand';
import type { NpcId } from '../npc/npcProfiles';
import type { SceneId } from '../world/scenes';
import { placePlayer } from './playerPose';

/** 명세서 §3.1 카메라·대화 상태 중 프로토타입에서 화면 전환에 쓰는 단계 */
export type GamePhase = 'EXPLORE_THIRD_PERSON' | 'DIALOGUE_FIRST_PERSON' | 'FEEDBACK_OPTIONAL';

/** 대화가 시작된 계기. 명세서 API-03의 trigger에 해당한다. */
export type DialogueTrigger = 'PLAYER_INITIATED' | 'AMBIENT_TRIGGER';

export interface SpawnPoint {
  x: number;
  z: number;
  facing: number;
}

interface GameState {
  phase: GamePhase;
  sceneId: SceneId;
  /** 3인칭 카메라가 플레이어 뒤에서 바라보는 방향(라디안). Q/E로 돌린다. */
  cameraYaw: number;
  /** 플레이어 근처에서 F키로 실행할 수 있는 상호작용 ID */
  nearbyInteractionId: string | null;
  activeNpcId: NpcId | null;
  dialogueTrigger: DialogueTrigger | null;
  rotateCamera: (deltaRadians: number) => void;
  setNearbyInteraction: (interactionId: string | null) => void;
  moveToScene: (sceneId: SceneId, spawn: SpawnPoint) => void;
  enterDialogue: (npcId: NpcId, trigger: DialogueTrigger) => void;
  /** 대화를 닫는다. 피드백을 보여줄 때는 탐험 전에 FEEDBACK_OPTIONAL 단계를 거친다. */
  leaveDialogue: (nextPhase?: 'EXPLORE_THIRD_PERSON' | 'FEEDBACK_OPTIONAL') => void;
  closeFeedback: () => void;
}

export const useGameStore = create<GameState>((set) => ({
  phase: 'EXPLORE_THIRD_PERSON',
  sceneId: 'street',
  cameraYaw: 0,
  nearbyInteractionId: null,
  activeNpcId: null,
  dialogueTrigger: null,
  rotateCamera: (deltaRadians) => set((state) => ({ cameraYaw: state.cameraYaw + deltaRadians })),
  setNearbyInteraction: (interactionId) => set({ nearbyInteractionId: interactionId }),
  moveToScene: (sceneId, spawn) => {
    placePlayer(spawn.x, spawn.z, spawn.facing);
    set({ sceneId, cameraYaw: 0, nearbyInteractionId: null });
  },
  enterDialogue: (npcId, trigger) =>
    set({
      phase: 'DIALOGUE_FIRST_PERSON',
      activeNpcId: npcId,
      dialogueTrigger: trigger,
      nearbyInteractionId: null,
    }),
  leaveDialogue: (nextPhase = 'EXPLORE_THIRD_PERSON') =>
    set({ phase: nextPhase, activeNpcId: null, dialogueTrigger: null }),
  closeFeedback: () => set({ phase: 'EXPLORE_THIRD_PERSON' }),
}));
