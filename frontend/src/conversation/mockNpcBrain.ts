import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import type {
  AnalysisCandidate,
  ExpectedReply,
  Intent,
  NpcLine,
  OrderSlots,
  Recommendation,
  TurnResult,
} from './types';

/*
 * 실제 LLM이 정해지기 전까지 쓰는 규칙 기반 NPC 응답기다.
 * 정해진 정답 문장 대신 키워드로 의도와 주문 정보를 뽑아, 주제가 바뀌어도
 * 대화가 끊기지 않게 하는 것(REQ-08·10)을 흉내 낸다. 문장은 예시 콘텐츠다.
 */

export interface LearnerTurnRecord {
  text: string;
  intent: Intent;
  usedKorean: boolean;
  suggestion: string | null;
}

export interface BrainState {
  npcId: NpcId;
  order: OrderSlots;
  /** 결제까지 마친 마지막 주문. 대화 후 피드백에서 의사소통 결과로 쓴다. */
  completedOrder: OrderSlots | null;
  lastExpects: ExpectedReply;
  learnerTurns: LearnerTurnRecord[];
}

const KOREAN_PATTERN = /[가-힣]/;

const DRINK_WORDS: Record<string, string> = {
  latte: 'latte',
  라떼: 'latte',
  라테: 'latte',
  americano: 'americano',
  아메리카노: 'americano',
  cappuccino: 'cappuccino',
  카푸치노: 'cappuccino',
  espresso: 'espresso',
  에스프레소: 'espresso',
  'hot chocolate': 'hot chocolate',
  핫초코: 'hot chocolate',
  tea: 'tea',
  홍차: 'tea',
  coffee: 'coffee',
  커피: 'coffee',
  water: 'water',
  물: 'water',
};

const FOOD_WORDS: Record<string, string> = {
  croissant: 'croissant',
  크루아상: 'croissant',
  크로와상: 'croissant',
  cake: 'cake',
  케이크: 'cake',
  케잌: 'cake',
  muffin: 'muffin',
  머핀: 'muffin',
  donut: 'donut',
  도넛: 'donut',
  cupcake: 'cupcake',
  컵케이크: 'cupcake',
};

/** 정해진 메뉴만 온도를 묻는다. */
const DRINKS_WITH_TEMPERATURE = ['latte', 'americano', 'coffee', 'tea', 'cappuccino'];

function escapeRegExp(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 영어 단어는 단어 경계로 찾는다('nice'의 'ice', 'this'의 'hi'를 잘못 잡지 않도록).
 * 한국어는 조사가 붙으므로 부분 문자열로 찾는다.
 */
function containsWord(text: string, word: string): boolean {
  if (KOREAN_PATTERN.test(word)) {
    return text.includes(word);
  }
  return new RegExp(`\\b${escapeRegExp(word)}\\b`).test(text);
}

function includesAny(text: string, words: readonly string[]): boolean {
  return words.some((word) => containsWord(text, word));
}

function findWord(text: string, dictionary: Record<string, string>): string | undefined {
  // 'hot chocolate'처럼 긴 표현이 'hot'보다 먼저 잡히도록 긴 단어부터 찾는다.
  const words = Object.keys(dictionary).sort((a, b) => b.length - a.length);
  const match = words.find((word) => containsWord(text, word));
  return match ? dictionary[match] : undefined;
}

export function extractSlots(text: string): OrderSlots {
  const slots: OrderSlots = {};
  const drink = findWord(text, DRINK_WORDS);
  const food = findWord(text, FOOD_WORDS);
  if (drink) slots.drink = drink;
  if (food) slots.food = food;

  if (includesAny(text, ['iced', 'ice', 'cold', '아이스', '차가운', '시원한'])) {
    slots.temperature = 'iced';
  } else if (
    slots.drink !== 'hot chocolate' &&
    includesAny(text, ['hot', 'warm', '따뜻', '뜨거운', '핫'])
  ) {
    slots.temperature = 'hot';
  }

  if (includesAny(text, ['for here', 'eat here', '여기서', '먹고 갈', '마시고 갈'])) {
    slots.place = 'for here';
  } else if (includesAny(text, ['to go', 'take out', 'takeout', '포장', '테이크아웃', '가져갈'])) {
    slots.place = 'to go';
  }

  if (includesAny(text, ['card', '카드'])) {
    slots.payment = 'card';
  } else if (includesAny(text, ['cash', '현금'])) {
    slots.payment = 'cash';
  }
  return slots;
}

export function classifyIntent(text: string, slots: OrderSlots, expects: ExpectedReply): Intent {
  if (includesAny(text, ['how much', 'price', '얼마', '가격'])) return 'ASK_PRICE';
  if (includesAny(text, ['recommend', 'popular', 'best', 'suggest', '추천', '뭐가 맛있'])) {
    return 'ASK_RECOMMENDATION';
  }
  if (expects === 'PAYMENT' && slots.payment) return 'PAY';
  if (slots.payment && includesAny(text, ['pay', '계산', '결제'])) return 'PAY';
  if (slots.drink) return 'ORDER_DRINK';
  if (slots.food) return 'ORDER_FOOD';
  if (expects === 'TEMPERATURE' && slots.temperature) return 'ORDER_DRINK';
  if (expects === 'HERE_OR_TO_GO' && slots.place) return 'ORDER_DRINK';
  if (expects === 'DIRECTIONS') {
    if (includesAny(text, ["don't know", 'not sure', 'no idea', '모르', '몰라'])) {
      return 'DONT_KNOW';
    }
    if (
      includesAny(text, [
        'there',
        'straight',
        'park',
        'left',
        'right',
        'behind',
        'south',
        'near',
        'fountain',
        '저기',
        '분수',
        '공원',
        '뒤',
        '쪽',
      ])
    ) {
      return 'GIVE_DIRECTIONS';
    }
  }
  if (includesAny(text, ['your name', 'who are you', '이름'])) return 'ASK_NAME';
  if (includesAny(text, ['thank', 'thanks', '고마', '감사'])) return 'THANKS';
  if (includesAny(text, ['bye', 'see you', 'good night', '잘 있', '안녕히'])) return 'GOODBYE';
  if (includesAny(text, ['weather', 'sunny', 'rain', 'nice day', 'beautiful day', '날씨'])) {
    return 'SMALL_TALK';
  }
  if (includesAny(text, ['hello', 'hi', 'hey', 'how are you', 'good morning', '안녕'])) {
    return 'GREETING';
  }
  if (includesAny(text, ['good', 'fine', 'great', 'tired', 'okay', '좋', '괜찮', '피곤'])) {
    return 'SMALL_TALK';
  }
  return 'UNKNOWN';
}

function withArticle(phrase: string): string {
  return /^[aeiou]/.test(phrase) ? `an ${phrase}` : `a ${phrase}`;
}

function capitalize(sentence: string): string {
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

function describeDrink(order: OrderSlots): string {
  const temperature = order.temperature ? `${order.temperature} ` : '';
  return `${temperature}${order.drink ?? 'drink'}`;
}

function line(text: string, korean: string, expects: ExpectedReply): NpcLine {
  return { text, korean, expects };
}

export function introLine(npcId: NpcId, trigger: DialogueTrigger): NpcLine {
  if (npcId === 'emma') {
    return line(
      'Hi there! Welcome in. What can I get for you today?',
      '안녕하세요! 어서 오세요. 오늘 뭐 드릴까요?',
      'ORDER',
    );
  }
  if (trigger === 'AMBIENT_TRIGGER') {
    return line(
      "Hi! Sorry to bother you. I'm looking for the fountain. Do you know where it is?",
      '안녕하세요! 방해해서 미안해요. 분수를 찾고 있는데, 어디 있는지 아세요?',
      'DIRECTIONS',
    );
  }
  return line(
    "Hey! It's a nice day for a walk, isn't it?",
    '안녕! 산책하기 좋은 날이지?',
    'SMALL_TALK',
  );
}

/** 주문 도중 잡담을 하면 대답한 뒤 하던 주문 질문으로 돌아온다. */
const PENDING_ORDER_QUESTIONS: Partial<Record<ExpectedReply, { text: string; korean: string }>> = {
  TEMPERATURE: { text: 'So, hot or iced?', korean: '그래서, 따뜻하게요 아이스로요?' },
  HERE_OR_TO_GO: { text: 'So, for here or to go?', korean: '그래서, 드시고 가세요 포장하세요?' },
  PAYMENT: { text: 'So, card or cash?', korean: '그래서, 카드인가요 현금인가요?' },
};

function resumePendingOrder(reply: NpcLine, state: BrainState): NpcLine {
  const pending = PENDING_ORDER_QUESTIONS[state.lastExpects];
  if (!pending) {
    return reply;
  }
  return line(
    `${reply.text} ${pending.text}`,
    `${reply.korean} ${pending.korean}`,
    state.lastExpects,
  );
}

function emmaReply(intent: Intent, state: BrainState): NpcLine {
  const { order } = state;
  switch (intent) {
    case 'GREETING':
      return line(
        "I'm doing great, thanks for asking! What would you like today?",
        '잘 지내요, 물어봐 줘서 고마워요! 오늘은 뭘 드릴까요?',
        'ORDER',
      );
    case 'ORDER_DRINK':
      if (order.drink && !order.temperature && DRINKS_WITH_TEMPERATURE.includes(order.drink)) {
        return line(
          `Sure! Would you like your ${order.drink} hot or iced?`,
          `좋아요! ${order.drink}는 따뜻하게 드릴까요, 아이스로 드릴까요?`,
          'TEMPERATURE',
        );
      }
      if (!order.place) {
        return line(
          `${capitalize(withArticle(describeDrink(order)))}, got it. Is that for here or to go?`,
          `${describeDrink(order)} 하나요, 알겠어요. 드시고 가세요, 포장하세요?`,
          'HERE_OR_TO_GO',
        );
      }
      return line(
        `Perfect. ${capitalize(withArticle(describeDrink(order)))} ${order.place}. That'll be $4.50. Card or cash?`,
        `좋아요. ${describeDrink(order)} ${order.place === 'to go' ? '포장' : '매장'}이요. 4달러 50센트입니다. 카드인가요, 현금인가요?`,
        'PAYMENT',
      );
    case 'ORDER_FOOD':
      return line(
        `Good choice! Our ${order.food}s are fresh this morning. Anything to drink with that?`,
        `좋은 선택이에요! ${order.food}는 오늘 아침에 구웠어요. 음료도 같이 드릴까요?`,
        'ORDER',
      );
    case 'ASK_PRICE':
      return line(
        'A latte is $4.50, an americano is $3.75, and a croissant is $3.25.',
        '라테는 4달러 50센트, 아메리카노는 3달러 75센트, 크루아상은 3달러 25센트예요.',
        'ORDER',
      );
    case 'ASK_RECOMMENDATION':
      return line(
        'Our iced vanilla latte is really popular. The strawberry cake is amazing, too!',
        '아이스 바닐라 라테가 정말 인기 많아요. 딸기 케이크도 정말 맛있어요!',
        'ORDER',
      );
    case 'PAY':
      return line(
        `${order.payment === 'cash' ? 'Cash is fine.' : 'Card is fine.'} Thank you! Your order will be ready in a minute.`,
        `${order.payment === 'cash' ? '현금 좋아요.' : '카드 좋아요.'} 감사합니다! 주문하신 건 곧 준비돼요.`,
        'SMALL_TALK',
      );
    case 'SMALL_TALK':
      return resumePendingOrder(
        line(
          "That's nice! It's a beautiful day, perfect weather for an iced coffee.",
          '좋네요! 날씨가 정말 좋아서 아이스 커피 마시기 딱 좋은 날이에요.',
          'OPEN',
        ),
        state,
      );
    case 'ASK_NAME':
      return resumePendingOrder(
        line(
          "I'm Emma. I've worked here for two years.",
          '저는 Emma예요. 여기서 2년째 일하고 있어요.',
          'SMALL_TALK',
        ),
        state,
      );
    case 'THANKS':
      return line("You're welcome! Have a great day.", '천만에요! 좋은 하루 보내세요.', 'OPEN');
    case 'GOODBYE':
      return line('Bye! See you next time.', '안녕히 가세요! 다음에 또 봬요.', 'OPEN');
    default:
      return line(
        "Sorry, I didn't quite catch that. Could you say it one more time?",
        '죄송해요, 잘 못 들었어요. 한 번만 더 말해 줄래요?',
        state.lastExpects,
      );
  }
}

function alexReply(intent: Intent, state: BrainState): NpcLine {
  switch (intent) {
    case 'GIVE_DIRECTIONS':
      return line(
        'Oh, in the park over there? Got it. Thank you so much!',
        '아, 저쪽 공원 안이요? 알겠어요. 정말 고마워요!',
        'SMALL_TALK',
      );
    case 'DONT_KNOW':
      return line(
        "No worries! I'll ask someone else. Have a nice day!",
        '괜찮아요! 다른 사람한테 물어볼게요. 좋은 하루 보내요!',
        'OPEN',
      );
    case 'GREETING':
      return line(
        "I'm good! Just taking a walk around town. How about you?",
        '잘 지내! 그냥 동네 산책 중이야. 너는?',
        'SMALL_TALK',
      );
    case 'SMALL_TALK':
      return line(
        'Same here. The sun feels great today. Have you tried the cafe across the street?',
        '나도 그래. 오늘 햇살이 정말 좋다. 길 건너 카페 가 봤어?',
        'SMALL_TALK',
      );
    case 'ASK_RECOMMENDATION':
    case 'ORDER_DRINK':
    case 'ORDER_FOOD':
      return line(
        'You should try the cafe across the street. Their lattes are great!',
        '길 건너 카페에 가 봐. 거기 라테가 정말 맛있어!',
        'SMALL_TALK',
      );
    case 'ASK_NAME':
      return line(
        "I'm Alex. I live just down the street. Nice to meet you!",
        '나는 Alex야. 이 길 아래쪽에 살아. 만나서 반가워!',
        'SMALL_TALK',
      );
    case 'THANKS':
      return line('Anytime!', '언제든지!', 'OPEN');
    case 'GOODBYE':
      return line('See you around!', '또 보자!', 'OPEN');
    default:
      return line('Sorry, what was that?', '미안, 뭐라고 했어?', state.lastExpects);
  }
}

/** 한국어가 섞인 발화를 영어 한 문장으로 바꿔 말하는 예시를 만든다(REQ-10). */
export function suggestEnglish(analysis: AnalysisCandidate, order: OrderSlots): string | null {
  switch (analysis.intent) {
    case 'ORDER_DRINK':
      if (analysis.slots.drink) {
        return `Can I get ${withArticle(describeDrink(order))}, please?`;
      }
      if (analysis.slots.temperature) {
        return `${analysis.slots.temperature === 'iced' ? 'Iced' : 'Hot'}, please.`;
      }
      if (analysis.slots.place) {
        return `${analysis.slots.place === 'to go' ? 'To go' : 'For here'}, please.`;
      }
      return null;
    case 'ORDER_FOOD':
      return `Can I get ${withArticle(order.food ?? 'croissant')}, please?`;
    case 'ASK_PRICE':
      return 'How much is it?';
    case 'ASK_RECOMMENDATION':
      return 'What do you recommend?';
    case 'PAY':
      return `I'll pay by ${analysis.slots.payment ?? 'card'}.`;
    case 'GIVE_DIRECTIONS':
      return "It's in the park, just over there.";
    case 'DONT_KNOW':
      return "Sorry, I'm not sure.";
    case 'ASK_NAME':
      return "What's your name?";
    case 'THANKS':
      return 'Thank you so much!';
    case 'GOODBYE':
      return 'Bye! See you next time.';
    case 'GREETING':
      return 'Hi! How are you?';
    default:
      return null;
  }
}

export function createBrain(npcId: NpcId, firstLine: NpcLine): BrainState {
  return {
    npcId,
    order: {},
    completedOrder: null,
    lastExpects: firstLine.expects,
    learnerTurns: [],
  };
}

/** 사용자 한 턴을 해석하고 NPC 대답을 만든다. state는 대화가 이어지도록 갱신된다. */
export function respondToLearner(state: BrainState, learnerText: string): TurnResult {
  const text = learnerText.toLowerCase();
  const slots = extractSlots(text);
  state.order = { ...state.order, ...slots };
  const intent = classifyIntent(text, slots, state.lastExpects);
  const analysis: AnalysisCandidate = {
    intent,
    slots,
    usedKorean: KOREAN_PATTERN.test(learnerText),
  };

  const npcLine = state.npcId === 'emma' ? emmaReply(intent, state) : alexReply(intent, state);
  const suggestion = analysis.usedKorean ? suggestEnglish(analysis, state.order) : null;
  if (intent === 'PAY') {
    // 결제가 끝난 주문은 비워 다음 주문을 새로 받을 수 있게 한다.
    state.completedOrder = state.order;
    state.order = {};
  }
  state.lastExpects = npcLine.expects;
  state.learnerTurns.push({
    text: learnerText,
    intent,
    usedKorean: analysis.usedKorean,
    suggestion,
  });

  return { npcLine, analysis, suggestion, recommendation: recommendationFor(npcLine.expects) };
}

function word(english: string, korean: string) {
  return { english, korean };
}

const sentence = word;

/**
 * NPC가 지금 기대하는 대답에 맞춰 대답할 때마다 자동으로 보여 주는 추천 단어·문장(REQ-11).
 * 하나의 정답을 강요하지 않도록 서로 다른 대답을 두 가지 이상 둔다. 문장은 예시 콘텐츠다.
 */
const RECOMMENDATIONS: Record<ExpectedReply, Recommendation> = {
  ORDER: {
    words: [
      word('latte', '라테'),
      word('americano', '아메리카노'),
      word('croissant', '크루아상'),
      word('please', '부탁해요'),
    ],
    sentences: [
      sentence('Can I get an iced latte, please?', '아이스 라테 한 잔 주시겠어요?'),
      sentence('What do you recommend?', '뭘 추천하세요?'),
    ],
  },
  TEMPERATURE: {
    words: [word('hot', '따뜻한'), word('iced', '얼음을 넣은')],
    sentences: [
      sentence('Iced, please.', '아이스로 주세요.'),
      sentence('Hot, please.', '따뜻하게 주세요.'),
    ],
  },
  HERE_OR_TO_GO: {
    words: [word('for here', '먹고 갈게요'), word('to go', '포장')],
    sentences: [
      sentence('To go, please.', '포장해 주세요.'),
      sentence('For here, please.', '먹고 갈게요.'),
    ],
  },
  PAYMENT: {
    words: [word('card', '카드'), word('cash', '현금'), word('pay', '계산하다')],
    sentences: [
      sentence("I'll pay by card.", '카드로 계산할게요.'),
      sentence('Can I pay in cash?', '현금으로 내도 되나요?'),
    ],
  },
  SMALL_TALK: {
    words: [word('great', '아주 좋은'), word('today', '오늘'), word('weather', '날씨')],
    sentences: [
      sentence("It's a really nice day today!", '오늘 날씨 정말 좋네요!'),
      sentence("I'm doing great, thanks.", '저는 잘 지내요, 고마워요.'),
    ],
  },
  DIRECTIONS: {
    words: [
      word('fountain', '분수'),
      word('park', '공원'),
      word('over there', '저쪽에'),
      word('straight', '똑바로'),
    ],
    sentences: [
      sentence("It's in the park, just over there.", '저기 공원 안에 있어요.'),
      sentence("Sorry, I'm not sure.", '미안해요, 잘 모르겠어요.'),
    ],
  },
  OPEN: {
    words: [word('thank you', '고마워요'), word('see you', '또 봐요')],
    sentences: [
      sentence('Thanks! Have a nice day.', '고마워요! 좋은 하루 보내세요.'),
      sentence('See you next time!', '다음에 또 봬요!'),
    ],
  },
};

export function recommendationFor(expects: ExpectedReply): Recommendation {
  return RECOMMENDATIONS[expects];
}
