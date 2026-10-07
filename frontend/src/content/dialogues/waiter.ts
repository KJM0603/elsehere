import type { DialogueScript } from '../../game/types';

// 주문으로 인정할 음식 이름입니다. 단어 경계로 비교하므로 복수형도 함께 적습니다.
const FOOD_WORDS = [
  'pasta',
  'spaghetti',
  'pizza',
  'steak',
  'salad',
  'burger',
  'burgers',
  'hamburger',
  'cheeseburger',
  'soup',
  'sandwich',
  'chicken',
  'fish',
  'fries',
  'risotto',
  'noodles',
  'rice',
];

// 올리브 키친 웨이터 Noah: 자리 안내부터 주문, 계산서 요청까지 이어지는 대화입니다.
export const waiterDialogue: DialogueScript = {
  id: 'waiter',
  npcId: 'waiter',
  situation: '올리브 키친 입구예요. 자리를 안내받고 음식을 주문한 뒤 계산서를 요청해 보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: {
        en: 'Hi, welcome to Olive Kitchen! How many in your party?',
        ko: '안녕하세요, 올리브 키친입니다! 일행이 몇 분이세요?',
      },
      options: [
        {
          id: 'start-best',
          text: { en: 'Table for one, please.', ko: '한 명이요.' },
          quality: 'best',
          next: 'drink',
          feedback: { en: 'Perfect restaurant English!', ko: '식당에서 쓰기 딱 좋은 표현이에요!' },
          completesObjective: 'restaurant-table',
        },
        {
          id: 'start-ok',
          text: { en: 'One.', ko: '한 명.' },
          quality: 'ok',
          next: 'drink',
          feedback: {
            en: 'He understands! “Table for one, please.” sounds more polite.',
            ko: '통해요! “Table for one, please.”라고 하면 더 정중하게 들려요.',
          },
          completesObjective: 'restaurant-table',
        },
        {
          id: 'start-wrong',
          text: { en: "I'm a party.", ko: '저는 파티예요.' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: 'Here “party” means your group. Say “Table for one, please.”',
            ko: '여기서 party는 ‘파티’가 아니라 ‘함께 온 일행’이라는 뜻이에요. 인원수를 말해서 “Table for one, please.”라고 답해요.',
          },
        },
      ],
      vocab: [
        { term: 'party', meaning: '(식당에서) 일행', example: 'We have a party of four.' },
        { term: 'Table for one', meaning: '한 명 자리요', example: 'Table for two, please.' },
      ],
      tip: '식당에서 party는 ‘함께 온 일행’을 뜻해요. 인원은 “Table for two, please.”처럼 말해요.',
    },
    drink: {
      id: 'drink',
      line: {
        en: "Right this way. Here's your menu. Can I get you something to drink?",
        ko: '이쪽으로 오세요. 여기 메뉴판이에요. 마실 것 먼저 드릴까요?',
      },
      options: [
        {
          id: 'drink-best',
          text: { en: 'Just water, please.', ko: '물만 주세요.' },
          quality: 'best',
          next: 'ready',
        },
        {
          id: 'drink-ok',
          text: { en: 'Water.', ko: '물.' },
          quality: 'ok',
          next: 'ready',
          feedback: {
            en: 'Add “please”: “Just water, please.”',
            ko: '“please”를 붙여서 “Just water, please.”라고 하면 더 공손해요.',
          },
        },
        {
          id: 'drink-wrong',
          text: { en: 'Cider, please.', ko: '사이다 주세요.' },
          quality: 'wrong',
          next: 'drink',
          feedback: {
            en: 'In the US, “cider” is an apple drink. For a lemon-lime soda, say “A Sprite, please.”',
            ko: '미국에서 cider는 사과로 만든 음료예요. 한국의 사이다를 원하면 “A Sprite, please.”처럼 말해요. 지금은 “Just water, please.”도 좋아요.',
          },
        },
      ],
      vocab: [
        { term: 'Right this way.', meaning: '이쪽으로 오세요.', example: 'Your table is ready. Right this way.' },
        { term: 'something to drink', meaning: '마실 것', example: 'Would you like something to drink?' },
      ],
      tip: '미국 식당에서는 보통 물(tap water)을 무료로 줘요. 한국의 ‘사이다’는 영어로 lemon-lime soda예요.',
    },
    ready: {
      id: 'ready',
      line: {
        en: "Sure, I'll be right back with that. Are you ready to order?",
        ko: '네, 금방 가져다드릴게요. 주문하시겠어요?',
      },
      options: [
        {
          id: 'ready-best',
          text: { en: 'Yes. What do you recommend?', ko: '네. 뭘 추천하세요?' },
          quality: 'best',
          next: 'special',
        },
        {
          id: 'ready-ok',
          text: { en: 'Recommend, please.', ko: '추천해 주세요.' },
          quality: 'ok',
          next: 'special',
          feedback: {
            en: 'He gets it, but ask “What do you recommend?”',
            ko: '뜻은 통하지만 어색해요. “What do you recommend?”라고 물어보세요.',
          },
        },
        {
          id: 'ready-wrong',
          text: { en: "No, I'm full.", ko: '아니요, 배불러요.' },
          quality: 'wrong',
          next: 'ready',
          feedback: {
            en: 'He is asking if you want to order now. Try “Yes. What do you recommend?”',
            ko: '“Are you ready to order?”는 주문할 준비가 됐는지 묻는 말이에요. 이제 막 왔으니 “Yes. What do you recommend?”처럼 답해요.',
          },
        },
      ],
      vocab: [
        { term: 'ready to order', meaning: '주문할 준비가 된', example: "We're ready to order." },
        { term: "I'll be right back.", meaning: '금방 올게요.', example: "Wait here. I'll be right back." },
      ],
    },
    special: {
      id: 'special',
      line: {
        en: 'Our tomato pasta is really popular. The steak is great, too.',
        ko: '저희 토마토 파스타가 아주 인기 있어요. 스테이크도 맛있고요.',
      },
      options: [
        {
          id: 'special-best-pasta',
          text: { en: "I'll have the pasta, please.", ko: '파스타로 할게요.' },
          quality: 'best',
          next: 'allergy',
          completesObjective: 'restaurant-order',
        },
        {
          id: 'special-best-steak',
          text: { en: 'Can I get the steak, please?', ko: '스테이크 주시겠어요?' },
          quality: 'best',
          next: 'allergy',
          completesObjective: 'restaurant-order',
        },
        {
          id: 'special-ok',
          text: { en: 'Give me pasta.', ko: '파스타 줘요.' },
          quality: 'ok',
          next: 'allergy',
          feedback: {
            en: "It works, but “Give me” sounds rude. Say “I'll have the pasta, please.”",
            ko: "주문은 되지만 “Give me ~”는 명령처럼 들려서 무례할 수 있어요. “I'll have the pasta, please.”라고 해요.",
          },
          completesObjective: 'restaurant-order',
        },
      ],
      freeInput: {
        accept: FOOD_WORDS.map((food) => [food]),
        next: 'allergy',
        sample: "I'll have the tomato pasta, please.",
        completesObjective: 'restaurant-order',
      },
      vocab: [
        { term: "I'll have ~", meaning: '~로 할게요(주문할 때)', example: "I'll have the chicken salad." },
        { term: 'popular', meaning: '인기 있는', example: 'This dish is very popular.' },
      ],
      tip: "“Give me ~”는 명령처럼 들려요. 주문할 때는 “I'll have ~, please.”나 “Can I get ~?”를 써요. 먹고 싶은 음식을 직접 입력해 봐도 좋아요.",
    },
    allergy: {
      id: 'allergy',
      line: { en: 'Great choice! Do you have any food allergies?', ko: '좋은 선택이에요! 음식 알레르기 있으세요?' },
      options: [
        {
          id: 'allergy-best',
          text: { en: "No, I don't.", ko: '아니요, 없어요.' },
          quality: 'best',
          next: 'meal',
        },
        {
          id: 'allergy-best-onion',
          text: { en: 'No. But no onions, please.', ko: '아니요. 그런데 양파는 빼 주세요.' },
          quality: 'best',
          next: 'meal',
          feedback: { en: 'Nice! Easy way to ask for a change.', ko: '좋아요! 빼 달라고 할 때는 no만 붙이면 돼요.' },
        },
        {
          id: 'allergy-ok',
          text: { en: "No, I'm not.", ko: '아니요, 저는 아니에요.' },
          quality: 'ok',
          next: 'meal',
          feedback: {
            en: "He asked “Do you have ...?”, so answer “No, I don't.”",
            ko: "“Do you have ~?”로 물었으니 be동사가 아니라 do로 “No, I don't.”라고 답해요.",
          },
        },
      ],
      vocab: [
        { term: 'allergy', meaning: '알레르기', example: 'I have a peanut allergy.' },
        { term: 'no onions', meaning: '양파는 빼고', example: 'A burger with no onions, please.' },
      ],
      tip: 'allergy는 [알레르기]가 아니라 [앨러지]처럼 발음해요. 재료를 빼 달라고 할 때는 “No onions, please.”처럼 말해요.',
    },
    meal: {
      id: 'meal',
      line: { en: "Here's your food. Enjoy your meal!", ko: '음식 나왔습니다. 맛있게 드세요!' },
      options: [
        {
          id: 'meal-best',
          text: { en: 'Thank you! It looks delicious.', ko: '고마워요! 맛있어 보이네요.' },
          quality: 'best',
          next: 'check',
        },
        {
          id: 'meal-ok',
          text: { en: 'Thank you for the food.', ko: '음식 고마워요.' },
          quality: 'ok',
          next: 'check',
          feedback: {
            en: 'Kind, but a bit unusual. Try “Thank you! It looks delicious.”',
            ko: '‘잘 먹겠습니다’를 그대로 옮긴 표현이라 조금 어색해요. “Thank you! It looks delicious.”라고 해 보세요.',
          },
        },
        {
          id: 'meal-wrong',
          text: { en: "Yes, I'm enjoy.", ko: '네, 저는 즐겨요.' },
          quality: 'wrong',
          next: 'meal',
          feedback: {
            en: "“I'm enjoy” is not correct. Just say “Thank you! It looks delicious.”",
            ko: "“I'm enjoy”는 틀린 문장이에요. 음식을 받으면 “Thank you! It looks delicious.”처럼 고마움을 표현해요.",
          },
        },
      ],
      vocab: [
        { term: 'Enjoy your meal!', meaning: '맛있게 드세요!', example: 'Here you are. Enjoy your meal!' },
        { term: 'delicious', meaning: '아주 맛있는', example: 'This soup is delicious.' },
      ],
      tip: '영어에는 ‘잘 먹겠습니다’에 딱 맞는 표현이 없어요. 대신 “It looks delicious!”처럼 음식을 칭찬해요.',
    },
    check: {
      id: 'check',
      line: { en: 'How was everything?', ko: '식사는 어떠셨어요?' },
      options: [
        {
          id: 'check-best',
          text: { en: 'It was great! Can I get the check, please?', ko: '아주 좋았어요! 계산서 좀 주시겠어요?' },
          quality: 'best',
          next: 'pay',
          completesObjective: 'restaurant-bill',
        },
        {
          id: 'check-ok',
          text: { en: 'Good. Give me the bill.', ko: '좋았어요. 계산서 줘요.' },
          quality: 'ok',
          next: 'pay',
          feedback: {
            en: 'It works, but sounds like an order. Say “Can I get the check, please?”',
            ko: '통하지만 명령처럼 들려요. “Can I get the check, please?”라고 부탁해 보세요.',
          },
          completesObjective: 'restaurant-bill',
        },
        {
          id: 'check-wrong',
          text: { en: 'Calculate, please.', ko: '계산해 주세요.' },
          quality: 'wrong',
          next: 'check',
          feedback: {
            en: '“Calculate” means doing math. Say “Can I get the check, please?”',
            ko: 'calculate는 ‘(수학) 계산을 하다’라는 뜻이라 어색해요. 식당에서 계산할 때는 “Can I get the check, please?”라고 해요.',
          },
        },
      ],
      freeInput: {
        accept: [['check'], ['bill'], ['pay']],
        next: 'pay',
        sample: 'Can I get the check, please?',
        completesObjective: 'restaurant-bill',
      },
      vocab: [
        { term: 'How was everything?', meaning: '식사는 어떠셨어요?', example: 'How was everything tonight?' },
        { term: 'check', meaning: '계산서(미국)', example: 'Can I get the check, please?' },
        { term: 'bill', meaning: '계산서', example: 'Could we have the bill, please?' },
      ],
      tip: 'check과 bill 모두 ‘계산서’라는 뜻이에요. 미국에서는 check을 더 많이 쓰지만 bill도 충분히 통해요.',
    },
    pay: {
      id: 'pay',
      line: { en: "Here's your check. Take your time.", ko: '여기 계산서예요. 천천히 하세요.' },
      options: [
        {
          id: 'pay-best',
          text: { en: "Here's my card. Thank you!", ko: '여기 카드요. 고마워요!' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'pay-ok',
          text: { en: 'Card.', ko: '카드.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: "Short! Try “Here's my card. Thank you!”",
            ko: "너무 짧아요! 카드를 건네며 “Here's my card. Thank you!”라고 해 보세요.",
          },
        },
        {
          id: 'pay-wrong',
          text: { en: "No, thanks. I'm full.", ko: '아니요, 괜찮아요. 배불러요.' },
          quality: 'wrong',
          next: 'pay',
          feedback: {
            en: "He brought the check, not more food. Say “Here's my card. Thank you!”",
            ko: "음식이 아니라 계산서를 가져다준 거예요. 카드를 건네며 “Here's my card. Thank you!”라고 해요.",
          },
        },
      ],
      vocab: [
        { term: 'Take your time.', meaning: '천천히 하세요.', example: "No rush. Take your time." },
        { term: 'tip', meaning: '팁, 봉사료', example: 'I left a 15% tip.' },
      ],
      tip: '미국 식당에서는 보통 음식값의 15~20% 정도를 팁(tip)으로 내요. 카드 영수증에 팁 금액을 직접 적기도 해요.',
    },
    end: {
      id: 'end',
      line: { en: 'Thank you! Have a great night.', ko: '감사합니다! 좋은 저녁 보내세요.' },
      options: [],
      vocab: [{ term: 'Have a great night.', meaning: '좋은 저녁 보내세요.', example: 'Thanks for coming. Have a great night.' }],
    },
  },
};
