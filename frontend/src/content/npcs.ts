import type { NpcDefinition } from '../game/types';

/** 마을과 건물 안에 서 있는 NPC 목록입니다. 대화 id는 NPC id와 같습니다. */
export const NPCS: NpcDefinition[] = [
  {
    id: 'guide',
    name: 'Sam',
    role: { en: 'Town Guide', ko: '마을 안내원' },
    location: 'town',
    tile: { x: 18, y: 17 }, // 광장, 시작 위치 바로 옆
    facing: 'right',
    dialogueId: 'guide',
  },
  {
    id: 'passerby',
    name: 'Emma',
    role: { en: 'Local Resident', ko: '동네 주민' },
    location: 'town',
    tile: { x: 22, y: 24 }, // 병원과 편의점 사이 보도
    facing: 'left',
    dialogueId: 'passerby',
  },
  {
    id: 'barista',
    name: 'Mia',
    role: { en: 'Barista', ko: '바리스타' },
    location: 'cafe',
    tile: { x: 5, y: 1 }, // 주문 카운터 뒤
    facing: 'down',
    dialogueId: 'barista',
  },
  {
    id: 'cafe_guest',
    name: 'Leo',
    role: { en: 'Cafe Customer', ko: '카페 손님' },
    location: 'cafe',
    tile: { x: 15, y: 8 }, // 테이블 옆 의자
    facing: 'right',
    dialogueId: 'cafe_guest',
  },
  {
    id: 'waiter',
    name: 'Noah',
    role: { en: 'Waiter', ko: '웨이터' },
    location: 'restaurant',
    tile: { x: 11, y: 6 }, // 가운데 통로
    facing: 'down',
    dialogueId: 'waiter',
  },
  {
    id: 'receptionist',
    name: 'Grace',
    role: { en: 'Receptionist', ko: '접수 담당자' },
    location: 'hospital',
    tile: { x: 4, y: 1 }, // 접수 데스크 뒤
    facing: 'down',
    dialogueId: 'receptionist',
  },
  {
    id: 'doctor',
    name: 'Dr. Lee',
    role: { en: 'Doctor', ko: '의사 선생님' },
    location: 'hospital',
    tile: { x: 17, y: 3 }, // 진료실 책상 뒤
    facing: 'down',
    dialogueId: 'doctor',
  },
  {
    id: 'clerk',
    name: 'Jake',
    role: { en: 'Store Clerk', ko: '편의점 점원' },
    location: 'store',
    tile: { x: 17, y: 1 }, // 계산대 뒤
    facing: 'down',
    dialogueId: 'clerk',
  },
];
