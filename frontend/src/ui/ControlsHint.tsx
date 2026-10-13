import { useGameStore } from '../game/gameStore';

/** 처음 접속한 사용자를 위한 조작 안내. 탐험 중에만 보인다. */
export function ControlsHint() {
  const isExploring = useGameStore((state) => state.phase === 'EXPLORE_THIRD_PERSON');
  const isPointerLocked = useGameStore((state) => state.isPointerLocked);
  if (!isExploring) {
    return null;
  }
  return (
    <p className="controls-hint" aria-label="조작 안내">
      <kbd>W</kbd>
      <kbd>A</kbd>
      <kbd>S</kbd>
      <kbd>D</kbd> 이동 · <kbd>Shift</kbd> 달리기 · <kbd>F</kbd> 상호작용 ·{' '}
      {isPointerLocked ? (
        <>
          마우스로 시점 회전 · 조준한 사물 클릭 시 카드 고정 · <kbd>Esc</kbd> 마우스 풀기
        </>
      ) : (
        <>화면을 클릭하면 마우스로 시점을 돌릴 수 있어요</>
      )}
    </p>
  );
}
