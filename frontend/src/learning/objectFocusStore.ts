import { create } from 'zustand';
import type { VocabularyId } from './vocabulary';

/** 이 거리(m) 안의 사물만 호버 카드를 띄운다. 멀리 있는 건물 너머 사물까지 뜨지 않게 한다. */
export const FOCUS_RANGE = 9;

export interface FocusedObject {
  vocabularyId: VocabularyId;
  x: number;
  z: number;
  /** 클릭으로 연 카드. 자동 숨김 대상 단어라도 표시하고, 마우스가 벗어나도 유지한다. */
  isPinned: boolean;
}

interface ObjectFocusState {
  focusedObject: FocusedObject | null;
  focusObject: (object: FocusedObject) => void;
  releaseHover: (vocabularyId: VocabularyId) => void;
  clearFocus: () => void;
}

export const useObjectFocusStore = create<ObjectFocusState>((set) => ({
  focusedObject: null,
  focusObject: (object) => set({ focusedObject: object }),
  releaseHover: (vocabularyId) =>
    set((state) => {
      const current = state.focusedObject;
      const isHoverOfSameObject =
        current !== null && current.vocabularyId === vocabularyId && !current.isPinned;
      return isHoverOfSameObject ? { focusedObject: null } : state;
    }),
  clearFocus: () => set({ focusedObject: null }),
}));
