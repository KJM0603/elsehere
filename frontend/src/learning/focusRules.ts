import { useGameStore } from '../game/gameStore';
import { distanceFromPlayer } from '../game/playerPose';
import type { FocusTargetInfo } from './focusTargetRegistry';
import { FOCUS_RANGE, useObjectFocusStore } from './objectFocusStore';
import { isAutoCardHidden } from './recall';
import { useVocabularyStore } from './vocabularyStore';

export function canFocus(target: FocusTargetInfo): boolean {
  const isExploring = useGameStore.getState().phase === 'EXPLORE_THIRD_PERSON';
  return isExploring && distanceFromPlayer(target.x, target.z) <= FOCUS_RANGE;
}

/**
 * 사물을 가리킬 때(마우스 호버 또는 화면 중앙 조준) 자동 어휘 카드를 띄운다.
 * 회상 정답 5회를 넘긴 단어는 자동 카드만 숨기고 클릭 열람은 유지한다(REQ-18).
 */
export function showAutoCard(target: FocusTargetInfo) {
  const { focusedObject, focusObject } = useObjectFocusStore.getState();
  const progress = useVocabularyStore.getState().recallProgress[target.vocabularyId];
  if (focusedObject?.isPinned || isAutoCardHidden(progress)) {
    return;
  }
  if (focusedObject?.vocabularyId !== target.vocabularyId) {
    focusObject({ ...target, isPinned: false });
  }
}
