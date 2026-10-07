import type { AnswerQuality } from '../game/types';

/** 한 번의 대화에서 받은 판정 횟수입니다. */
export type AnswerTally = Record<AnswerQuality, number>;

export function createTally(): AnswerTally {
  return { best: 0, ok: 0, wrong: 0 };
}

export function totalAnswers(tally: AnswerTally): number {
  return tally.best + tally.ok + tally.wrong;
}

/**
 * 별 3개: 어색한 답(wrong)과 아쉬운 답(ok)이 하나도 없음
 * 별 2개: 어색한 답이 1개 이하 (아쉬운 답은 괜찮음)
 * 별 1개: 그 밖의 경우
 */
export function computeStars(tally: AnswerTally): 1 | 2 | 3 {
  if (tally.wrong === 0 && tally.ok === 0) return 3;
  if (tally.wrong <= 1) return 2;
  return 1;
}
