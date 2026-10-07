import type { TownMap } from '../game/types';

/**
 * 메이플 타운 지도입니다. (40 x 30 타일)
 *
 * 문자 범례(TOWN_TILE_LEGEND)
 * - 바닥: g 잔디, f 꽃밭, p 광장, r 도로, s 보도 (모두 지나갈 수 있어요)
 * - 막힘: w 연못, T 나무, b 덤불, F 울타리, B 벤치(광장 위), L 가로등(보도 위)
 * - 분수대: 'O'가 2x2 분수대의 왼쪽 위 칸이고 나머지 세 칸은 'o'입니다.
 *
 * 배치 규칙
 * - 바깥 테두리는 나무로 둘러 플레이어가 지도 밖으로 나가지 못하게 합니다.
 * - 건물(6x5)은 buildings에 적고, 그 자리 문자는 잔디(g)로 둡니다. 건물 그림이 위에 덮이고
 *   출입문(왼쪽 위 기준 3,4) 칸만 지나갈 수 있습니다. 출입문 바로 아래 칸은 보도입니다.
 * - 도로는 마을을 한 바퀴 도는 고리 모양이고, 광장은 위쪽 보도와 아래쪽 길로 이어집니다.
 */
export const TOWN_MAP: TownMap = {
  layout: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 0
    'TggfgggggggggggfggggggggfgggggggggggfggT',
    'TbTggggggggggTggwwwwwwwwggTggggggggggTbT', // 2  카페 · 연못 · 식당
    'TgggTgggggggggggwwwwwwwwgggggggggggTgggT',
    'TgggggggggggggTgwwwwwwwwgTgggggggggggggT',
    'TbTggggggggggTgffffffffffgTggggggggggTbT', // 5
    'TgggTbggggggbFFFFFFggFFFFFFbggggggbTgggT',
    'TgssssssssssLssssssssssssssLssssssssssgT', // 7  위쪽 보도 (카페 · 식당 출입문 앞)
    'TbrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrbT',
    'TgrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrgT',
    'TgrrsssLssssssssssssssssssssssssLsssrrgT', // 10
    'TbrrsggggfffgfppppppppppppfgfffggggsrrbT', // 11 중앙 광장
    'TgrrsggTgggggppBppppppppBppgggggTggsrrgT',
    'TgrrsgggggTggppppppppppppppggTgggggsrrgT',
    'TbrrsggggggggppppppOoppppppggggggggsrrbT', // 14 분수대
    'TgrrsgTgffgggppppppooppppppgggffgTgsrrgT', // 15
    'TgrrsggggggTgppppppppppppppgTggggggsrrgT',
    'TbrrLgffgggggppBppppppppBppgggggffgLrrbT', // 17 시작 위치
    'TgrrsgggTggggfppppppppppppfggggTgggsrrgT',
    'TgrrsggggggggggggggppggggggggggggggsrrgT', // 19 병원 · 꽃밭 · 편의점
    'TbrrsggggggggTffffTppTffffTggggggggsrrbT', // 20
    'TgrrsgggggggggffffgppgffffgggggggggsrrgT',
    'TgrrsggggggggTffffTppTffffTggggggggsrrgT',
    'TbrrsbggggggbbbbbbbppbbbbbbbggggggbsrrbT',
    'TgrrssssssssssLssssssssssLssssssssssrrgT', // 24 아래쪽 보도 (병원 · 편의점 출입문 앞)
    'TgrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrgT', // 25
    'TbrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrbT',
    'TgssssssssssLssssssssssssssLssssssssssgT',
    'TggbgffbgggbgggbgffbgffbgggbgggbgffbgggT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT', // 29
  ],
  buildings: [
    { placeId: 'cafe', tile: { x: 6, y: 2 } }, // 출입문 (9, 6)
    { placeId: 'restaurant', tile: { x: 28, y: 2 } }, // 출입문 (31, 6)
    { placeId: 'hospital', tile: { x: 6, y: 19 } }, // 출입문 (9, 23)
    { placeId: 'store', tile: { x: 28, y: 19 } }, // 출입문 (31, 23)
  ],
  spawn: { x: 20, y: 17 },
};
