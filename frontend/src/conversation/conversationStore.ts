import { create } from 'zustand';
import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import { speakEnglish, stopSpeaking } from '../speech/speakEnglish';
import { AiQuotaExhaustedError } from '../usage/mockUsageServer';
import * as conversationApi from './conversationApi';
import { useQuestStore } from '../quests/questStore';
import { ServerApiError } from './serverConversationApi';
import type { AiResponseMeta, FeedbackSummary, Recommendation } from './types';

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
  /** 실제 AI가 보낸 NPC 대사의 단어 뜻 */
  glossary?: Readonly<Record<string, string>>;
}

interface ConversationState {
  conversationId: string | null;
  npcId: NpcId | null;
  /** 대화가 시작된 계기. 행인이 먼저 말을 건 대화인지 퀘스트 판정에 쓴다. */
  trigger: DialogueTrigger | null;
  /** 마지막 AI 응답의 모델·지연·토큰 수 */
  lastResponseMeta: AiResponseMeta | null;
  status: ConversationStatus;
  turns: ConversationTurn[];
  /** NPC의 마지막 대사에 대답할 때 쓸 추천 단어·문장. 대사마다 자동으로 바뀐다. */
  recommendation: Recommendation | null;
  /** 입력창의 말. 추천 문장을 눌러 채울 수 있도록 저장소에 둔다. */
  draftText: string;
  errorMessage: string | null;
  /** 실패한 요청을 다시 보낼 수 있도록 마지막 입력을 보관한다. */
  pendingLearnerText: string | null;
  /** 대화를 열지 못했을 때 다시 시도할 NPC와 계기 */
  pendingStart: { npcId: NpcId; trigger: DialogueTrigger } | null;
  /** 대화가 마무리되어 NPC의 마지막 대사가 끝나면 자동으로 닫을 예정인지 */
  isClosing: boolean;
  /** 자동 종료를 취소하고 대화를 이어간다. */
  cancelClosing: () => void;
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
  trigger: null,
  lastResponseMeta: null,
  status: 'AWAIT_SPEECH' as ConversationStatus,
  turns: [],
  recommendation: null,
  draftText: '',
  errorMessage: null,
  pendingLearnerText: null,
  pendingStart: null,
  isClosing: false,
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
    const { conversationId, npcId, trigger } = get();
    if (!conversationId || !npcId || !trigger) {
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
            glossary: result.glossary,
          },
        ],
        recommendation: result.recommendation,
        lastResponseMeta: result.meta,
        pendingLearnerText: null,
        isClosing: result.closing === true,
      }));
      // AI는 의도 후보만 고르고, 퀘스트 진행·완료는 퀘스트 규칙이 정한다.
      useQuestStore
        .getState()
        .record({ type: 'NPC_INTENT', npcId, trigger, intent: result.analysis.intent });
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
      let started: conversationApi.ConversationStart;
      try {
        started = await conversationApi.startConversation(npcId, trigger);
      } catch (error) {
        if (!(error instanceof ServerApiError)) {
          throw error;
        }
        // AI 서버나 키가 없으면 대화 화면에서 원인을 알리고 다시 시도할 수 있게 한다.
        set({
          ...INITIAL_STATE,
          npcId,
          status: 'ERROR_RECOVERABLE',
          errorMessage: error.message,
          pendingStart: { npcId, trigger },
        });
        return;
      }
      const { conversationId, introLine, recommendation } = started;
      set({
        ...INITIAL_STATE,
        conversationId,
        npcId,
        trigger,
        recommendation,
        turns: [
          { id: nextTurnId(), speaker: 'npc', text: introLine.text, korean: introLine.korean },
        ],
      });
      speakNpcLine(introLine.text);
    },
    submitLearnerText: async (text) => {
      const trimmed = text.trim();
      const { status, conversationId } = get();
      if (
        !trimmed ||
        !conversationId ||
        status === 'AI_PROCESSING' ||
        status === 'QUOTA_EXHAUSTED'
      ) {
        return;
      }
      stopSpeaking();
      // 마무리 중에 다시 말하면 대화를 이어가는 것으로 본다.
      set((state) => ({
        isClosing: false,
        turns: [...state.turns, { id: nextTurnId(), speaker: 'learner', text: trimmed }],
      }));
      await sendToNpc(trimmed);
    },
    retryLastTurn: async () => {
      const { pendingLearnerText, pendingStart, begin } = get();
      if (pendingStart) {
        await begin(pendingStart.npcId, pendingStart.trigger);
      } else if (pendingLearnerText) {
        await sendToNpc(pendingLearnerText);
      }
    },
    setDraftText: (text) => set({ draftText: text }),
    cancelClosing: () => set({ isClosing: false }),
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
