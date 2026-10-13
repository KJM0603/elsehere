import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useObjectFocusStore } from '../learning/objectFocusStore';
import { usePanelStore } from '../ui/panelStore';
import { useUsageStore } from '../usage/usageStore';
import { useGameStore } from './gameStore';

/** 마우스 1px 이동당 회전 각도(라디안) */
const MOUSE_SENSITIVITY = 0.0025;

function canLockPointer(): boolean {
  const { phase } = useGameStore.getState();
  const canLookAround = phase === 'EXPLORE' || phase === 'RIDING_TAXI';
  const isPanelOpen = usePanelStore.getState().openPanel !== null;
  const isNoticeOpen = useUsageStore.getState().isNoticeOpen;
  return canLookAround && !isPanelOpen && !isNoticeOpen;
}

function releasePointer() {
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }
}

/**
 * 탐험 중 화면을 클릭하면 마우스를 게임 안에 잠그고, 마우스 움직임으로 시점을 돌린다.
 * 대화·학습 패널처럼 커서가 필요한 화면이 열리면 잠금을 푼다. Esc는 브라우저가 잠금을 푼다.
 */
export function PointerLockController() {
  const canvas = useThree((state) => state.gl.domElement);

  useEffect(() => {
    const handleMouseDown = () => {
      if (document.pointerLockElement === canvas) {
        // 잠긴 상태의 클릭은 화면 중앙에 조준한 사물 카드를 고정하고, 카드 버튼을 쓰도록 커서를 돌려준다.
        const { aimedTarget, focusObject } = useObjectFocusStore.getState();
        if (aimedTarget) {
          focusObject({ ...aimedTarget, isPinned: true });
          releasePointer();
        }
        return;
      }
      if (canLockPointer()) {
        const request = canvas.requestPointerLock();
        // 최신 브라우저는 Promise를 돌려준다. 거절되면 잠기지 않은 상태로 둔다.
        if (request instanceof Promise) {
          request.catch(() => useGameStore.getState().setPointerLocked(false));
        }
      }
    };
    const handleLockChange = () => {
      useGameStore.getState().setPointerLocked(document.pointerLockElement === canvas);
    };
    const handleMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas) {
        return;
      }
      useGameStore
        .getState()
        .rotateCamera(-event.movementX * MOUSE_SENSITIVITY, event.movementY * MOUSE_SENSITIVITY);
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('pointerlockchange', handleLockChange);
    document.addEventListener('mousemove', handleMouseMove);
    return () => {
      canvas.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('pointerlockchange', handleLockChange);
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, [canvas]);

  // 커서가 필요한 화면이 열리면 잠금을 푼다.
  useEffect(() => {
    const releaseIfNeeded = () => {
      if (!canLockPointer()) {
        releasePointer();
      }
    };
    const unsubscribers = [
      useGameStore.subscribe(releaseIfNeeded),
      usePanelStore.subscribe(releaseIfNeeded),
      useUsageStore.subscribe(releaseIfNeeded),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  return null;
}
