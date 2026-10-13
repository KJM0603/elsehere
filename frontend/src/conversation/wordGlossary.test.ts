import { describe, expect, it } from 'vitest';
import type { NpcId } from '../npc/npcProfiles';
import { createBrain, introLine, respondToLearner } from './mockNpcBrain';
import { meaningOf, splitWords } from './wordGlossary';

// 응답기의 모든 분기를 지나도록 고른 발화
const EMMA_SCRIPT = [
  'Hello, how are you?',
  'Can I get a latte?',
  'The weather is nice today',
  'Hot please',
  'to go',
  'card',
  'Can I get a croissant?',
  'How much is it?',
  'What do you recommend?',
  'What is your name?',
  'Thank you',
  'Bye',
  'blah',
  '아이스 아메리카노',
  '여기서 먹고 갈게요',
  '현금으로 계산할게요',
];
const ALEX_SCRIPT = [
  'Hi, how are you?',
  'Yes, the weather is great',
  'Where is a good cafe?',
  'What is your name?',
  'Thanks',
  'See you',
  'blah',
];

function npcLinesOf(npcId: NpcId, script: string[]): string[] {
  const lines: string[] = [];
  for (const trigger of ['PLAYER_INITIATED', 'AMBIENT_TRIGGER'] as const) {
    const firstLine = introLine(npcId, trigger);
    const brain = createBrain(npcId, firstLine);
    lines.push(firstLine.text);
    for (const learnerText of script) {
      lines.push(respondToLearner(brain, learnerText).npcLine.text);
    }
  }
  return lines;
}

/** 행인이 길을 물었을 때의 두 가지 대답(모른다 / 알려 준다)에 대한 반응 */
function alexDirectionReplies(): string[] {
  return ["I don't know", 'It is in the park'].map((learnerText) => {
    const brain = createBrain('alex', introLine('alex', 'AMBIENT_TRIGGER'));
    return respondToLearner(brain, learnerText).npcLine.text;
  });
}

describe('NPC 대사 단어 뜻', () => {
  it('목업 NPC가 말하는 모든 영어 단어의 뜻을 알려 줄 수 있다', () => {
    const lines = [
      ...npcLinesOf('emma', EMMA_SCRIPT),
      ...npcLinesOf('alex', ALEX_SCRIPT),
      ...alexDirectionReplies(),
    ];
    const missingWords = new Set<string>();
    for (const line of lines) {
      for (const part of splitWords(line)) {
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
