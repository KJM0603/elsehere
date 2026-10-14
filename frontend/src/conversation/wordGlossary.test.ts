import { describe, expect, it } from 'vitest';
import { ALL_OPENINGS } from './introLines';
import { meaningOf, splitWords } from './wordGlossary';

describe('NPC 대사 단어 뜻', () => {
  // AI가 만든 대사는 응답에 단어 뜻이 함께 오고, 고정 첫 대사만 이 사전을 쓴다.
  it('NPC 첫 대사의 모든 영어 단어 뜻을 알려 줄 수 있다', () => {
    const missingWords = new Set<string>();
    for (const { line } of ALL_OPENINGS) {
      for (const part of splitWords(line.text)) {
        if (part.isWord && !meaningOf(part.text)) {
          missingWords.add(part.text);
        }
      }
    }
    expect([...missingWords]).toEqual([]);
  });

  it('복수형은 단수형 뜻으로 찾는다', () => {
    expect(meaningOf('Croissants')).toBe('크루아상');
  });

  it("문장을 단어와 문장부호로 나누고 I'm 같은 줄임말은 한 단어로 둔다", () => {
    expect(splitWords("I'm Emma.")).toEqual([
      { text: "I'm", isWord: true },
      { text: ' ', isWord: false },
      { text: 'Emma', isWord: true },
      { text: '.', isWord: false },
    ]);
  });
});
