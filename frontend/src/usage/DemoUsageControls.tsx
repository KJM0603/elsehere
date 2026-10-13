import { useGameStore } from '../game/gameStore';
import { useUsageStore } from './usageStore';

/** 시연 도구: 사용량 소진·회복 상황을 바로 재현한다. 실제 서비스 화면에는 두지 않는다. */
export function DemoUsageControls() {
  const allowance = useUsageStore((state) => state.usage.allowance);
  const setRemainingForDemo = useUsageStore((state) => state.setRemainingForDemo);
  const isExploring = useGameStore((state) => state.phase === 'EXPLORE');

  // 대화·택시 안내처럼 화면 아래를 쓰는 동안에는 겹치지 않게 숨긴다.
  if (!isExploring) {
    return null;
  }

  return (
    <div className="demo-controls" aria-label="시연 도구">
      <span>시연 도구 · AI 사용량</span>
      <button type="button" className="text-button" onClick={() => setRemainingForDemo(0)}>
        0으로 만들기
      </button>
      <button type="button" className="text-button" onClick={() => setRemainingForDemo(allowance)}>
        다시 채우기
      </button>
    </div>
  );
}
