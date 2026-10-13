import { create } from 'zustand';

/** 명세서 §3.1 카메라·대화 상태 중 프로토타입에서 화면 전환에 쓰는 단계 */
export type GamePhase = 'EXPLORE_THIRD_PERSON' | 'DIALOGUE_FIRST_PERSON' | 'FEEDBACK_OPTIONAL';

interface GameState {
  phase: GamePhase;
  /** 3인칭 카메라가 플레이어 뒤에서 바라보는 방향(라디안). Q/E로 돌린다. */
  cameraYaw: number;
  rotateCamera: (deltaRadians: number) => void;
}

export const useGameStore = create<GameState>((set) => ({
  phase: 'EXPLORE_THIRD_PERSON',
  cameraYaw: 0,
  rotateCamera: (deltaRadians) => set((state) => ({ cameraYaw: state.cameraYaw + deltaRadians })),
}));
