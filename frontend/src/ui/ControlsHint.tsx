import { useGameStore } from '../game/gameStore';

/** 처음 접속한 사용자를 위한 조작 안내. 탐험 중에만 보인다. */
export function ControlsHint() {
  const isExploring = useGameStore((state) => state.phase === 'EXPLORE');
  const isPointerLocked = useGameStore((state) => state.isPointerLocked);
  const isPointerLockUnavailable = useGameStore((state) => state.isPointerLockUnavailable);
  if (!isExploring) {
    return null;
  }
  return (
    <p className="controls-hint" aria-label="조작 안내">
      <kbd>W</kbd>
      <kbd>A</kbd>
      <kbd>S</kbd>
      <kbd>D</kbd> 이동 · <kbd>Shift</kbd> 달리기 · <kbd>F</kbd> 상호작용 · <kbd>V</kbd> 시점 전환 ·{' '}
      {isPointerLocked ? (
        <>
          마우스로 시점 회전 · 조준한 사물 클릭 시 카드 고정 · <kbd>Esc</kbd> 마우스 풀기
        </>
      ) : isPointerLockUnavailable ? (
        <>마우스를 누른 채 끌면 시점을 돌릴 수 있어요</>
      ) : (
        <>화면을 클릭하면 마우스로 시점을 돌릴 수 있어요(누른 채 끌어도 돼요)</>
      )}
    </p>
  );
}
