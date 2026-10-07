import type { DialogueScript } from '../../game/types';

// 물건 이름과 찾는 표현을 조합해 직접 입력 답안을 만듭니다.
// "where's"처럼 붙여 쓴 형태는 'where'와 단어 경계가 맞지 않으므로 따로 적습니다.
const ITEM_WORDS = [
  'water',
  'snack',
  'snacks',
  'chips',
  'milk',
  'juice',
  'soda',
  'bread',
  'ramen',
  'noodles',
  'charger',
  'chargers',
  'battery',
  'batteries',
  'umbrella',
  'umbrellas',
  'sunscreen',
  'medicine',
  'toothbrush',
  'toothpaste',
  'tissues',
  'drink',
  'drinks',
  'beverages',
  'coffee',
  'tea',
  'ice cream',
  'candy',
  'gum',
  'sandwich',
  'sandwiches',
];
const FIND_WORDS = ['where', "where's", 'wheres', 'sell', 'find', 'looking', 'need', 'want', 'buy', 'get'];
const findItem = [
  ...FIND_WORDS.flatMap((find) => ITEM_WORDS.map((item) => [find, item])),
  // "Do you have ~?" / "Do you guys have ~?"는 통과하고 "I have water"는 통과하지 않습니다.
  ...ITEM_WORDS.map((item) => ['you', 'have', item]),
];

// 퀵 마트 점원 Jake: 물건 위치를 묻고 계산하는 대화입니다.
export const clerkDialogue: DialogueScript = {
  id: 'clerk',
  npcId: 'clerk',
  situation: '퀵 마트 계산대 앞이에요. 필요한 물건이 어디 있는지 묻고 계산해 보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: { en: 'Hi there! Let me know if you need any help.', ko: '안녕하세요! 도움이 필요하면 말씀하세요.' },
      options: [
        {
          id: 'start-best',
          text: { en: 'Excuse me, where can I find water?', ko: '실례지만, 물은 어디에 있나요?' },
          quality: 'best',
          next: 'aisle',
          feedback: { en: 'Perfect! Polite and natural.', ko: '완벽해요! 정중하고 자연스러운 질문이에요.' },
          completesObjective: 'store-find',
        },
        {
          id: 'start-ok',
          text: { en: 'Water where?', ko: '물 어디?' },
          quality: 'ok',
          next: 'aisle',
          feedback: {
            en: 'He understands, but try “Excuse me, where can I find water?”',
            ko: '뜻은 통하지만 퉁명스럽게 들려요. “Excuse me, where can I find water?”라고 물어보세요.',
          },
          completesObjective: 'store-find',
        },
        {
          id: 'start-wrong',
          text: { en: 'Here you go.', ko: '여기 있어요.' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: '“Here you go” is for handing something over. Ask “Excuse me, where can I find water?”',
            ko: '“Here you go.”는 물건이나 돈을 건넬 때 하는 말이에요. 물건 위치를 물을 때는 “Excuse me, where can I find water?”라고 해요.',
          },
        },
      ],
      freeInput: {
        accept: findItem,
        next: 'aisle',
        sample: 'Excuse me, where can I find water?',
        completesObjective: 'store-find',
      },
      vocab: [
        { term: 'Where can I find ~?', meaning: '~은 어디에 있나요?(가게에서)', example: 'Where can I find the milk?' },
        { term: 'Let me know.', meaning: '알려 주세요, 말씀하세요.', example: 'If you need anything, let me know.' },
      ],
      tip: '가게에서 물건 위치를 물을 때는 “Where can I find ~?”가 가장 자연스러워요. 찾는 물건을 직접 입력해 봐도 좋아요. 예: Do you have snacks?',
    },
    aisle: {
      id: 'aisle',
      line: { en: 'Sure! Check aisle two, near the back.', ko: '네! 2번 통로 안쪽을 보세요.' },
      options: [
        {
          id: 'aisle-best',
          text: { en: 'Thanks! Do you have phone chargers, too?', ko: '고마워요! 휴대폰 충전기도 있나요?' },
          quality: 'best',
          next: 'charger',
        },
        {
          id: 'aisle-ok',
          text: { en: 'Thanks. Charger?', ko: '고마워요. 충전기는요?' },
          quality: 'ok',
          next: 'charger',
          feedback: {
            en: 'He gets it! A full question is better: “Do you have phone chargers?”',
            ko: '뜻은 통해요! “Do you have phone chargers?”처럼 문장으로 물으면 더 자연스러워요.',
          },
        },
        {
          id: 'aisle-wrong',
          text: { en: 'Do you have a handphone charger?', ko: '핸드폰 충전기 있나요?' },
          quality: 'wrong',
          next: 'aisle',
          feedback: {
            en: '“Handphone” is not English. Say “phone” or “cell phone”: “Do you have phone chargers?”',
            ko: '‘핸드폰’은 콩글리시라 잘 통하지 않아요. 영어로는 phone 또는 cell phone이라고 해서 “Do you have phone chargers?”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'aisle', meaning: '(가게 진열대 사이의) 통로', example: 'The snacks are in aisle three.' },
        { term: 'near the back', meaning: '안쪽에, 뒤쪽에', example: 'The restrooms are near the back.' },
        { term: 'phone charger', meaning: '휴대폰 충전기', example: 'I forgot my phone charger.' },
      ],
      tip: 'aisle의 s는 소리가 나지 않아요. [아일]처럼 발음해요. ‘핸드폰’은 영어로 phone 또는 cell phone이에요.',
    },
    charger: {
      id: 'charger',
      line: { en: "Yes, they're right here by the counter.", ko: '네, 바로 여기 계산대 옆에 있어요.' },
      options: [
        {
          id: 'charger-best',
          text: { en: "Great. I'll take this one.", ko: '좋아요. 이걸로 할게요.' },
          quality: 'best',
          next: 'everything',
        },
        {
          id: 'charger-ok',
          text: { en: 'This.', ko: '이거.' },
          quality: 'ok',
          next: 'everything',
          feedback: {
            en: "He understands. “I'll take this one.” sounds much better.",
            ko: "뜻은 통해요. 물건을 고를 때는 “I'll take this one.”이라고 하면 훨씬 자연스러워요.",
          },
        },
        {
          id: 'charger-wrong',
          text: { en: "I'll take you.", ko: '당신을 데려갈게요.' },
          quality: 'wrong',
          next: 'charger',
          feedback: {
            en: "“I'll take you” means you will bring him somewhere! Say “I'll take this one.”",
            ko: "“I'll take you.”는 ‘당신을 데려갈게요’라는 뜻이에요. 물건을 살 때는 “I'll take this one.”이라고 해요.",
          },
        },
      ],
      vocab: [
        { term: "I'll take this one.", meaning: '이걸로 할게요.(살게요)', example: "This bag is nice. I'll take this one." },
        { term: 'right here', meaning: '바로 여기', example: 'Your keys are right here.' },
      ],
      tip: "가게에서 take는 ‘사다, 고르다’라는 뜻으로 자주 써요. “I'll take it.”도 같은 뜻이에요.",
    },
    everything: {
      id: 'everything',
      line: { en: 'Okay! Is that everything?', ko: '네! 이게 전부인가요?' },
      options: [
        {
          id: 'everything-best',
          text: { en: 'Yes. How much is it?', ko: '네. 얼마예요?' },
          quality: 'best',
          next: 'total',
        },
        {
          id: 'everything-ok',
          text: { en: 'How much?', ko: '얼마?' },
          quality: 'ok',
          next: 'total',
          feedback: {
            en: 'That works! “Yes. How much is it?” is more complete.',
            ko: '통해요! “Yes. How much is it?”처럼 대답과 질문을 함께 하면 더 자연스러워요.',
          },
        },
        {
          id: 'everything-wrong',
          text: { en: 'Yes. How many is it?', ko: '네. 몇 개예요?' },
          quality: 'wrong',
          next: 'everything',
          feedback: {
            en: 'Use “much” for price: “How much is it?” “How many” asks about numbers of things.',
            ko: '가격은 “How much is it?”으로 물어요. How many는 개수를 물을 때 써요.',
          },
        },
      ],
      vocab: [
        { term: 'Is that everything?', meaning: '이게 전부인가요?', example: 'Two coffees. Is that everything?' },
        { term: 'How much is it?', meaning: '얼마예요?', example: 'I like this hat. How much is it?' },
      ],
    },
    total: {
      id: 'total',
      line: { en: "That's $15.80. Cash or card?", ko: '15달러 80센트예요. 현금이세요, 카드세요?' },
      options: [
        {
          id: 'total-best-card',
          text: { en: 'Card, please.', ko: '카드로 할게요.' },
          quality: 'best',
          next: 'bag',
          completesObjective: 'store-pay',
        },
        {
          id: 'total-best-cash',
          text: { en: 'Cash. Here you go.', ko: '현금이요. 여기 있어요.' },
          quality: 'best',
          next: 'bag',
          completesObjective: 'store-pay',
        },
        {
          id: 'total-wrong',
          text: { en: 'Yes, please.', ko: '네, 주세요.' },
          quality: 'wrong',
          next: 'total',
          feedback: {
            en: 'He asked you to choose one. Say “Card, please.” or “Cash.”',
            ko: '둘 중 하나를 골라야 하는 질문이라 Yes로 답할 수 없어요. “Card, please.”나 “Cash.”처럼 답해요.',
          },
        },
      ],
      freeInput: {
        accept: [['card'], ['cash'], ['credit'], ['debit'], ['here you go'], ['here you are'], ['here it is']],
        next: 'bag',
        sample: 'Card, please.',
        completesObjective: 'store-pay',
      },
      vocab: [
        { term: 'Cash or card?', meaning: '현금이세요, 카드세요?', example: 'Your total is $10. Cash or card?' },
        { term: 'cash', meaning: '현금', example: "Sorry, I don't have any cash." },
      ],
      tip: '$15.80은 “fifteen eighty”라고 읽어요. 미국은 가격표에 세금(tax)이 빠져 있어서 계산할 때 금액이 조금 더 나올 수 있어요.',
    },
    bag: {
      id: 'bag',
      line: { en: 'Thanks! Do you need a bag?', ko: '감사합니다! 봉투 필요하세요?' },
      options: [
        {
          id: 'bag-best-no',
          text: { en: 'No, thanks.', ko: '아니요, 괜찮아요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'bag-best-yes',
          text: { en: 'Yes, please.', ko: '네, 주세요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'bag-wrong',
          text: { en: 'Vinyl bag, please.', ko: '비닐봉지 주세요.' },
          quality: 'wrong',
          next: 'bag',
          feedback: {
            en: '“Vinyl bag” is not used in English. Say “plastic bag”, or just “Yes, please.”',
            ko: '‘비닐봉지’는 영어로 plastic bag이에요. 여기서는 간단히 “Yes, please.”라고 하면 돼요.',
          },
        },
      ],
      vocab: [
        { term: 'plastic bag', meaning: '비닐봉지', example: 'Can I get a plastic bag?' },
        { term: 'No, thanks.', meaning: '아니요, 괜찮아요.(사양할 때)', example: 'Do you want a receipt? No, thanks.' },
      ],
      tip: '‘비닐봉지’는 plastic bag, ‘쇼핑백’은 shopping bag이에요. 봉투값을 따로 받는 가게도 있어요.',
    },
    end: {
      id: 'end',
      line: { en: "Here's your receipt. Have a good one!", ko: '여기 영수증이요. 좋은 하루 보내세요!' },
      options: [],
      vocab: [{ term: 'Have a good one!', meaning: '좋은 하루 보내세요!', example: 'Thanks, see you! Have a good one!' }],
    },
  },
};
