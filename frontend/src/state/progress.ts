import { gameEvents } from '../core/events';
import type { LocationId, NpcId, VocabEntry } from '../game/types';
import { loadJson, removeKey, saveJson } from './storage';

export interface ConversationRecord {
  /** 완료한 횟수입니다. */
  completed: number;
  /** 가장 좋은 결과의 별 개수(1~3)입니다. */
  bestStars: number;
}

interface ProgressData {
  completedObjectives: string[];
  vocab: VocabEntry[];
  visited: LocationId[];
  conversations: Partial<Record<NpcId, ConversationRecord>>;
}

const STORAGE_KEY = 'english-town:progress';
const EMPTY_PROGRESS: ProgressData = { completedObjectives: [], vocab: [], visited: [], conversations: {} };

let data: ProgressData = loadJson(STORAGE_KEY, EMPTY_PROGRESS);

function commit(): void {
  saveJson(STORAGE_KEY, data);
  gameEvents.emit('progress:changed', {});
}

/** 학습 진행 상황의 단일 저장소입니다. 다른 모듈은 이 객체를 통해서만 진행 상황을 바꿉니다. */
export const progress = {
  isObjectiveDone(objectiveId: string): boolean {
    return data.completedObjectives.includes(objectiveId);
  },

  completeObjective(objectiveId: string): void {
    if (data.completedObjectives.includes(objectiveId)) return;
    data = { ...data, completedObjectives: [...data.completedObjectives, objectiveId] };
    commit();
    gameEvents.emit('objective:completed', { objectiveId });
  },

  getVocab(): readonly VocabEntry[] {
    return data.vocab;
  },

  addVocab(entry: VocabEntry): void {
    if (data.vocab.some((item) => item.term.toLowerCase() === entry.term.toLowerCase())) return;
    data = { ...data, vocab: [...data.vocab, entry] };
    commit();
    gameEvents.emit('vocab:learned', { entry });
  },

  hasVisited(location: LocationId): boolean {
    return data.visited.includes(location);
  },

  markVisited(location: LocationId): void {
    if (data.visited.includes(location)) return;
    data = { ...data, visited: [...data.visited, location] };
    commit();
  },

  getConversation(npcId: NpcId): ConversationRecord | undefined {
    return data.conversations[npcId];
  },

  recordConversation(npcId: NpcId, stars: number): void {
    const previous = data.conversations[npcId];
    const record: ConversationRecord = {
      completed: (previous?.completed ?? 0) + 1,
      bestStars: Math.max(previous?.bestStars ?? 0, stars),
    };
    data = { ...data, conversations: { ...data.conversations, [npcId]: record } };
    commit();
  },

  reset(): void {
    data = EMPTY_PROGRESS;
    removeKey(STORAGE_KEY);
    gameEvents.emit('progress:changed', {});
  },
};
