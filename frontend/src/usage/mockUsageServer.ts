/*
 * AI 사용량 정책을 서버 대신 흉내 낸다(명세서 §2.4.1). 실제 서비스에서는 서버가
 * 외부 모델을 호출하기 전에 사용량을 검사하고 차감한다. 무료 한도·갱신 주기·과금
 * 단위는 미확정이므로 아래 값은 시연용이며 운영 값이 아니다.
 * 예약·정산·멱등성 원장은 백엔드 연동 단계에서 구현한다.
 */

/** 시연용 한도: AI 호출(대화 시작·응답·피드백) 1회를 1로 센다. 추천 표현은 응답에 함께 온다. */
const DEMO_ALLOWANCE = 20;

export type AiAccessStatus = 'AI_AVAILABLE' | 'AI_EXHAUSTED';

export type AiOperation = 'CONVERSATION_START' | 'NPC_REPLY' | 'FEEDBACK';

export interface UsageSnapshot {
  accessStatus: AiAccessStatus;
  remaining: number;
  allowance: number;
  /** 정책상 갱신 시각이 정해지지 않았으면 null. 영구 차단을 뜻하지 않는다. */
  resumeAt: string | null;
}

/** 명세서의 공통 오류 응답 AI_QUOTA_EXHAUSTED에 해당한다. 장애·권한 오류와 구분한다. */
export class AiQuotaExhaustedError extends Error {
  readonly code = 'AI_QUOTA_EXHAUSTED';
  readonly operation: AiOperation;

  constructor(operation: AiOperation) {
    super('AI 사용량을 모두 사용했습니다. 탐험과 저장된 학습은 계속 가능합니다.');
    this.name = 'AiQuotaExhaustedError';
    this.operation = operation;
  }
}

let remaining = DEMO_ALLOWANCE;

export function getUsageSnapshot(): UsageSnapshot {
  return {
    accessStatus: remaining > 0 ? 'AI_AVAILABLE' : 'AI_EXHAUSTED',
    remaining,
    allowance: DEMO_ALLOWANCE,
    resumeAt: null,
  };
}

/** 비용이 드는 AI 작업 직전에 호출한다. 남은 사용량이 없으면 모델을 부르기 전에 거절한다. */
export function chargeAiOperation(operation: AiOperation): void {
  if (remaining <= 0) {
    throw new AiQuotaExhaustedError(operation);
  }
  remaining -= 1;
}

/** 차감한 작업이 서버 장애로 실패하면 사용자가 받은 것이 없으므로 차감을 되돌린다. */
export function refundAiOperation(): void {
  remaining = Math.min(DEMO_ALLOWANCE, remaining + 1);
}

/** 시연 도구: 소진·회복 상황을 바로 보여 주기 위해 남은 사용량을 바꾼다. */
export function setRemainingForDemo(nextRemaining: number) {
  remaining = Math.max(0, Math.min(DEMO_ALLOWANCE, nextRemaining));
}
