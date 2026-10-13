import { describe, expect, it } from 'vitest';
import { summarizeConversation } from './mockFeedback';
import { createBrain, introLine, respondToLearner } from './mockNpcBrain';

function emmaConversation(...learnerTexts: string[]) {
  const brain = createBrain('emma', introLine('emma', 'PLAYER_INITIATED'));
  for (const text of learnerTexts) {
    respondToLearner(brain, text);
  }
  return brain;
}

describe('summarizeConversation', () => {
  it('결제까지 마친 주문을 의사소통 결과로 요약한다', () => {
    const summary = summarizeConversation(
      emmaConversation('Can I get an iced latte?', 'To go, please.', 'Card, please.'),
    );
    expect(summary.outcome).toBe('주문을 끝까지 마쳤어요 (iced latte, to go, card 결제).');
    expect(summary.strength).toContain('Can I get an iced latte?');
  });

  it('한국어를 섞은 발화는 영어로 바꿔 말하는 표현을 개선점으로 준다', () => {
    const summary = summarizeConversation(emmaConversation('아이스 라떼 주세요'));
    expect(summary.outcome).toContain('결제 전에');
    expect(summary.improvement).toEqual({
      original: '아이스 라떼 주세요',
      better: 'Can I get an iced latte, please?',
      reason: '한국어로 말한 부분을 영어 한 문장으로 바꿔 말해 보세요.',
    });
  });

  it('짧은 대답에는 please를 붙인 공손한 표현을 제안한다', () => {
    const summary = summarizeConversation(emmaConversation('Can I get a latte?', 'Hot'));
    expect(summary.improvement?.better).toBe('Hot, please.');
  });
});
