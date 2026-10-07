import type { Mission } from '../game/types';

// 장소별 미션입니다. 목표 id는 대화 스크립트의 completesObjective와 일치해야 합니다.
export const MISSIONS: Mission[] = [
  {
    id: 'mission-town',
    location: 'town',
    title: '메이플 타운에 온 걸 환영해요',
    description: '마을 사람들과 인사하고 길을 물어보세요.',
    objectives: [
      { id: 'town-greet', text: { en: 'Say hi to Sam', ko: 'Sam에게 인사하기' } },
      { id: 'town-directions', text: { en: 'Ask Emma for directions', ko: 'Emma에게 길 묻기' } },
    ],
  },
  {
    id: 'mission-cafe',
    location: 'cafe',
    title: '카페에서 음료 주문하기',
    description: '써니 카페에서 음료를 주문하고 계산한 뒤, 손님과 이야기해 보세요.',
    objectives: [
      { id: 'cafe-order', text: { en: 'Order a drink', ko: '음료 주문하기' } },
      { id: 'cafe-pay', text: { en: 'Pay for your drink', ko: '음료 값 계산하기' } },
      { id: 'cafe-chat', text: { en: 'Chat with Leo', ko: 'Leo와 이야기하기' } },
    ],
  },
  {
    id: 'mission-restaurant',
    location: 'restaurant',
    title: '레스토랑에서 식사하기',
    description: '올리브 키친에서 자리를 안내받고, 음식을 주문하고, 계산서를 요청해 보세요.',
    objectives: [
      { id: 'restaurant-table', text: { en: 'Ask for a table', ko: '자리 안내받기' } },
      { id: 'restaurant-order', text: { en: 'Order your food', ko: '음식 주문하기' } },
      { id: 'restaurant-bill', text: { en: 'Ask for the check', ko: '계산서 요청하기' } },
    ],
  },
  {
    id: 'mission-hospital',
    location: 'hospital',
    title: '병원에서 진료받기',
    description: '그린 병원에서 접수한 뒤, 의사 선생님께 증상을 설명하고 복약 안내를 들어 보세요.',
    objectives: [
      { id: 'hospital-checkin', text: { en: 'Check in at the front desk', ko: '접수 데스크에서 접수하기' } },
      { id: 'hospital-symptoms', text: { en: 'Describe your symptoms', ko: '의사에게 증상 설명하기' } },
      { id: 'hospital-advice', text: { en: "Understand the doctor's advice", ko: '복약 안내 이해하기' } },
    ],
  },
  {
    id: 'mission-store',
    location: 'store',
    title: '편의점에서 장보기',
    description: '퀵 마트에서 필요한 물건이 어디 있는지 묻고 계산해 보세요.',
    objectives: [
      { id: 'store-find', text: { en: 'Find what you need', ko: '필요한 물건 찾기' } },
      { id: 'store-pay', text: { en: 'Pay at the counter', ko: '계산대에서 계산하기' } },
    ],
  },
];
