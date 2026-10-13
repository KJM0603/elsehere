import type { ThreeEvent } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { useGameStore } from '../game/gameStore';
import { distanceFromPlayer } from '../game/playerPose';
import { FOCUS_RANGE, useObjectFocusStore } from './objectFocusStore';
import type { VocabularyId } from './vocabulary';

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

/** 감싼 3D 오브젝트에 마우스를 올리면 어휘 카드를, 클릭하면 고정 카드를 연다. */
export function FocusTarget({ vocabularyId, x, z, children }: FocusTargetProps) {
  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (!canFocus(x, z)) {
      return;
    }
    const { focusedObject, focusObject } = useObjectFocusStore.getState();
    if (focusedObject?.isPinned) {
      return;
    }
    document.body.style.cursor = 'pointer';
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
