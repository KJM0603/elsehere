import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { distanceFromPlayer } from '../game/playerPose';
import { FOCUS_RANGE, useObjectFocusStore } from './objectFocusStore';

/** 플레이어가 사물에서 멀어지거나 장면을 옮기면 열려 있던 어휘 카드를 닫는다. */
export function FocusRangeWatcher() {
  const sceneId = useGameStore((state) => state.sceneId);

  useEffect(() => {
    useObjectFocusStore.getState().clearFocus();
  }, [sceneId]);

  useFrame(() => {
    const { focusedObject, clearFocus } = useObjectFocusStore.getState();
    if (focusedObject && distanceFromPlayer(focusedObject.x, focusedObject.z) > FOCUS_RANGE) {
      clearFocus();
    }
  });
  return null;
}
