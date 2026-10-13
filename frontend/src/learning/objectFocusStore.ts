import { create } from 'zustand';
import type { FocusTargetInfo } from './focusTargetRegistry';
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
  /** 마우스 잠금 중 화면 중앙 조준선이 가리키는 학습 대상. 자동 숨김 단어도 포함한다. */
  aimedTarget: FocusTargetInfo | null;
  focusObject: (object: FocusedObject) => void;
  setAimedTarget: (target: FocusTargetInfo | null) => void;
  releaseHover: (vocabularyId: VocabularyId) => void;
  clearFocus: () => void;
}

export const useObjectFocusStore = create<ObjectFocusState>((set) => ({
  focusedObject: null,
  aimedTarget: null,
  focusObject: (object) => set({ focusedObject: object }),
  setAimedTarget: (target) => set({ aimedTarget: target }),
  releaseHover: (vocabularyId) =>
    set((state) => {
      const current = state.focusedObject;
      const isHoverOfSameObject =
        current !== null && current.vocabularyId === vocabularyId && !current.isPinned;
      return isHoverOfSameObject ? { focusedObject: null } : state;
    }),
  clearFocus: () => set({ focusedObject: null }),
}));
