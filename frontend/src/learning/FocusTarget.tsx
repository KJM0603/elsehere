import type { ThreeEvent } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { useGameStore } from '../game/gameStore';
import { distanceFromPlayer } from '../game/playerPose';
import { FOCUS_RANGE, useObjectFocusStore } from './objectFocusStore';
import { isAutoCardHidden } from './recall';
import type { VocabularyId } from './vocabulary';
import { useVocabularyStore } from './vocabularyStore';

interface FocusTargetProps {
  vocabularyId: VocabularyId;
  x: number;
  z: number;
  children: ReactNode;
}

function canFocus(x: number, z: number): boolean {
  const isExploring = useGameStore.getState().phase === 'EXPLORE_THIRD_PERSON';
  return isExploring && distanceFromPlayer(x, z) <= FOCUS_RANGE;
}

/**
 * 감싼 3D 오브젝트에 마우스를 올리면 어휘 카드를, 클릭하면 고정 카드를 연다.
 * 회상 정답 5회를 넘긴 단어는 자동 카드만 숨기고 클릭 열람은 유지한다(REQ-18).
 */
export function FocusTarget({ vocabularyId, x, z, children }: FocusTargetProps) {
  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (!canFocus(x, z)) {
      return;
    }
    // 커서는 자동 카드가 숨겨진 단어에도 바꿔, 클릭으로 수동 열람할 수 있음을 알린다.
    document.body.style.cursor = 'pointer';
    const { focusedObject, focusObject } = useObjectFocusStore.getState();
    const progress = useVocabularyStore.getState().recallProgress[vocabularyId];
    if (focusedObject?.isPinned || isAutoCardHidden(progress)) {
      return;
    }
    focusObject({ vocabularyId, x, z, isPinned: false });
  };

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    document.body.style.cursor = '';
    useObjectFocusStore.getState().releaseHover(vocabularyId);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (canFocus(x, z)) {
      useObjectFocusStore.getState().focusObject({ vocabularyId, x, z, isPinned: true });
    }
  };

  return (
    <group onPointerOver={handlePointerOver} onPointerOut={handlePointerOut} onClick={handleClick}>
      {children}
    </group>
  );
}
