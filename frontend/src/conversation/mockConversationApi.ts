import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import { chargeAiOperation, type AiOperation } from '../usage/mockUsageServer';
import { useUsageStore } from '../usage/usageStore';
import { summarizeConversation, type FeedbackSummary } from './mockFeedback';
import { createBrain, hintFor, introLine, respondToLearner, type BrainState } from './mockNpcBrain';
import type { Hint, NpcLine, TurnResult } from './types';

/*
 * 명세서 §4 API-03·05·06·07을 흉내 내는 목업 클라이언트다. 실제 서버와 AI 게이트웨이가
 * 생기면 같은 함수 모양으로 fetch 호출을 바꿔 끼운다. 응답 지연은 처리 중 상태를
 * 화면에서 확인할 수 있도록 넣었다. 비용이 드는 작업은 응답을 만들기 전에 사용량을
 * 차감하고, 소진 시 AiQuotaExhaustedError로 거절한다(REQ-20·29).
 */

const SIMULATED_LATENCY_MS = 600;

const conversations = new Map<string, BrainState>();
let conversationSequence = 0;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** 서버의 사용량 검사·차감을 흉내 내고, 응답에 담겨 오는 사용량을 화면 상태에 반영한다. */
function chargeAndReportUsage(operation: AiOperation) {
  try {
    chargeAiOperation(operation);
  } finally {
    useUsageStore.getState().refreshUsage();
  }
}

function brainOf(conversationId: string): BrainState {
  const brain = conversations.get(conversationId);
  if (!brain) {
    throw new Error(`Unknown conversation: ${conversationId}`);
  }
  return brain;
}

/** API-03 POST /conversations */
export async function startConversation(
  npcId: NpcId,
  trigger: DialogueTrigger,
): Promise<{ conversationId: string; introLine: NpcLine }> {
  chargeAndReportUsage('CONVERSATION_START');
  conversationSequence += 1;
  const conversationId = `conv_mock_${conversationSequence}`;
  const firstLine = introLine(npcId, trigger);
  conversations.set(conversationId, createBrain(npcId, firstLine));
  return { conversationId, introLine: firstLine };
}

/** API-05 POST /conversations/{id}/turns */
export async function sendTurn(conversationId: string, learnerText: string): Promise<TurnResult> {
  chargeAndReportUsage('NPC_REPLY');
  await wait(SIMULATED_LATENCY_MS);
  return respondToLearner(brainOf(conversationId), learnerText);
}

/** API-06 POST /conversations/{id}/hints — 같은 질문에는 앞서 만든 힌트를 재사용한다. */
export async function requestHint(conversationId: string): Promise<Hint> {
  chargeAndReportUsage('HINT');
  await wait(SIMULATED_LATENCY_MS / 2);
  return hintFor(brainOf(conversationId).lastExpects);
}

/**
 * API-07 POST /conversations/{id}/end — 대화를 닫고 짧은 피드백을 돌려준다.
 * 사용자가 한 마디도 하지 않았으면 평가할 내용이 없으므로 null이다.
 */
export async function endConversation(conversationId: string): Promise<FeedbackSummary | null> {
  const brain = brainOf(conversationId);
  conversations.delete(conversationId);
  if (brain.learnerTurns.length === 0) {
    return null;
  }
  chargeAndReportUsage('FEEDBACK');
  await wait(SIMULATED_LATENCY_MS);
  return summarizeConversation(brain);
}
