import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { Raycaster, Vector2 } from 'three';
import { useGameStore } from '../game/gameStore';
import { canFocus, showAutoCard } from './focusRules';
import { findFocusTarget, focusTargetObjects } from './focusTargetRegistry';
import { useObjectFocusStore } from './objectFocusStore';

const SCREEN_CENTER = new Vector2(0, 0);

/**
 * 마우스가 잠긴 동안 화면 중앙 조준선이 가리키는 학습 대상을 찾는다(REQ-06 "바라보면 표시").
 * 가리키는 대상은 aimedTarget으로 남겨, 클릭하면 자동 숨김 단어도 카드를 고정해 볼 수 있다.
 */
export function CrosshairFocus() {
  const camera = useThree((state) => state.camera);
  const raycaster = useMemo(() => new Raycaster(), []);

  useFrame(() => {
    const { isPointerLocked } = useGameStore.getState();
    const focusStore = useObjectFocusStore.getState();
    if (!isPointerLocked) {
      if (focusStore.aimedTarget) {
        focusStore.setAimedTarget(null);
      }
      return;
    }

    raycaster.setFromCamera(SCREEN_CENTER, camera);
    const hits = raycaster.intersectObjects(focusTargetObjects(), true);
    const target = hits.length > 0 ? findFocusTarget(hits[0].object) : undefined;
    const aimedTarget = target && canFocus(target) ? target : null;

    if (aimedTarget?.vocabularyId !== focusStore.aimedTarget?.vocabularyId) {
      focusStore.setAimedTarget(aimedTarget);
      if (aimedTarget) {
        showAutoCard(aimedTarget);
      } else if (focusStore.focusedObject && !focusStore.focusedObject.isPinned) {
        focusStore.clearFocus();
      }
    }
  });

  return null;
}
