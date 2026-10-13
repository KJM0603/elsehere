import { useGameStore } from '../game/gameStore';

/** 장면이 바뀔 때마다 검은 화면에서 밝아지는 짧은 전환 효과 */
export function SceneFade() {
  const sceneId = useGameStore((state) => state.sceneId);
  return <div key={sceneId} className="scene-fade" aria-hidden="true" />;
}
