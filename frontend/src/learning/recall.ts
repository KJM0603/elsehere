/** 같은 단어를 이만큼 정답으로 회상하면 탐험 중 자동 호버 카드를 숨긴다(REQ-18). */
export const AUTO_HIDE_RECALL_COUNT = 5;

export interface RecallProgress {
  recallSuccessCount: number;
}

function normalizeAnswer(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '');
}

export function isCorrectRecall(answer: string, expected: string): boolean {
  return normalizeAnswer(answer) === normalizeAnswer(expected);
}

/** 정답일 때만 성공 횟수를 올린다. 노출 횟수나 오답은 세지 않는다. */
export function recordRecall(progress: RecallProgress, isCorrect: boolean): RecallProgress {
  if (!isCorrect) {
    return progress;
  }
  return { recallSuccessCount: progress.recallSuccessCount + 1 };
}

export function isAutoCardHidden(progress: RecallProgress | undefined): boolean {
  return (progress?.recallSuccessCount ?? 0) >= AUTO_HIDE_RECALL_COUNT;
}
