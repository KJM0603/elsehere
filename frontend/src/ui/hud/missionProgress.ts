import { MISSIONS } from '../../content';
import { PLACE_IDS } from '../../game/constants';
import type { LocationId, Mission } from '../../game/types';
import { progress } from '../../state/progress';

// 미션 진행 상황을 계산하는 순수 함수 모음입니다. 진행 데이터는 progress 스토어에서만 읽습니다.

export function countDone(mission: Mission): number {
  return mission.objectives.filter((objective) => progress.isObjectiveDone(objective.id)).length;
}

export function isMissionComplete(mission: Mission): boolean {
  return mission.objectives.length > 0 && countDone(mission) === mission.objectives.length;
}

export function overallProgress(): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const mission of MISSIONS) {
    done += countDone(mission);
    total += mission.objectives.length;
  }
  return { done, total };
}

export function areAllMissionsComplete(): boolean {
  const { done, total } = overallProgress();
  return total > 0 && done === total;
}

/** 지금 있는 곳이 아닌 곳 중에서 아직 끝나지 않은 첫 번째 미션입니다. */
export function nextMissionElsewhere(current: LocationId): Mission | undefined {
  return MISSIONS.find((mission) => mission.location !== current && !isMissionComplete(mission));
}

/** 완료한 목표 id 목록입니다. */
export function doneObjectiveIds(): Set<string> {
  const ids = new Set<string>();
  for (const mission of MISSIONS) {
    for (const objective of mission.objectives) {
      if (progress.isObjectiveDone(objective.id)) ids.add(objective.id);
    }
  }
  return ids;
}

/**
 * 이어서 할 진행 상황이 있는지 확인합니다.
 * 마을 방문 기록은 타이틀 화면 뒤에서 장면이 시작되자마자 남으므로 기준에서 뺍니다.
 */
export function hasMeaningfulProgress(): boolean {
  return (
    overallProgress().done > 0 ||
    progress.getVocab().length > 0 ||
    PLACE_IDS.some((placeId) => progress.hasVisited(placeId))
  );
}
