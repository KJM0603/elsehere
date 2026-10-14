import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import { chargeAiOperation, refundAiOperation, type AiOperation } from '../usage/mockUsageServer';
import { useUsageStore } from '../usage/usageStore';
import { openingOf } from './introLines';
import {
  endServerConversation,
  sendServerTurn,
  ServerApiError,
  startServerConversation,
  type ServerTurnResult,
} from './serverConversationApi';
import type { FeedbackSummary, NpcLine, Recommendation } from './types';

/*
 * 대화 화면이 쓰는 대화 API. NPC 대답과 피드백은 모두 로컬 AI 서버를 거쳐 실제 AI가 만든다.
 * 서버나 키가 없으면 ServerApiError로 원인을 알린다. 비용이 드는 작업은 요청 전에 사용량을
 * 검사·차감하고, 소진 시 AiQuotaExhaustedError로 거절한다(REQ-20·29). 서버 장애로 실패한
 * 요청은 차감을 되돌린다.
 */

/** 대화마다 사용자가 한 마디라도 했는지 센다. 말하지 않았으면 피드백을 만들지 않는다. */
const learnerTurnCounts = new Map<string, number>();

export interface ConversationStart {
  conversationId: string;
  introLine: NpcLine;
  recommendation: Recommendation;
}

function reportUsage() {
  useUsageStore.getState().refreshUsage();
}

/** 사용량을 차감하고 요청을 보낸다. 서버 장애로 실패하면 차감을 되돌린다. */
async function charged<T>(operation: AiOperation, request: () => Promise<T>): Promise<T> {
  try {
    chargeAiOperation(operation);
  } finally {
    reportUsage();
  }
  try {
    return await request();
  } catch (error) {
    if (error instanceof ServerApiError) {
      refundAiOperation();
      reportUsage();
    }
    throw error;
  }
}

/** API-03 POST /conversations */
export function startConversation(
  npcId: NpcId,
  trigger: DialogueTrigger,
): Promise<ConversationStart> {
  return charged('CONVERSATION_START', async () => {
    // 첫 대사는 고정 문장이라 추천 표현도 미리 준비한 것을 쓴다.
    const { line, recommendation } = openingOf(npcId, trigger);
    const { conversationId } = await startServerConversation(npcId, trigger, line.text);
    learnerTurnCounts.set(conversationId, 0);
    return { conversationId, introLine: line, recommendation };
  });
}

/** API-05 POST /conversations/{id}/turns */
export async function sendTurn(
  conversationId: string,
  learnerText: string,
): Promise<ServerTurnResult> {
  const result = await charged('NPC_REPLY', () => sendServerTurn(conversationId, learnerText));
  learnerTurnCounts.set(conversationId, (learnerTurnCounts.get(conversationId) ?? 0) + 1);
  return result;
}

/**
 * API-07 POST /conversations/{id}/end — 대화를 닫고 짧은 피드백을 돌려준다.
 * 사용자가 한 마디도 하지 않았으면 평가할 내용이 없으므로 null이다.
 */
export async function endConversation(conversationId: string): Promise<FeedbackSummary | null> {
  const learnerTurns = learnerTurnCounts.get(conversationId) ?? 0;
  learnerTurnCounts.delete(conversationId);
  if (learnerTurns === 0) {
    // 서버의 대화 기록만 정리한다. 실패해도 사용자에게 보일 것은 없다.
    void endServerConversation(conversationId).catch(() => undefined);
    return null;
  }
  return charged('FEEDBACK', () => endServerConversation(conversationId));
}
