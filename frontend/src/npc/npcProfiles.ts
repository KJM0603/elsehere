import type { CharacterModelName } from '../characters/CharacterModel';
import type { SceneId } from '../world/scenes';

export type NpcId = 'emma' | 'alex';

/** NPC 캐릭터 모델 크기. 플레이어보다 조금 작게 보인다. */
export const NPC_SCALE = 0.8;

export interface NpcProfile {
  id: NpcId;
  name: string;
  /** 대화 화면에 보여줄 역할 설명 */
  roleLabel: string;
  sceneId: SceneId;
  model: CharacterModelName;
  hiddenParts?: readonly string[];
  partColors?: Readonly<Record<string, string>>;
  /** 서 있는 바닥 높이(m). 치비 비율은 머리 아래가 카운터 높이와 같아 직원은 단상 위에 세운다. */
  floorHeight: number;
  /** 1인칭 대화에서 카메라가 바라볼 얼굴 높이(m) */
  faceHeight: number;
  /** 대화할 때 플레이어(1인칭 카메라)가 서는 거리(m). 카운터 너머 직원은 더 멀다. */
  conversationDistance: number;
  /** 대화를 시작하면 플레이어 쪽으로 몸을 돌리는지 여부. 카운터 직원은 정면을 유지한다. */
  turnsToPlayer: boolean;
}

// 이름·성격은 명세서의 예시 콘텐츠(Emma/Alex)를 따른다.
export const NPC_PROFILES: Record<NpcId, NpcProfile> = {
  emma: {
    id: 'emma',
    name: 'Emma',
    roleLabel: '카페 직원',
    sceneId: 'cafe',
    model: 'merchant',
    // 원본 상인 모자는 카페 직원과 어울리지 않아 숨긴다.
    hiddenParts: ['hat'],
    partColors: { chemise: '#f4e3c8' },
    floorHeight: 0.35,
    faceHeight: 1.75,
    conversationDistance: 2.6,
    turnsToPlayer: false,
  },
  alex: {
    id: 'alex',
    name: 'Alex',
    roleLabel: '동네 주민',
    sceneId: 'street',
    model: 'merchant',
    hiddenParts: ['hat'],
    partColors: { chemise: '#7fb2e5', pants: '#4a5468', hairone: '#2f2a28' },
    floorHeight: 0,
    faceHeight: 1.4,
    conversationDistance: 1.7,
    turnsToPlayer: true,
  },
};
