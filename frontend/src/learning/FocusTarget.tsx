import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { useGameStore } from '../game/gameStore';
import { canFocus, showAutoCard } from './focusRules';
import {
  registerFocusTarget,
  unregisterFocusTarget,
  type FocusTargetInfo,
} from './focusTargetRegistry';
import { useObjectFocusStore } from './objectFocusStore';

function isPointerLocked(): boolean {
  return useGameStore.getState().isPointerLocked;
}

/** 감싼 3D 오브젝트를 학습 대상으로 등록한다. 커서가 보일 때는 마우스 호버·클릭으로 카드를 연다. */
export function FocusTarget({ children, ...target }: FocusTargetInfo & { children: ReactNode }) {
  const groupRef = useRef<Group>(null);
  const { vocabularyId, x, z } = target;

  useEffect(() => {
    const group = groupRef.current;
    if (!group) {
      return;
    }
    registerFocusTarget(group, { vocabularyId, x, z });
    return () => unregisterFocusTarget(group);
  }, [vocabularyId, x, z]);

  // 마우스가 잠겨 있으면 커서 위치가 고정되므로 호버 대신 화면 중앙 조준(CrosshairFocus)을 쓴다.
  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (isPointerLocked() || !canFocus({ vocabularyId, x, z })) {
      return;
    }
    // 커서는 자동 카드가 숨겨진 단어에도 바꿔, 클릭으로 수동 열람할 수 있음을 알린다.
    document.body.style.cursor = 'pointer';
    showAutoCard({ vocabularyId, x, z });
  };

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    document.body.style.cursor = '';
    useObjectFocusStore.getState().releaseHover(vocabularyId);
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (!isPointerLocked() && canFocus({ vocabularyId, x, z })) {
      useObjectFocusStore.getState().focusObject({ vocabularyId, x, z, isPinned: true });
    }
  };

  return (
    <group
      ref={groupRef}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {children}
    </group>
  );
}
