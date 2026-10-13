export interface VocabularyEntry {
  english: string;
  korean: string;
  /** 미국 영어 발음 기호. 발음 정보 제공 방식은 명세서에서 TBD라 표기만 한다. */
  pronunciation: string;
  example: string;
  exampleKorean: string;
}

// 세계 오브젝트와 연결된 어휘(명세서 REQ-06, 약 10개 제안치). 내용은 예시 콘텐츠다.
export const VOCABULARY = {
  bench: {
    english: 'bench',
    korean: '벤치',
    pronunciation: '/bentʃ/',
    example: "Let's sit on the bench for a minute.",
    exampleKorean: '잠깐 벤치에 앉자.',
  },
  streetLamp: {
    english: 'street lamp',
    korean: '가로등',
    pronunciation: '/ˈstriːt læmp/',
    example: 'The street lamps turn on at night.',
    exampleKorean: '가로등은 밤에 켜진다.',
  },
  tree: {
    english: 'tree',
    korean: '나무',
    pronunciation: '/triː/',
    example: "There's a big tree in the park.",
    exampleKorean: '공원에 큰 나무가 있다.',
  },
  fountain: {
    english: 'fountain',
    korean: '분수',
    pronunciation: '/ˈfaʊntn/',
    example: "Let's meet at the fountain.",
    exampleKorean: '분수에서 만나자.',
  },
  fireHydrant: {
    english: 'fire hydrant',
    korean: '소화전',
    pronunciation: '/ˈfaɪər ˌhaɪdrənt/',
    example: "You can't park next to a fire hydrant.",
    exampleKorean: '소화전 옆에는 주차할 수 없다.',
  },
  mailbox: {
    english: 'mailbox',
    korean: '우체통',
    pronunciation: '/ˈmeɪlbɑːks/',
    example: 'I need to drop this letter in the mailbox.',
    exampleKorean: '이 편지를 우체통에 넣어야 해.',
  },
  crosswalk: {
    english: 'crosswalk',
    korean: '횡단보도',
    pronunciation: '/ˈkrɔːswɔːk/',
    example: 'Always cross the street at the crosswalk.',
    exampleKorean: '길은 항상 횡단보도에서 건너세요.',
  },
  trafficLight: {
    english: 'traffic light',
    korean: '신호등',
    pronunciation: '/ˈtræfɪk laɪt/',
    example: 'Wait until the traffic light turns green.',
    exampleKorean: '신호등이 초록불로 바뀔 때까지 기다려.',
  },
  coffeeMachine: {
    english: 'coffee machine',
    korean: '커피 머신',
    pronunciation: '/ˈkɔːfi məˌʃiːn/',
    example: 'The coffee machine is making a latte.',
    exampleKorean: '커피 머신이 라테를 만들고 있다.',
  },
  cashRegister: {
    english: 'cash register',
    korean: '계산대',
    pronunciation: '/ˈkæʃ ˌredʒɪstər/',
    example: 'Please pay at the cash register.',
    exampleKorean: '계산대에서 계산해 주세요.',
  },
  croissant: {
    english: 'croissant',
    korean: '크루아상',
    pronunciation: '/krəˈsɑːnt/',
    example: 'Can I get a croissant, please?',
    exampleKorean: '크루아상 하나 주시겠어요?',
  },
  cake: {
    english: 'cake',
    korean: '케이크',
    pronunciation: '/keɪk/',
    example: 'This strawberry cake looks delicious.',
    exampleKorean: '이 딸기 케이크 맛있어 보인다.',
  },
  mug: {
    english: 'mug',
    korean: '머그잔',
    pronunciation: '/mʌɡ/',
    example: 'Could I have it in a mug?',
    exampleKorean: '머그잔에 담아 주시겠어요?',
  },
  menuBoard: {
    english: 'menu board',
    korean: '메뉴판',
    pronunciation: '/ˈmenjuː bɔːrd/',
    example: 'Let me check the menu board first.',
    exampleKorean: '먼저 메뉴판을 확인해 볼게.',
  },
  plant: {
    english: 'plant',
    korean: '식물, 화분',
    pronunciation: '/plænt/',
    example: 'The plant by the window looks so fresh.',
    exampleKorean: '창가의 식물이 정말 싱그러워 보인다.',
  },
} as const satisfies Record<string, VocabularyEntry>;

export type VocabularyId = keyof typeof VOCABULARY;
