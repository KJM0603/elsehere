import type { NpcId } from './npcProfiles';

export interface NpcPose {
  x: number;
  z: number;
  facing: number;
}

/** 매 프레임 바뀌는 NPC 위치. 플레이어 위치와 같은 이유로 렌더링 상태 밖에 둔다. */
export const npcPoses: Record<NpcId, NpcPose> = {
  // 카운터 뒤에서 손님(+z) 쪽을 본다.
  emma: { x: 0, z: -3.5, facing: 0 },
  // 남쪽 인도를 따라 동서로 걷는다.
  alex: { x: -10, z: 7.6, facing: Math.PI / 2 },
};
