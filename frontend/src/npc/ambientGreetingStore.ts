import { create } from 'zustand';
import type { NpcId } from './npcProfiles';
import { startDialogue } from './startDialogue';

/** 무시하거나 대화를 마친 뒤 같은 행인이 다시 말을 걸기까지 기다리는 시간 */
const GREETING_COOLDOWN_MS = 45_000;

interface AmbientGreetingState {
  /** 지금 플레이어에게 먼저 말을 건 행인(REQ-05) */
  greetingNpcId: NpcId | null;
  cooldownUntil: number;
  offerGreeting: (npcId: NpcId) => void;
  /** 대답하기: 같은 대화 엔진으로 자유 대화를 이어간다. */
  acceptGreeting: () => void;
  /** 무시하기·멀어지기: 게임은 그대로 진행되고 잠시 뒤 다시 말을 걸 수 있다. */
  dismissGreeting: () => void;
}

export const useAmbientGreetingStore = create<AmbientGreetingState>((set, get) => ({
  greetingNpcId: null,
  cooldownUntil: 0,
  offerGreeting: (npcId) => set({ greetingNpcId: npcId }),
  acceptGreeting: () => {
    const { greetingNpcId } = get();
    if (!greetingNpcId) {
      return;
    }
    set({ greetingNpcId: null, cooldownUntil: Date.now() + GREETING_COOLDOWN_MS });
    startDialogue(greetingNpcId, 'AMBIENT_TRIGGER');
  },
  dismissGreeting: () =>
    set({ greetingNpcId: null, cooldownUntil: Date.now() + GREETING_COOLDOWN_MS }),
}));
