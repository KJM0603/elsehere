import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useObjectFocusStore } from '../learning/objectFocusStore';
import { useAmbientGreetingStore } from '../npc/ambientGreetingStore';
import { usePanelStore } from '../ui/panelStore';
import { useUsageStore } from '../usage/usageStore';
import { useGameStore } from './gameStore';

/** 마우스 1px 이동당 회전 각도(라디안) */
const MOUSE_SENSITIVITY = 0.0025;
/** 이보다 많이 끌면 클릭이 아니라 시점 회전으로 본다(px) */
const DRAG_CLICK_TOLERANCE = 5;

function canLockPointer(): boolean {
  const { phase } = useGameStore.getState();
  const canLookAround = phase === 'EXPLORE' || phase === 'RIDING_TAXI';
  const isPanelOpen = usePanelStore.getState().openPanel !== null;
  const isNoticeOpen = useUsageStore.getState().isNoticeOpen;
  // 행인이 말을 걸면 대답하기·무시하기 버튼을 누를 수 있게 커서를 돌려준다.
  const isBeingGreeted = useAmbientGreetingStore.getState().greetingNpcId !== null;
  return canLookAround && !isPanelOpen && !isNoticeOpen && !isBeingGreeted;
}

function releasePointer() {
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }
}

function rotateByMouse(movementX: number, movementY: number) {
  useGameStore
    .getState()
    .rotateCamera(-movementX * MOUSE_SENSITIVITY, movementY * MOUSE_SENSITIVITY);
}

/**
 * 탐험 중 화면을 클릭하면 마우스를 게임 안에 잠그고, 마우스 움직임으로 시점을 돌린다.
 * 앱 내장 브라우저처럼 잠금을 거절하는 환경에서는 마우스를 누른 채 끌어서 시점을 돌린다.
 * 대화·학습 패널처럼 커서가 필요한 화면이 열리면 잠금을 푼다. Esc는 브라우저가 잠금을 푼다.
 */
export function PointerLockController() {
  const canvas = useThree((state) => state.gl.domElement);

  useEffect(() => {
    let drag: { distance: number } | null = null;
    let suppressNextClick = false;

    const handleMouseDown = (event: MouseEvent) => {
      if (document.pointerLockElement === canvas) {
        // 잠긴 상태의 클릭은 화면 중앙에 조준한 사물 카드를 고정하고, 카드 버튼을 쓰도록 커서를 돌려준다.
        const { aimedTarget, focusObject } = useObjectFocusStore.getState();
        if (aimedTarget) {
          focusObject({ ...aimedTarget, isPinned: true });
          releasePointer();
        }
        return;
      }
      if (event.button !== 0 || !canLockPointer()) {
        return;
      }
      drag = { distance: 0 };
      const { isPointerLockUnavailable, markPointerLockUnavailable } = useGameStore.getState();
      if (isPointerLockUnavailable) {
        return;
      }
      try {
        const request = canvas.requestPointerLock();
        // 최신 브라우저는 Promise를 돌려준다. 거절되면 끌어서 돌리는 방식으로 바꾼다.
        if (request instanceof Promise) {
          request.catch(markPointerLockUnavailable);
        }
      } catch {
        markPointerLockUnavailable();
      }
    };
    const handleLockChange = () => {
      useGameStore.getState().setPointerLocked(document.pointerLockElement === canvas);
    };
    const handleLockError = () => useGameStore.getState().markPointerLockUnavailable();
    const handleMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement === canvas) {
        rotateByMouse(event.movementX, event.movementY);
        return;
      }
      if (!drag || (event.buttons & 1) === 0 || !canLockPointer()) {
        return;
      }
      drag.distance += Math.abs(event.movementX) + Math.abs(event.movementY);
      rotateByMouse(event.movementX, event.movementY);
      if (drag.distance > DRAG_CLICK_TOLERANCE) {
        document.body.style.cursor = 'grabbing';
      }
    };
    const handleMouseUp = () => {
      if (drag && drag.distance > DRAG_CLICK_TOLERANCE) {
        suppressNextClick = true;
        document.body.style.cursor = '';
      }
      drag = null;
    };
    // 시점을 돌리려고 끈 뒤 손을 뗀 곳에 사물이 있어도 단어 카드를 고정하지 않는다.
    const handleClickCapture = (event: MouseEvent) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        event.stopPropagation();
      }
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('pointerlockchange', handleLockChange);
    document.addEventListener('pointerlockerror', handleLockError);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('click', handleClickCapture, true);
    return () => {
      canvas.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('pointerlockchange', handleLockChange);
      document.removeEventListener('pointerlockerror', handleLockError);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('click', handleClickCapture, true);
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
      useAmbientGreetingStore.subscribe(releaseIfNeeded),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  return null;
}
