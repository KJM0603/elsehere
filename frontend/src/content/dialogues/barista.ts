import type { DialogueScript } from '../../game/types';

// 주문으로 인정할 음료 이름입니다. 단어 경계로 비교하므로 복수형도 함께 적습니다.
const DRINK_WORDS = [
  'coffee',
  'coffees',
  'latte',
  'lattes',
  'americano',
  'americanos',
  'tea',
  'teas',
  'cappuccino',
  'cappuccinos',
  'mocha',
  'mochas',
  'espresso',
  'macchiato',
  'cold brew',
  'juice',
  'lemonade',
  'smoothie',
  'hot chocolate',
  'cocoa',
  'milk',
  'flat white',
  'chai',
  'frappuccino',
];
// 주문 표현으로 인정할 틀입니다. 음료 이름만 있거나 'I am latte' 같은 문장은 통과하지 않아요.
const ORDER_FRAMES = [
  ['can', 'i'],
  ['could', 'i'],
  ['may', 'i'],
  ["i'd", 'like'],
  ['id', 'like'],
  ['i', 'would', 'like'],
  ["i'll", 'have'],
  ['ill', 'have'],
  ['i', 'will', 'have'],
  ["i'll", 'take'],
  ['ill', 'take'],
  ['please'],
];

// 써니 카페 바리스타 Mia: 음료를 주문하고 계산하는 대화입니다.
export const baristaDialogue: DialogueScript = {
  id: 'barista',
  npcId: 'barista',
  situation: '써니 카페 카운터 앞이에요. 마시고 싶은 음료를 주문하고 계산해 보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: {
        en: 'Hi! Welcome to Sunny Cafe. What can I get for you?',
        ko: '안녕하세요! 써니 카페에 오신 걸 환영해요. 뭐로 드릴까요?',
      },
      options: [
        {
          id: 'start-best',
          text: { en: 'Can I get an iced latte, please?', ko: '아이스 라테 한 잔 주시겠어요?' },
          quality: 'best',
          next: 'size',
          feedback: { en: 'Nice! That is how people order in the US.', ko: '좋아요! 미국에서 실제로 주문할 때 쓰는 표현이에요.' },
          completesObjective: 'cafe-order',
        },
        {
          id: 'start-ok',
          text: { en: 'Iced latte.', ko: '아이스 라테요.' },
          quality: 'ok',
          next: 'size',
          feedback: {
            en: 'She understands, but add “Can I get ..., please?” to sound polite.',
            ko: '주문은 되지만 조금 퉁명스럽게 들려요. “Can I get an iced latte, please?”처럼 말해 보세요.',
          },
          completesObjective: 'cafe-order',
        },
        {
          id: 'start-wrong',
          text: { en: 'I am latte.', ko: '저는 라테예요.' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: '“I am latte” means you ARE a latte! Say “Can I get a latte, please?”',
            ko: '“I am latte”는 ‘내가 라테다’라는 뜻이에요. ‘저는 라테요’를 그대로 옮기지 말고 “Can I get a latte, please?”라고 해요.',
          },
        },
      ],
      freeInput: {
        accept: ORDER_FRAMES.flatMap((frame) => DRINK_WORDS.map((drink) => [...frame, drink])),
        next: 'size',
        sample: 'Can I get a hot americano, please?',
        completesObjective: 'cafe-order',
      },
      vocab: [
        { term: 'What can I get for you?', meaning: '뭐로 드릴까요?', example: 'Hi! What can I get for you today?' },
        { term: 'Can I get ~, please?', meaning: '~ 주시겠어요?', example: 'Can I get a hot tea, please?' },
        { term: 'iced', meaning: '차가운, 얼음을 넣은', example: "I'd like an iced americano." },
      ],
      tip: "주문할 때는 “Can I get ~, please?”가 가장 자연스러워요. “I'll have ~, please.”도 자주 써요. “Can I get ~, please?” 형태로 원하는 음료를 직접 입력해 봐도 좋아요.",
    },
    size: {
      id: 'size',
      line: {
        en: 'Sure! What size would you like? Small, medium, or large?',
        ko: '네! 어떤 사이즈로 드릴까요? 스몰, 미디엄, 라지가 있어요.',
      },
      options: [
        {
          id: 'size-best',
          text: { en: 'Medium, please.', ko: '미디엄으로 주세요.' },
          quality: 'best',
          next: 'here',
        },
        {
          id: 'size-ok',
          text: { en: 'Medium.', ko: '미디엄.' },
          quality: 'ok',
          next: 'here',
          feedback: {
            en: 'Good! Adding “please” sounds more polite.',
            ko: '좋아요! 끝에 “please”를 붙이면 더 공손하게 들려요.',
          },
        },
        {
          id: 'size-wrong',
          text: { en: 'Yes, please.', ko: '네, 주세요.' },
          quality: 'wrong',
          next: 'size',
          feedback: {
            en: 'She asked which size. Pick one: “Medium, please.”',
            ko: '어떤 사이즈인지 물었으니 예/아니요로 답할 수 없어요. “Medium, please.”처럼 사이즈를 골라 말해요.',
          },
        },
      ],
      vocab: [
        { term: 'What size would you like?', meaning: '어떤 사이즈로 드릴까요?', example: 'What size would you like for your coffee?' },
        { term: 'medium', meaning: '중간 크기', example: 'A medium latte, please.' },
      ],
    },
    here: {
      id: 'here',
      line: { en: 'For here or to go?', ko: '여기서 드세요, 아니면 가져가세요?' },
      options: [
        {
          id: 'here-best-stay',
          text: { en: 'For here, please.', ko: '여기서 마실게요.' },
          quality: 'best',
          next: 'name',
        },
        {
          id: 'here-best-go',
          text: { en: 'To go, please.', ko: '가져갈게요.' },
          quality: 'best',
          next: 'name',
        },
        {
          id: 'here-ok',
          text: { en: 'Takeout, please.', ko: '테이크아웃이요.' },
          quality: 'ok',
          next: 'name',
          feedback: {
            en: 'She gets it, but in a cafe “To go, please.” is more natural.',
            ko: '통하긴 하지만 미국 카페에서는 “To go, please.”라고 하는 게 더 자연스러워요.',
          },
        },
      ],
      vocab: [
        { term: 'for here', meaning: '매장에서 먹고 마시는', example: 'One coffee for here, please.' },
        { term: 'to go', meaning: '포장해서 가져가는', example: 'Two lattes to go, please.' },
      ],
      tip: '‘테이크아웃’ 대신 미국 카페에서는 “to go”라고 해요. 매장에서 마실 때는 “for here”라고 해요.',
    },
    name: {
      id: 'name',
      line: { en: 'Got it. Can I get a name for the order?', ko: '알겠어요. 주문하신 분 이름을 알려 주시겠어요?' },
      options: [
        {
          id: 'name-best',
          text: { en: "Sure, it's Minji.", ko: '네, 민지예요.' },
          quality: 'best',
          next: 'price',
        },
        {
          id: 'name-ok',
          text: { en: 'Minji.', ko: '민지.' },
          quality: 'ok',
          next: 'price',
          feedback: {
            en: "That works! “Sure, it's Minji.” sounds friendlier.",
            ko: "통해요! “Sure, it's Minji.”라고 하면 더 친절하게 들려요.",
          },
        },
        {
          id: 'name-wrong',
          text: { en: 'Yes, you can.', ko: '네, 그러셔도 돼요.' },
          quality: 'wrong',
          next: 'name',
          feedback: {
            en: "She is asking for your name, not for permission. Say “Sure, it's Minji.”",
            ko: "“Can I get ~?”은 허락을 구하는 게 아니라 ‘~를 알려 주세요’라는 부탁이에요. “Sure, it's Minji.”처럼 이름을 말해요.",
          },
        },
      ],
      vocab: [{ term: 'name for the order', meaning: '주문자 이름', example: 'Can I get a name for the order?' }],
      tip: '미국 카페에서는 컵에 이름을 적어 두었다가 음료가 나오면 이름을 불러 줘요.',
    },
    price: {
      id: 'price',
      line: { en: "Thanks! That's $4.50.", ko: '감사합니다! 4달러 50센트예요.' },
      options: [
        {
          id: 'price-best-cash',
          text: { en: 'Here you go.', ko: '여기 있어요.' },
          quality: 'best',
          next: 'receipt',
          completesObjective: 'cafe-pay',
        },
        {
          id: 'price-best-card',
          text: { en: 'Can I pay by card?', ko: '카드로 계산해도 되나요?' },
          quality: 'best',
          next: 'card',
          completesObjective: 'cafe-pay',
        },
        {
          id: 'price-wrong',
          text: { en: "You're welcome.", ko: '천만에요.' },
          quality: 'wrong',
          next: 'price',
          feedback: {
            en: "“You're welcome” answers “Thank you”. When you hand over money, say “Here you go.”",
            ko: "“You're welcome”은 고맙다는 말에 대한 대답이에요. 돈을 건넬 때는 “Here you go.”라고 해요.",
          },
        },
      ],
      freeInput: {
        accept: [['here you go'], ['here you are'], ['here it is'], ["here's"], ['card'], ['cash'], ['pay']],
        next: 'receipt',
        sample: 'Here you go.',
        completesObjective: 'cafe-pay',
      },
      vocab: [
        { term: 'Here you go.', meaning: '여기 있어요.(물건이나 돈을 건넬 때)', example: 'Here you go. Keep the change.' },
        { term: 'pay by card', meaning: '카드로 계산하다', example: 'Can I pay by card?' },
        { term: 'four fifty', meaning: '4달러 50센트($4.50)', example: "That's four fifty." },
      ],
      tip: '$4.50은 보통 “four fifty”라고 읽어요. 가격을 말할 때는 dollars와 cents를 자주 생략해요.',
    },
    card: {
      id: 'card',
      line: { en: 'Sure! Just tap your card on the reader.', ko: '그럼요! 카드 단말기에 카드를 대 주세요.' },
      options: [
        {
          id: 'card-best',
          text: { en: 'Okay, here it is.', ko: '네, 여기요.' },
          quality: 'best',
          next: 'receipt',
        },
        {
          id: 'card-ok',
          text: { en: 'Okay.', ko: '네.' },
          quality: 'ok',
          next: 'receipt',
          feedback: {
            en: 'Fine! “Okay, here it is.” sounds more natural.',
            ko: '괜찮아요! 카드를 대면서 “Okay, here it is.”라고 하면 더 자연스러워요.',
          },
        },
        {
          id: 'card-wrong',
          text: { en: 'Tap your card, please.', ko: '카드를 대 주세요.' },
          quality: 'wrong',
          next: 'card',
          feedback: {
            en: 'That is her line! You can answer “Okay, here it is.”',
            ko: '점원이 한 말을 그대로 따라 하면 손님이 명령하는 말이 돼요. “Okay, here it is.”라고 답해요.',
          },
        },
      ],
      vocab: [
        { term: 'tap', meaning: '(카드를) 대다', example: 'You can tap your phone to pay.' },
        { term: 'card reader', meaning: '카드 단말기', example: 'The card reader is next to the register.' },
      ],
    },
    receipt: {
      id: 'receipt',
      line: { en: 'Thank you! Would you like a receipt?', ko: '감사합니다! 영수증 드릴까요?' },
      options: [
        {
          id: 'receipt-best-yes',
          text: { en: 'Yes, please.', ko: '네, 주세요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'receipt-best-no',
          text: { en: 'No, thanks.', ko: '아니요, 괜찮아요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'receipt-ok',
          text: { en: 'Yes, I want.', ko: '네, 원해요.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: '“I want” needs an object. Just say “Yes, please.”',
            ko: 'want 뒤에는 목적어가 필요해서 “Yes, I want.”는 어색해요. 간단히 “Yes, please.”라고 해요.',
          },
        },
      ],
      vocab: [{ term: 'receipt', meaning: '영수증', example: 'Can I get a receipt, please?' }],
      tip: 'receipt의 p는 소리 내지 않아요. [리씨트]처럼 발음해요.',
    },
    end: {
      id: 'end',
      line: {
        en: 'Your drink will be ready in a minute. Have a great day!',
        ko: '음료는 금방 준비돼요. 좋은 하루 보내세요!',
      },
      options: [],
      vocab: [{ term: 'in a minute', meaning: '곧, 금방', example: "I'll be there in a minute." }],
    },
  },
};
