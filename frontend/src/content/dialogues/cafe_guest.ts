import type { DialogueScript } from '../../game/types';

// 카페 손님 Leo: 합석을 묻고 가벼운 스몰 토크를 나누는 대화입니다.
export const cafeGuestDialogue: DialogueScript = {
  id: 'cafe_guest',
  npcId: 'cafe_guest',
  situation: '카페 테이블에 손님 Leo가 앉아 있어요. 옆자리에 앉아도 되는지 묻고 가볍게 이야기를 나눠 보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: { en: 'Oh, hi there!', ko: '아, 안녕하세요!' },
      options: [
        {
          id: 'start-best',
          text: { en: 'Hi! Is this seat taken?', ko: '안녕하세요! 이 자리 주인 있나요?' },
          quality: 'best',
          next: 'seat',
          feedback: { en: 'Very polite!', ko: '아주 정중한 질문이에요!' },
        },
        {
          id: 'start-ok',
          text: { en: 'I sit here.', ko: '저 여기 앉아요.' },
          quality: 'ok',
          next: 'seat',
          feedback: {
            en: 'He understands, but ask first: “Is this seat taken?” or “Can I sit here?”',
            ko: '뜻은 통하지만 허락을 구하지 않아 무례하게 들릴 수 있어요. “Is this seat taken?”이나 “Can I sit here?”라고 물어보세요.',
          },
        },
        {
          id: 'start-wrong',
          text: { en: 'Can you sit here?', ko: '당신이 여기 앉을 수 있어요?' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: '“Can you sit here?” asks about him. To ask for yourself, say “Can I sit here?”',
            ko: '“Can you sit here?”는 상대방이 앉을 수 있는지 묻는 말이에요. 내가 앉고 싶을 때는 “Can I sit here?”라고 해요.',
          },
        },
      ],
      freeInput: {
        // 허락을 구하는 질문만 인정합니다. ("I sit here." 같은 무례한 말은 통과하지 않아요.)
        accept: [
          ['taken'],
          ['if i sit'],
          ['can i sit'],
          ['may i sit'],
          ['could i sit'],
          ['is this seat'],
          ['anyone sitting'],
          ['someone sitting'],
          ['join you'],
        ],
        next: 'seat',
        sample: 'Excuse me, is this seat taken?',
      },
      vocab: [
        { term: 'Is this seat taken?', meaning: '이 자리 주인 있나요?', example: 'Excuse me, is this seat taken?' },
        { term: 'Can I sit here?', meaning: '여기 앉아도 될까요?', example: 'Hi! Can I sit here?' },
      ],
      tip: '붐비는 카페에서 빈자리에 앉기 전에는 “Is this seat taken?”이나 “Can I sit here?”라고 먼저 물어보는 게 예의예요.',
    },
    seat: {
      id: 'seat',
      line: { en: "It's free. Go ahead! I'm Leo, by the way.", ko: '비어 있어요. 앉으세요! 참, 저는 Leo예요.' },
      options: [
        {
          id: 'seat-best',
          text: { en: 'Thanks! Nice to meet you, Leo.', ko: '고마워요! 만나서 반가워요, Leo.' },
          quality: 'best',
          next: 'from',
        },
        {
          id: 'seat-ok',
          text: { en: 'Thanks.', ko: '고마워요.' },
          quality: 'ok',
          next: 'from',
          feedback: {
            en: 'Good! He told you his name, so add “Nice to meet you, Leo.”',
            ko: '좋아요! Leo가 이름을 말해 줬으니 “Nice to meet you, Leo.”를 덧붙이면 대화가 자연스럽게 이어져요.',
          },
        },
        {
          id: 'seat-wrong',
          text: { en: "Oh, sorry. I'll go.", ko: '아, 죄송해요. 갈게요.' },
          quality: 'wrong',
          next: 'seat',
          feedback: {
            en: "“It's free. Go ahead!” means you can sit. Sit down and say “Thanks!”",
            ko: "“It's free. Go ahead!”는 ‘비어 있으니 앉으세요’라는 뜻이에요. 앉으면서 “Thanks!”라고 답해요.",
          },
        },
      ],
      vocab: [
        { term: 'Go ahead.', meaning: '그렇게 하세요, 어서 하세요.', example: 'Can I use this pen? Sure, go ahead.' },
        { term: "It's free.", meaning: '(자리가) 비어 있어요.', example: "Is this seat taken? No, it's free." },
        { term: 'by the way', meaning: '그런데, 참고로', example: "By the way, I'm Leo." },
      ],
      tip: '“Is this seat taken?”에 “No.”라고 답하면 거절이 아니라 ‘아무도 없어요(앉아도 돼요)’라는 뜻이에요. 여기서 free는 ‘무료’가 아니라 ‘비어 있는’이라는 뜻이에요.',
    },
    from: {
      id: 'from',
      line: { en: 'Where are you from?', ko: '어디에서 오셨어요?' },
      options: [
        {
          id: 'from-best',
          text: { en: "I'm from Korea.", ko: '한국에서 왔어요.' },
          quality: 'best',
          next: 'weather',
        },
        {
          id: 'from-ok',
          text: { en: 'Korea.', ko: '한국이요.' },
          quality: 'ok',
          next: 'weather',
          feedback: {
            en: "Good! “I'm from Korea.” is a full sentence.",
            ko: "좋아요! “I'm from Korea.”라고 문장으로 말하면 더 자연스러워요.",
          },
        },
        {
          id: 'from-wrong',
          text: { en: "I'm Korea.", ko: '저는 한국이에요.' },
          quality: 'wrong',
          next: 'from',
          feedback: {
            en: "“I'm Korea” means you are a country! Say “I'm from Korea.” or “I'm Korean.”",
            ko: "“I'm Korea”는 ‘내가 한국이다’라는 뜻이 돼요. “I'm from Korea.” 또는 “I'm Korean.”이라고 해요.",
          },
        },
      ],
      freeInput: {
        // "I'm Korea." 같은 오답이 통과하지 않도록 from이나 Korean이 있어야 합니다.
        accept: [['from'], ['korean']],
        next: 'weather',
        sample: "I'm from Korea.",
      },
      vocab: [
        { term: 'Where are you from?', meaning: '어디에서 오셨어요?', example: "Where are you from? I'm from Canada." },
        { term: "I'm from ~", meaning: '~에서 왔어요', example: "I'm from Seoul." },
      ],
      tip: "나라 이름은 from과 함께(I'm from Korea), 국적은 형용사로(I'm Korean) 말해요.",
    },
    weather: {
      id: 'weather',
      line: { en: "Oh, cool! Nice weather today, isn't it?", ko: '오, 멋지네요! 오늘 날씨 좋죠?' },
      options: [
        {
          id: 'weather-best',
          text: { en: "Yes, it's really nice today!", ko: '네, 오늘 정말 좋네요!' },
          quality: 'best',
          next: 'visit',
        },
        {
          id: 'weather-ok',
          text: { en: 'Yes, weather good.', ko: '네, 날씨 좋아요.' },
          quality: 'ok',
          next: 'visit',
          feedback: {
            en: "He gets it! Try “Yes, it's really nice today!”",
            ko: "뜻은 통해요! “Yes, it's really nice today!”처럼 it's를 넣어 말해 보세요.",
          },
        },
        {
          id: 'weather-wrong',
          text: { en: "Yes, I'm nice.", ko: '네, 저는 착해요.' },
          quality: 'wrong',
          next: 'weather',
          feedback: {
            en: "“I'm nice” describes you, not the weather. Say “Yes, it's really nice today!”",
            ko: "“I'm nice”는 ‘나는 착한 사람이다’라는 뜻이에요. 날씨 이야기에는 주어 it을 써서 “Yes, it's really nice today!”라고 해요.",
          },
        },
      ],
      vocab: [
        { term: 'weather', meaning: '날씨', example: 'The weather is great today.' },
        { term: "isn't it?", meaning: '그렇죠?(동의를 구할 때)', example: "It's hot today, isn't it?" },
        { term: 'small talk', meaning: '가벼운 대화, 잡담', example: 'We made some small talk about the weather.' },
      ],
      tip: '날씨는 처음 만난 사람과 나누기 좋은 스몰 토크(small talk) 주제예요. 날씨를 말할 때는 주어로 it을 써요.',
    },
    visit: {
      id: 'visit',
      line: { en: 'Is this your first time at Sunny Cafe?', ko: '써니 카페는 처음이세요?' },
      options: [
        {
          id: 'visit-best',
          text: { en: 'Yes, it is. What do you recommend?', ko: '네, 처음이에요. 뭘 추천하세요?' },
          quality: 'best',
          next: 'drink',
        },
        {
          id: 'visit-ok',
          text: { en: 'Yes. What is good?', ko: '네. 뭐가 좋아요?' },
          quality: 'ok',
          next: 'drink',
          feedback: {
            en: 'That works! “What do you recommend?” is the most natural way to ask.',
            ko: '통하긴 해요! 추천을 부탁할 때는 “What do you recommend?”가 가장 자연스러워요.',
          },
        },
        {
          id: 'visit-wrong',
          text: { en: "Yes, I'm first.", ko: '네, 제가 1등이에요.' },
          quality: 'wrong',
          next: 'visit',
          feedback: {
            en: "“I'm first” means you are number one. Say “Yes, it's my first time.”",
            ko: "“I'm first”는 ‘내가 첫 번째(1등)다’라는 뜻이에요. 처음 왔다면 “Yes, it's my first time.”이라고 해요.",
          },
        },
      ],
      vocab: [{ term: 'What do you recommend?', meaning: '뭘 추천하세요?', example: 'What do you recommend here?' }],
    },
    drink: {
      id: 'drink',
      line: {
        en: "You should try the hot chocolate. It's the best in town!",
        ko: '핫초코를 꼭 마셔 보세요. 마을에서 제일 맛있어요!',
      },
      options: [
        {
          id: 'drink-best',
          text: { en: "Sounds good! I'll try it.", ko: '좋네요! 마셔 볼게요.' },
          quality: 'best',
          next: 'bye',
          completesObjective: 'cafe-chat',
        },
        {
          id: 'drink-ok',
          text: { en: 'Okay.', ko: '네.' },
          quality: 'ok',
          next: 'bye',
          feedback: {
            en: 'Fine! “Sounds good!” sounds more excited.',
            ko: '괜찮아요! “Sounds good!”이라고 하면 추천이 반갑다는 느낌이 더 잘 전해져요.',
          },
          completesObjective: 'cafe-chat',
        },
        {
          id: 'drink-wrong',
          text: { en: "Yes, I'm the best!", ko: '네, 제가 최고예요!' },
          quality: 'wrong',
          next: 'drink',
          feedback: {
            en: "Leo said the hot chocolate is the best. Answer “Sounds good! I'll try it.”",
            ko: "Leo는 핫초코가 최고라고 한 거예요. 추천에는 “Sounds good! I'll try it.”이라고 답해요.",
          },
        },
      ],
      vocab: [
        { term: 'Sounds good!', meaning: '좋아요!, 좋네요!', example: "Let's get lunch. Sounds good!" },
        { term: 'You should try ~', meaning: '~를 꼭 먹어(해) 보세요', example: 'You should try the pancakes.' },
        { term: 'hot chocolate', meaning: '핫초코', example: 'I love hot chocolate in winter.' },
      ],
      tip: '‘핫초코’는 영어로 hot chocolate 또는 hot cocoa라고 해요. “You should ~”는 강요가 아니라 ‘~해 보세요’라는 가벼운 추천이에요.',
    },
    bye: {
      id: 'bye',
      line: { en: 'Well, enjoy your day! It was nice talking to you.', ko: '그럼 좋은 하루 보내세요! 이야기 즐거웠어요.' },
      options: [
        {
          id: 'bye-best',
          text: { en: 'You too! See you around.', ko: '저도요! 또 봐요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'bye-ok',
          text: { en: 'Me too.', ko: '저도요.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: 'He understands, but “You too!” is the natural reply here.',
            ko: '뜻은 통하지만, 상대가 한 좋은 말을 돌려줄 때는 “You too!”가 더 자연스러워요.',
          },
        },
        {
          id: 'bye-wrong',
          text: { en: 'Hello! Nice to meet you.', ko: '안녕하세요! 처음 뵙겠습니다.' },
          quality: 'wrong',
          next: 'bye',
          feedback: {
            en: 'That is for meeting someone. When you part, say “You too! See you around.”',
            ko: '처음 만날 때 하는 인사예요. 헤어질 때는 “You too! See you around.”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'nice talking to you', meaning: '이야기 즐거웠어요', example: 'It was nice talking to you!' },
        { term: 'You too!', meaning: '당신도요!', example: 'Have a nice weekend! You too!' },
        { term: 'See you around.', meaning: '또 봐요.', example: 'Bye, Leo! See you around.' },
      ],
      tip: '“Have a nice day!”, “It was nice talking to you.”처럼 상대가 좋은 말을 해 주면 “You too!”로 답해요.',
    },
    end: {
      id: 'end',
      line: { en: 'Take care! Enjoy the hot chocolate.', ko: '잘 가요! 핫초코 맛있게 드세요.' },
      options: [],
      vocab: [{ term: 'Take care!', meaning: '잘 가요!, 몸조심해요!', example: 'See you tomorrow. Take care!' }],
    },
  },
};
