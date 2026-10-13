import { describe, expect, it } from 'vitest';
import { isAutoCardHidden, isCorrectRecall, recordRecall, type RecallProgress } from './recall';

function recallTimes(results: boolean[]): RecallProgress {
  let progress: RecallProgress = { recallSuccessCount: 0 };
  for (const isCorrect of results) {
    progress = recordRecall(progress, isCorrect);
  }
  return progress;
}

describe('자동 호버 카드 숨김', () => {
  it('정답 4회까지는 자동 카드를 유지한다', () => {
    expect(isAutoCardHidden(recallTimes([true, true, true, true]))).toBe(false);
  });

  it('정답 5회가 되면 자동 카드를 숨긴다', () => {
    expect(isAutoCardHidden(recallTimes([true, true, true, true, true]))).toBe(true);
  });

  it('오답은 성공 횟수에 더하지 않는다', () => {
    const progress = recallTimes([true, false, true, false, true, true, false]);
    expect(progress.recallSuccessCount).toBe(4);
    expect(isAutoCardHidden(progress)).toBe(false);
  });

  it('기록이 없는 단어는 자동 카드를 보여 준다', () => {
    expect(isAutoCardHidden(undefined)).toBe(false);
  });
});

describe('isCorrectRecall', () => {
  it('대소문자·앞뒤 공백·끝 문장부호를 무시한다', () => {
    expect(isCorrectRecall('  Fire  Hydrant. ', 'fire hydrant')).toBe(true);
  });

  it('철자가 다르면 오답이다', () => {
    expect(isCorrectRecall('fire hidrant', 'fire hydrant')).toBe(false);
  });
});
