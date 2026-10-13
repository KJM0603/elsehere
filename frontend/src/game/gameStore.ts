import { create } from 'zustand';
import type { SceneId } from '../world/scenes';
import { placePlayer } from './playerPose';

/** 명세서 §3.1 카메라·대화 상태 중 프로토타입에서 화면 전환에 쓰는 단계 */
export type GamePhase = 'EXPLORE_THIRD_PERSON' | 'DIALOGUE_FIRST_PERSON' | 'FEEDBACK_OPTIONAL';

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
  rotateCamera: (deltaRadians: number) => void;
  setNearbyInteraction: (interactionId: string | null) => void;
  moveToScene: (sceneId: SceneId, spawn: SpawnPoint) => void;
}

export const useGameStore = create<GameState>((set) => ({
  phase: 'EXPLORE_THIRD_PERSON',
  sceneId: 'street',
  cameraYaw: 0,
  nearbyInteractionId: null,
  rotateCamera: (deltaRadians) => set((state) => ({ cameraYaw: state.cameraYaw + deltaRadians })),
  setNearbyInteraction: (interactionId) => set({ nearbyInteractionId: interactionId }),
  moveToScene: (sceneId, spawn) => {
    placePlayer(spawn.x, spawn.z, spawn.facing);
    set({ sceneId, cameraYaw: 0, nearbyInteractionId: null });
  },
}));
