import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { recordRecall, type RecallProgress } from './recall';
import { VOCABULARY, type VocabularyId } from './vocabulary';

export type ExpressionSource = 'object' | 'npc' | 'feedback';

/** 단어장 항목(REQ-16). 사물 단어는 vocabularyId로 세계 오브젝트와 연결된다. */
export interface SavedExpression {
  id: string;
  english: string;
  korean: string | null;
  source: ExpressionSource;
  vocabularyId?: VocabularyId;
  savedAt: string;
}

interface VocabularyState {
  savedExpressions: SavedExpression[];
  recallProgress: Partial<Record<VocabularyId, RecallProgress>>;
  saveObjectWord: (vocabularyId: VocabularyId) => void;
  saveSentence: (english: string, korean: string | null, source: ExpressionSource) => void;
  removeExpression: (expressionId: string) => void;
  recordRecallAttempt: (vocabularyId: VocabularyId, isCorrect: boolean) => void;
  /** 자동 호버 카드를 다시 켜도록 회상 성공 횟수를 0으로 되돌린다. */
  resetRecallProgress: (vocabularyId: VocabularyId) => void;
}

function sameExpression(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function isExpressionSaved(expressions: SavedExpression[], english: string): boolean {
  return expressions.some((expression) => sameExpression(expression.english, english));
}

export const useVocabularyStore = create<VocabularyState>()(
  persist(
    (set) => {
      const addIfNew = (expression: Omit<SavedExpression, 'id' | 'savedAt'>) =>
        set((state) => {
          if (isExpressionSaved(state.savedExpressions, expression.english)) {
            return state;
          }
          const saved: SavedExpression = {
            ...expression,
            id: `expression_${Date.now()}_${state.savedExpressions.length}`,
            savedAt: new Date().toISOString(),
          };
          return { savedExpressions: [saved, ...state.savedExpressions] };
        });

      return {
        savedExpressions: [],
        recallProgress: {},
        saveObjectWord: (vocabularyId) => {
          const entry = VOCABULARY[vocabularyId];
          addIfNew({
            english: entry.english,
            korean: entry.korean,
            source: 'object',
            vocabularyId,
          });
        },
        saveSentence: (english, korean, source) => addIfNew({ english, korean, source }),
        removeExpression: (expressionId) =>
          set((state) => ({
            savedExpressions: state.savedExpressions.filter(
              (expression) => expression.id !== expressionId,
            ),
          })),
        recordRecallAttempt: (vocabularyId, isCorrect) =>
          set((state) => ({
            recallProgress: {
              ...state.recallProgress,
              [vocabularyId]: recordRecall(
                state.recallProgress[vocabularyId] ?? { recallSuccessCount: 0 },
                isCorrect,
              ),
            },
          })),
        resetRecallProgress: (vocabularyId) =>
          set((state) => ({
            recallProgress: { ...state.recallProgress, [vocabularyId]: { recallSuccessCount: 0 } },
          })),
      };
    },
    { name: 'a305-vocabulary', storage: createJSONStorage(() => localStorage) },
  ),
);
