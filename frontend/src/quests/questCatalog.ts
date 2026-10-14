import type { Intent } from '../conversation/types';
import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';

/*
 * 일일 퀘스트(REQ-25) 템플릿과 판정 규칙. 생활형(NPC 방문·도움)과 학습형(단어 저장·복습)을
 * 섞어 하루에 세 개를 내놓고, 사용자가 고른 것만 진행한다. AI는 대화 턴마다 허용된 의도 후보만
 * 고르고, 퀘스트 진행·완료는 아래 규칙이 정한다. 문구는 예시 콘텐츠다.
 */

export type QuestId =
  'order-drink' | 'help-alex' | 'ask-recommendation' | 'save-words' | 'review-words';

export type QuestKind = 'LIFE' | 'LEARNING';

/** 퀘스트 진행에 쓰는 게임 사건 */
export type QuestEvent =
  | { type: 'NPC_INTENT'; npcId: NpcId; trigger: DialogueTrigger; intent: Intent }
  | { type: 'OBJECT_WORD_SAVED' }
  | { type: 'RECALL_CORRECT' };

export interface QuestTemplate {
  id: QuestId;
  kind: QuestKind;
  title: string;
  /** 무엇을 하면 되는지와 어디로 가면 되는지 */
  guide: string;
  /** 찾아가야 하는 NPC. 머리 위에 표시를 띄운다. */
  npcId?: NpcId;
  goal: number;
  counts: (event: QuestEvent) => boolean;
}

export const QUESTS: Record<QuestId, QuestTemplate> = {
  'order-drink': {
    id: 'order-drink',
    kind: 'LIFE',
    title: '카페에서 음료 주문하기',
    guide: '카페에 들어가 Emma에게 영어로 마실 것을 주문해 보세요.',
    npcId: 'emma',
    goal: 1,
    counts: (event) =>
      event.type === 'NPC_INTENT' && event.npcId === 'emma' && event.intent === 'ORDER_DRINK',
  },
  'help-alex': {
    id: 'help-alex',
    kind: 'LIFE',
    title: '길 잃은 Alex 도와주기',
    guide: '거리의 Alex가 분수를 찾고 있어요. 다가오면 분수가 어디 있는지 알려 주세요.',
    npcId: 'alex',
    goal: 1,
    counts: (event) =>
      event.type === 'NPC_INTENT' &&
      event.npcId === 'alex' &&
      event.trigger === 'AMBIENT_TRIGGER' &&
      event.intent === 'GIVE_DIRECTIONS',
  },
  'ask-recommendation': {
    id: 'ask-recommendation',
    kind: 'LIFE',
    title: 'Emma에게 추천 메뉴 묻기',
    guide: '카페의 Emma에게 무엇이 맛있는지 추천해 달라고 해 보세요.',
    npcId: 'emma',
    goal: 1,
    counts: (event) =>
      event.type === 'NPC_INTENT' &&
      event.npcId === 'emma' &&
      event.intent === 'ASK_RECOMMENDATION',
  },
  'save-words': {
    id: 'save-words',
    kind: 'LEARNING',
    title: '사물 단어 3개 모으기',
    guide: '마을의 사물을 가리켜 단어 카드를 열고, 단어장에 3개를 저장해 보세요.',
    goal: 3,
    counts: (event) => event.type === 'OBJECT_WORD_SAVED',
  },
  'review-words': {
    id: 'review-words',
    kind: 'LEARNING',
    title: '복습 3문제 맞히기',
    guide: '복습(R)에서 저장한 단어의 영어를 떠올려 3번 맞혀 보세요.',
    goal: 3,
    counts: (event) => event.type === 'RECALL_CORRECT',
  },
};

const LIFE_QUESTS: QuestId[] = ['order-drink', 'help-alex', 'ask-recommendation'];
const LEARNING_QUESTS: QuestId[] = ['save-words', 'review-words'];

/** 오늘 날짜(현지 기준) 키. 퀘스트는 날짜가 바뀌면 새로 나온다. */
export function dayKeyOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 날짜마다 생활형 둘, 학습형 하나를 돌아가며 내놓는다. */
export function offeredQuestIds(dayKey: string): QuestId[] {
  const dayNumber = Math.floor(Date.parse(`${dayKey}T00:00:00Z`) / 86_400_000);
  const skippedLife = LIFE_QUESTS[dayNumber % LIFE_QUESTS.length];
  return [
    ...LIFE_QUESTS.filter((id) => id !== skippedLife),
    LEARNING_QUESTS[dayNumber % LEARNING_QUESTS.length],
  ];
}

export type QuestStatus = 'OFFERED' | 'ACCEPTED' | 'COMPLETED';

export interface QuestProgress {
  status: QuestStatus;
  progress: number;
}

export type QuestBoard = Partial<Record<QuestId, QuestProgress>>;

/**
 * 수락한 퀘스트에 사건을 반영한다. 완료된 퀘스트는 다시 세지 않아 같은 사건이 거듭 와도
 * 완료·보상이 한 번만 확정된다(T-23). 새로 완료된 퀘스트를 함께 돌려준다.
 */
export function applyQuestEvent(
  board: QuestBoard,
  event: QuestEvent,
): { board: QuestBoard; completed: QuestId[] } {
  const next: QuestBoard = { ...board };
  const completed: QuestId[] = [];
  for (const [id, quest] of Object.entries(board) as [QuestId, QuestProgress][]) {
    const template = QUESTS[id];
    if (quest.status !== 'ACCEPTED' || !template.counts(event)) {
      continue;
    }
    const progress = Math.min(template.goal, quest.progress + 1);
    const status = progress >= template.goal ? 'COMPLETED' : 'ACCEPTED';
    next[id] = { status, progress };
    if (status === 'COMPLETED') {
      completed.push(id);
    }
  }
  return { board: next, completed };
}
