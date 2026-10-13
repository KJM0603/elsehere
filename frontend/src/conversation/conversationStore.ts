import { create } from 'zustand';
import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import { speakEnglish, stopSpeaking } from '../speech/speakEnglish';
import { AiQuotaExhaustedError } from '../usage/mockUsageServer';
import * as conversationApi from './mockConversationApi';
import type { FeedbackSummary } from './mockFeedback';
import type { Recommendation } from './types';

/**
 * 명세서 §3.1 대화 내부 상태. QUOTA_EXHAUSTED는 일시적 오류(ERROR_RECOVERABLE)와 달리
 * 다시 시도해도 풀리지 않으므로 대화를 정상 종료하도록 안내한다.
 */
export type ConversationStatus =
  'AWAIT_SPEECH' | 'AI_PROCESSING' | 'NPC_SPEAKING' | 'ERROR_RECOVERABLE' | 'QUOTA_EXHAUSTED';

export interface ConversationTurn {
  id: number;
  speaker: 'npc' | 'learner';
  text: string;
  /** NPC 대사의 한국어 뜻 */
  korean?: string;
  /** 사용자 발화를 영어로 바꿔 말한 예시 */
  suggestion?: string | null;
}

interface ConversationState {
  conversationId: string | null;
  npcId: NpcId | null;
  status: ConversationStatus;
  turns: ConversationTurn[];
  /** NPC의 마지막 대사에 대답할 때 쓸 추천 단어·문장. 대사마다 자동으로 바뀐다. */
  recommendation: Recommendation | null;
  /** 입력창의 말. 추천 문장을 눌러 채울 수 있도록 저장소에 둔다. */
  draftText: string;
  errorMessage: string | null;
  /** 실패한 요청을 다시 보낼 수 있도록 마지막 입력을 보관한다. */
  pendingLearnerText: string | null;
  begin: (npcId: NpcId, trigger: DialogueTrigger) => Promise<void>;
  submitLearnerText: (text: string) => Promise<void>;
  retryLastTurn: () => Promise<void>;
  setDraftText: (text: string) => void;
  /** 대화를 닫고 서버가 만든 짧은 피드백을 받는다. 사용자가 말하지 않았으면 null */
  finish: () => Promise<FeedbackSummary | null>;
}

let turnSequence = 0;
function nextTurnId(): number {
  turnSequence += 1;
  return turnSequence;
}

function attachSuggestionToLastLearnerTurn(
  turns: ConversationTurn[],
  suggestion: string | null,
): ConversationTurn[] {
  const lastTurn = turns.at(-1);
  if (!suggestion || lastTurn?.speaker !== 'learner') {
    return turns;
  }
  return [...turns.slice(0, -1), { ...lastTurn, suggestion }];
}

const INITIAL_STATE = {
  conversationId: null,
  npcId: null,
  status: 'AWAIT_SPEECH' as ConversationStatus,
  turns: [],
  recommendation: null,
  draftText: '',
  errorMessage: null,
  pendingLearnerText: null,
};

export const useConversationStore = create<ConversationState>((set, get) => {
  function speakNpcLine(text: string) {
    set({ status: 'NPC_SPEAKING' });
    speakEnglish(text, () => {
      if (get().status === 'NPC_SPEAKING') {
        set({ status: 'AWAIT_SPEECH' });
      }
    });
  }

  async function sendToNpc(text: string) {
    const { conversationId } = get();
    if (!conversationId) {
      return;
    }
    set({ status: 'AI_PROCESSING', errorMessage: null, pendingLearnerText: text });
    try {
      const result = await conversationApi.sendTurn(conversationId, text);
      if (get().conversationId !== conversationId) {
        return; // 응답을 기다리는 사이 대화가 끝났다.
      }
      set((state) => ({
        turns: [
          ...attachSuggestionToLastLearnerTurn(state.turns, result.suggestion),
          {
            id: nextTurnId(),
            speaker: 'npc',
            text: result.npcLine.text,
            korean: result.npcLine.korean,
          },
        ],
        recommendation: result.recommendation,
        pendingLearnerText: null,
      }));
      speakNpcLine(result.npcLine.text);
    } catch (error) {
      handleRequestError(error);
    }
  }

  function handleRequestError(error: unknown) {
    if (error instanceof AiQuotaExhaustedError) {
      set({ status: 'QUOTA_EXHAUSTED', errorMessage: error.message, pendingLearnerText: null });
      return;
    }
    set({
      status: 'ERROR_RECOVERABLE',
      errorMessage: error instanceof Error ? error.message : '응답을 받지 못했습니다.',
    });
  }

  return {
    ...INITIAL_STATE,
    begin: async (npcId, trigger) => {
      const { conversationId, introLine, recommendation } = await conversationApi.startConversation(
        npcId,
        trigger,
      );
      set({
        ...INITIAL_STATE,
        conversationId,
        npcId,
        recommendation,
        turns: [
          { id: nextTurnId(), speaker: 'npc', text: introLine.text, korean: introLine.korean },
        ],
      });
      speakNpcLine(introLine.text);
    },
    submitLearnerText: async (text) => {
      const trimmed = text.trim();
      const { status } = get();
      if (!trimmed || status === 'AI_PROCESSING' || status === 'QUOTA_EXHAUSTED') {
        return;
      }
      stopSpeaking();
      set((state) => ({
        turns: [...state.turns, { id: nextTurnId(), speaker: 'learner', text: trimmed }],
      }));
      await sendToNpc(trimmed);
    },
    retryLastTurn: async () => {
      const { pendingLearnerText } = get();
      if (pendingLearnerText) {
        await sendToNpc(pendingLearnerText);
      }
    },
    setDraftText: (text) => set({ draftText: text }),
    finish: async () => {
      const { conversationId } = get();
      stopSpeaking();
      set({ ...INITIAL_STATE });
      if (!conversationId) {
        return null;
      }
      return conversationApi.endConversation(conversationId);
    },
  };
});
