import { create } from 'zustand';
import type { NpcId } from '../npc/npcProfiles';
import type { SceneId } from '../world/scenes';
import type { Seat } from '../world/seats';
import { placePlayer } from './playerPose';

/**
 * 명세서 §3.1 카메라·대화 상태 중 프로토타입에서 화면 전환에 쓰는 단계.
 * 명세서의 EXPLORE_THIRD_PERSON은 탐험 중 시점 전환을 허용하면서 EXPLORE로 바꾸고,
 * 시점은 viewMode로 따로 둔다. NPC 1:1 대화는 항상 1인칭이다. RIDING_TAXI는 택시에 탄 동안이다.
 */
export type GamePhase = 'EXPLORE' | 'DIALOGUE_FIRST_PERSON' | 'FEEDBACK_OPTIONAL' | 'RIDING_TAXI';

/** 탐험 중 시점. V키로 바꾼다. */
export type ViewMode = 'THIRD_PERSON' | 'FIRST_PERSON';

/** 대화가 시작된 계기. 명세서 API-03의 trigger에 해당한다. */
export type DialogueTrigger = 'PLAYER_INITIATED' | 'AMBIENT_TRIGGER';

/**
 * 카메라가 내려다보는 각도의 범위(라디안, 양수가 아래). 3인칭은 플레이어 위에서 내려다보고,
 * 1인칭은 위아래를 둘러볼 수 있다.
 */
const PITCH_RANGES: Record<ViewMode, { min: number; max: number }> = {
  THIRD_PERSON: { min: 0.08, max: 1.2 },
  FIRST_PERSON: { min: -1.0, max: 1.2 },
};
const DEFAULT_PITCHES: Record<ViewMode, number> = { THIRD_PERSON: 0.45, FIRST_PERSON: 0.05 };

export interface SpawnPoint {
  x: number;
  z: number;
  facing: number;
}

interface GameState {
  phase: GamePhase;
  sceneId: SceneId;
  /** 카메라가 플레이어 뒤에서 바라보는 방향(라디안). 마우스 좌우로 돌린다. */
  cameraYaw: number;
  /** 카메라가 내려다보는 각도(라디안). 마우스 위아래로 바꾼다. */
  cameraPitch: number;
  /** 마우스가 게임 화면에 잠겨 시점 회전에 쓰이는 중인지 */
  isPointerLocked: boolean;
  /** 브라우저가 마우스 잠금을 거절했는지. 그러면 마우스를 누른 채 끌어서 시점을 돌린다. */
  isPointerLockUnavailable: boolean;
  viewMode: ViewMode;
  /** 플레이어 근처에서 F키로 실행할 수 있는 상호작용 ID */
  nearbyInteractionId: string | null;
  activeNpcId: NpcId | null;
  dialogueTrigger: DialogueTrigger | null;
  /** 앉아 있는 의자·벤치. 앉아 있는 동안 이동하지 않고 둘러보기만 한다. */
  seatedAt: Seat | null;
  rotateCamera: (deltaYaw: number, deltaPitch: number) => void;
  setPointerLocked: (isLocked: boolean) => void;
  markPointerLockUnavailable: () => void;
  toggleViewMode: () => void;
  sitDown: (seat: Seat) => void;
  standUp: () => void;
  setNearbyInteraction: (interactionId: string | null) => void;
  moveToScene: (sceneId: SceneId, spawn: SpawnPoint) => void;
  enterDialogue: (npcId: NpcId, trigger: DialogueTrigger) => void;
  /** 대화를 닫는다. 피드백을 보여줄 때는 탐험 전에 FEEDBACK_OPTIONAL 단계를 거친다. */
  leaveDialogue: (nextPhase?: 'EXPLORE' | 'FEEDBACK_OPTIONAL') => void;
  closeFeedback: () => void;
}

export const useGameStore = create<GameState>((set) => ({
  phase: 'EXPLORE',
  sceneId: 'street',
  cameraYaw: 0,
  cameraPitch: DEFAULT_PITCHES.THIRD_PERSON,
  isPointerLocked: false,
  isPointerLockUnavailable: false,
  viewMode: 'THIRD_PERSON',
  nearbyInteractionId: null,
  activeNpcId: null,
  dialogueTrigger: null,
  seatedAt: null,
  rotateCamera: (deltaYaw, deltaPitch) =>
    set((state) => {
      const range = PITCH_RANGES[state.viewMode];
      return {
        cameraYaw: state.cameraYaw + deltaYaw,
        cameraPitch: Math.min(range.max, Math.max(range.min, state.cameraPitch + deltaPitch)),
      };
    }),
  setPointerLocked: (isLocked) => set({ isPointerLocked: isLocked }),
  markPointerLockUnavailable: () => set({ isPointerLocked: false, isPointerLockUnavailable: true }),
  toggleViewMode: () =>
    set((state) => {
      const viewMode = state.viewMode === 'THIRD_PERSON' ? 'FIRST_PERSON' : 'THIRD_PERSON';
      return { viewMode, cameraPitch: DEFAULT_PITCHES[viewMode] };
    }),
  setNearbyInteraction: (interactionId) => set({ nearbyInteractionId: interactionId }),
  sitDown: (seat) => {
    placePlayer(seat.x, seat.z, seat.facing);
    // 앉으면 카메라가 앉은 사람 뒤에서 같은 방향을 보게 한다.
    set({ seatedAt: seat, cameraYaw: seat.facing + Math.PI, nearbyInteractionId: null });
  },
  standUp: () =>
    set((state) => {
      const seat = state.seatedAt;
      if (!seat) {
        return state;
      }
      placePlayer(seat.standX, seat.standZ, seat.facing + Math.PI);
      return { seatedAt: null };
    }),
  moveToScene: (sceneId, spawn) => {
    placePlayer(spawn.x, spawn.z, spawn.facing);
    set({ sceneId, cameraYaw: 0, nearbyInteractionId: null, seatedAt: null });
  },
  enterDialogue: (npcId, trigger) =>
    set({
      phase: 'DIALOGUE_FIRST_PERSON',
      activeNpcId: npcId,
      dialogueTrigger: trigger,
      nearbyInteractionId: null,
    }),
  leaveDialogue: (nextPhase = 'EXPLORE') =>
    set({ phase: nextPhase, activeNpcId: null, dialogueTrigger: null }),
  closeFeedback: () => set({ phase: 'EXPLORE' }),
}));
