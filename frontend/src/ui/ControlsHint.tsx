import { useGameStore } from '../game/gameStore';

/** 처음 접속한 사용자를 위한 조작 안내. 탐험 중에만 보인다. */
export function ControlsHint() {
  const isExploring = useGameStore((state) => state.phase === 'EXPLORE_THIRD_PERSON');
  if (!isExploring) {
    return null;
  }
  return (
    <p className="controls-hint" aria-label="조작 안내">
      <kbd>W</kbd>
      <kbd>A</kbd>
      <kbd>S</kbd>
      <kbd>D</kbd> 이동 · <kbd>Shift</kbd> 달리기 · <kbd>Q</kbd>
      <kbd>E</kbd> 카메라 · <kbd>F</kbd> 상호작용 · 사물에 마우스를 올리면 단어 카드
    </p>
  );
}
