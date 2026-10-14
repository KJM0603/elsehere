import { describe, expect, it } from 'vitest';
import {
  applyQuestEvent,
  dayKeyOf,
  offeredQuestIds,
  QUESTS,
  type QuestBoard,
  type QuestEvent,
} from './questCatalog';

const ORDER: QuestEvent = {
  type: 'NPC_INTENT',
  npcId: 'emma',
  trigger: 'PLAYER_INITIATED',
  intent: 'ORDER_DRINK',
};

describe('일일 퀘스트', () => {
  it('날마다 생활형 둘과 학습형 하나를 내놓고, 며칠에 걸쳐 모든 퀘스트가 한 번씩 나온다', () => {
    const seen = new Set<string>();
    for (let day = 1; day <= 6; day += 1) {
      const ids = offeredQuestIds(dayKeyOf(new Date(2026, 9, day)));
      expect(ids).toHaveLength(3);
      expect(ids.filter((id) => QUESTS[id].kind === 'LIFE')).toHaveLength(2);
      expect(ids.filter((id) => QUESTS[id].kind === 'LEARNING')).toHaveLength(1);
      ids.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(Object.keys(QUESTS).length);
  });

  it('수락한 퀘스트만 진행하고, 수락하지 않은 퀘스트는 사건이 와도 그대로다', () => {
    const board: QuestBoard = {
      'order-drink': { status: 'OFFERED', progress: 0 },
      'save-words': { status: 'ACCEPTED', progress: 0 },
    };
    const afterOrder = applyQuestEvent(board, ORDER);
    expect(afterOrder.board['order-drink']).toEqual({ status: 'OFFERED', progress: 0 });

    const afterSave = applyQuestEvent(board, { type: 'OBJECT_WORD_SAVED' });
    expect(afterSave.board['save-words']).toEqual({ status: 'ACCEPTED', progress: 1 });
    expect(afterSave.completed).toEqual([]);
  });

  it('목표에 닿으면 한 번만 완료되고, 같은 사건이 다시 와도 중복으로 완료되지 않는다', () => {
    const board: QuestBoard = { 'order-drink': { status: 'ACCEPTED', progress: 0 } };
    const first = applyQuestEvent(board, ORDER);
    expect(first.completed).toEqual(['order-drink']);
    expect(first.board['order-drink']).toEqual({ status: 'COMPLETED', progress: 1 });

    const again = applyQuestEvent(first.board, ORDER);
    expect(again.completed).toEqual([]);
    expect(again.board['order-drink']).toEqual({ status: 'COMPLETED', progress: 1 });
  });

  it('길 안내 퀘스트는 행인이 먼저 말을 건 대화에서 길을 알려 줬을 때만 센다', () => {
    const board: QuestBoard = { 'help-alex': { status: 'ACCEPTED', progress: 0 } };
    const directions = (trigger: 'AMBIENT_TRIGGER' | 'PLAYER_INITIATED'): QuestEvent => ({
      type: 'NPC_INTENT',
      npcId: 'alex',
      trigger,
      intent: 'GIVE_DIRECTIONS',
    });
    expect(applyQuestEvent(board, directions('PLAYER_INITIATED')).completed).toEqual([]);
    expect(applyQuestEvent(board, directions('AMBIENT_TRIGGER')).completed).toEqual(['help-alex']);
    const smallTalk: QuestEvent = {
      type: 'NPC_INTENT',
      npcId: 'alex',
      trigger: 'AMBIENT_TRIGGER',
      intent: 'SMALL_TALK',
    };
    expect(applyQuestEvent(board, smallTalk).completed).toEqual([]);
  });
});
