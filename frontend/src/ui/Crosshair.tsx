import { useGameStore } from '../game/gameStore';

/** 마우스가 잠긴 동안 화면 중앙 조준점. 이 점이 가리키는 사물의 단어 카드가 뜬다. */
export function Crosshair() {
  const isPointerLocked = useGameStore((state) => state.isPointerLocked);
  if (!isPointerLocked) {
    return null;
  }
  return <div className="crosshair" aria-hidden="true" />;
}
