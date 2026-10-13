import { describe, expect, it } from 'vitest';
import { createBrain, introLine, recommendationFor, respondToLearner } from './mockNpcBrain';

function emmaConversation() {
  return createBrain('emma', introLine('emma', 'PLAYER_INITIATED'));
}

describe('respondToLearner', () => {
  it('한영 혼용 주문을 주문 의도로 이해하고 영어 표현을 제안한다', () => {
    const result = respondToLearner(emmaConversation(), 'I want... 아이스 라떼');

    expect(result.analysis.intent).toBe('ORDER_DRINK');
    expect(result.analysis.slots).toMatchObject({ drink: 'latte', temperature: 'iced' });
    expect(result.analysis.usedKorean).toBe(true);
    expect(result.suggestion).toBe('Can I get an iced latte, please?');
    expect(result.npcLine.expects).toBe('HERE_OR_TO_GO');
    expect(result.npcLine.text).toMatch(/^An iced latte/);
  });

  it('영어로만 말하면 바꿔 말하기 제안을 하지 않는다', () => {
    const result = respondToLearner(emmaConversation(), 'Can I get a latte?');
    expect(result.suggestion).toBeNull();
    expect(result.npcLine.expects).toBe('TEMPERATURE');
  });

  it('직전 질문의 맥락으로 짧은 대답의 의미를 채운다', () => {
    const brain = emmaConversation();
    respondToLearner(brain, 'Can I get a latte?');
    const temperatureReply = respondToLearner(brain, 'Hot, please.');
    expect(temperatureReply.analysis.intent).toBe('ORDER_DRINK');
    expect(temperatureReply.npcLine.text).toContain('hot latte');

    const placeReply = respondToLearner(brain, 'to go');
    expect(placeReply.npcLine.expects).toBe('PAYMENT');

    const paymentReply = respondToLearner(brain, 'card');
    expect(paymentReply.analysis.intent).toBe('PAY');
  });

  it('주문 중이어도 날씨 잡담에 자연스럽게 대답한다', () => {
    const brain = emmaConversation();
    respondToLearner(brain, 'Can I get a latte?');
    const result = respondToLearner(brain, 'The weather is so nice today.');
    expect(result.analysis.intent).toBe('SMALL_TALK');
    // 'nice'의 'ice'를 아이스 주문으로 오해하지 않는다.
    expect(result.analysis.slots.temperature).toBeUndefined();
    // 잡담에 대답한 뒤 하던 주문 질문으로 돌아온다.
    expect(result.npcLine.text).toContain('hot or iced?');
    expect(result.npcLine.expects).toBe('TEMPERATURE');
  });

  it('행인의 길 찾기 질문에 대한 대답을 길 안내로 이해한다', () => {
    const brain = createBrain('alex', introLine('alex', 'AMBIENT_TRIGGER'));
    const result = respondToLearner(brain, '분수 is over there, in the park');
    expect(result.analysis.intent).toBe('GIVE_DIRECTIONS');
    expect(result.suggestion).toBe("It's in the park, just over there.");
  });
});

describe('추천 단어·문장', () => {
  it('NPC가 기대하는 대답 종류에 맞는 단어와 서로 다른 문장을 추천한다', () => {
    const temperature = recommendationFor('TEMPERATURE');
    expect(temperature.words.map((word) => word.english)).toEqual(['hot', 'iced']);
    expect(temperature.sentences.length).toBeGreaterThanOrEqual(2);
  });

  it('NPC가 대답할 때마다 새 질문에 맞는 추천을 함께 돌려준다', () => {
    const result = respondToLearner(emmaConversation(), 'Can I get a latte?');
    expect(result.npcLine.expects).toBe('TEMPERATURE');
    expect(result.recommendation).toEqual(recommendationFor('TEMPERATURE'));
  });
});
