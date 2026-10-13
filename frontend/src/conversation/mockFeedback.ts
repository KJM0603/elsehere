import type { BrainState, LearnerTurnRecord } from './mockNpcBrain';
import type { OrderSlots } from './types';

/** 대화 직후 보여 주는 짧은 피드백(REQ-13). 명세서 API-07의 summary feedback에 해당한다. */
export interface FeedbackSummary {
  /** 의도가 전달됐는지에 대한 의사소통 결과 */
  outcome: string;
  /** 잘한 점 1개 */
  strength: string;
  /** 개선 표현 1개. 원래 말과 더 자연스러운 영어 문장 */
  improvement: { original: string; better: string; reason: string } | null;
}

const MIN_SENTENCE_WORDS = 4;

function describeOrder(order: OrderSlots): string {
  const parts = [
    [order.temperature, order.drink].filter(Boolean).join(' '),
    order.food,
    order.place,
    order.payment && `${order.payment} 결제`,
  ];
  return parts.filter(Boolean).join(', ');
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).length;
}

function describeOutcome(brain: BrainState): string {
  const intents = new Set(brain.learnerTurns.map((turn) => turn.intent));
  if (brain.npcId === 'alex') {
    if (intents.has('GIVE_DIRECTIONS')) {
      return 'Alex에게 분수 위치를 알려 줬어요.';
    }
    if (intents.has('DONT_KNOW')) {
      return '모른다고 솔직하게 대답했어요. 그것도 자연스러운 대화예요.';
    }
    return 'Alex와 가볍게 이야기를 나눴어요.';
  }
  if (brain.completedOrder) {
    return `주문을 끝까지 마쳤어요 (${describeOrder(brain.completedOrder)}).`;
  }
  if (brain.order.drink || brain.order.food) {
    return `주문을 시작했지만 결제 전에 대화를 마쳤어요 (${describeOrder(brain.order)}).`;
  }
  return 'Emma와 가볍게 이야기를 나눴어요.';
}

function describeStrength(turns: LearnerTurnRecord[]): string {
  const fullSentence = turns.find(
    (turn) => !turn.usedKorean && wordCount(turn.text) >= MIN_SENTENCE_WORDS,
  );
  if (fullSentence) {
    return `영어 문장으로 끝까지 말했어요: “${fullSentence.text}”`;
  }
  const understoodMixed = turns.find((turn) => turn.usedKorean && turn.intent !== 'UNKNOWN');
  if (understoodMixed) {
    return '한국어를 섞었지만 하고 싶은 말이 잘 전달됐어요.';
  }
  return '막히더라도 대화를 끝까지 이어갔어요.';
}

function describeImprovement(turns: LearnerTurnRecord[]): FeedbackSummary['improvement'] {
  const mixedTurn = turns.find((turn) => turn.suggestion);
  if (mixedTurn?.suggestion) {
    return {
      original: mixedTurn.text,
      better: mixedTurn.suggestion,
      reason: '한국어로 말한 부분을 영어 한 문장으로 바꿔 말해 보세요.',
    };
  }
  const shortTurn = turns.find(
    (turn) => wordCount(turn.text) < MIN_SENTENCE_WORDS && !/please/i.test(turn.text),
  );
  if (shortTurn) {
    return {
      original: shortTurn.text,
      better: `${shortTurn.text.replace(/[.!?]+$/, '')}, please.`,
      reason: '짧은 대답 끝에 please를 붙이면 더 공손하게 들려요.',
    };
  }
  return null;
}

export function summarizeConversation(brain: BrainState): FeedbackSummary {
  return {
    outcome: describeOutcome(brain),
    strength: describeStrength(brain.learnerTurns),
    improvement: describeImprovement(brain.learnerTurns),
  };
}
