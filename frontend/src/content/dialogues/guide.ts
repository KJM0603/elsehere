import type { DialogueScript } from '../../game/types';

// 마을 안내원 Sam: 인사와 자기소개를 연습하는 튜토리얼 대화입니다.
export const guideDialogue: DialogueScript = {
  id: 'guide',
  npcId: 'guide',
  situation: '마을 광장에서 안내원 Sam을 만났어요. 반갑게 인사하고 자기소개를 해 보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: { en: 'Hi there! Welcome to Maple Town.', ko: '안녕하세요! 메이플 타운에 오신 걸 환영해요.' },
      options: [
        {
          id: 'start-best',
          text: { en: 'Hi! Nice to meet you.', ko: '안녕하세요! 만나서 반가워요.' },
          quality: 'best',
          next: 'name',
          feedback: { en: 'Great! Friendly and natural.', ko: '좋아요! 친근하고 자연스러운 인사예요.' },
          completesObjective: 'town-greet',
        },
        {
          id: 'start-ok',
          text: { en: 'Hello.', ko: '안녕하세요.' },
          quality: 'ok',
          next: 'name',
          feedback: {
            en: 'Good! Add “Nice to meet you.” when you meet someone new.',
            ko: '좋아요! 처음 만난 사람에게는 “Nice to meet you.”를 덧붙이면 더 친근하게 들려요.',
          },
          completesObjective: 'town-greet',
        },
        {
          id: 'start-wrong',
          text: { en: 'Goodbye!', ko: '안녕히 계세요!' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: '“Goodbye” is for leaving. Try “Hi! Nice to meet you.”',
            ko: '“Goodbye”는 헤어질 때 하는 인사예요. 처음 만났을 때는 “Hi! Nice to meet you.”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'Welcome to ~', meaning: '~에 오신 걸 환영해요', example: 'Welcome to Maple Town!' },
        { term: 'Nice to meet you.', meaning: '만나서 반가워요.', example: "Hi, I'm Sam. Nice to meet you." },
      ],
      tip: '선택지를 골라 대답해요. 입력창이 있는 질문에서는 영어로 직접 답을 써도 돼요. 스피커 버튼(🔊)을 누르면 문장을 다시 들을 수 있어요.',
    },
    name: {
      id: 'name',
      line: { en: "I'm Sam, the town guide. What's your name?", ko: '저는 마을 안내원 Sam이에요. 이름이 뭐예요?' },
      options: [
        {
          id: 'name-best',
          text: { en: "I'm Minji.", ko: '저는 민지예요.' },
          quality: 'best',
          next: 'first',
        },
        {
          id: 'name-ok',
          text: { en: 'Minji.', ko: '민지요.' },
          quality: 'ok',
          next: 'first',
          feedback: {
            en: "Got it! A full sentence like “I'm Minji.” sounds more polite.",
            ko: "이해는 돼요! “I'm Minji.”처럼 문장으로 말하면 더 정중하게 들려요.",
          },
        },
        {
          id: 'name-wrong',
          text: { en: 'Fine, thank you. And you?', ko: '잘 지내요, 고마워요. 당신은요?' },
          quality: 'wrong',
          next: 'name',
          feedback: {
            en: "“Fine, thank you.” answers “How are you?”. Say “My name is ...” or “I'm ...”.",
            ko: "“Fine, thank you. And you?”는 “How are you?”(잘 지내요?)에 대한 대답이에요. 이름을 물으면 “My name is ~”나 “I'm ~”으로 답해요.",
          },
        },
      ],
      freeInput: {
        accept: [['my', 'name'], ["i'm"], ['im'], ['i', 'am'], ['call', 'me'], ["it's"], ['its'], ["name's"]],
        next: 'first',
        sample: 'My name is Minji.',
      },
      vocab: [
        { term: "What's your name?", meaning: '이름이 뭐예요?', example: "Hi! What's your name?" },
        { term: 'My name is ~', meaning: '제 이름은 ~예요', example: 'My name is Minji.' },
      ],
      tip: "입력창에 직접 써 보세요. 예: My name is Minji. / I'm Minji. 대소문자나 문장부호는 틀려도 괜찮아요.",
    },
    first: {
      id: 'first',
      line: {
        en: 'Nice to meet you! Is this your first time in Maple Town?',
        ko: '만나서 반가워요! 메이플 타운은 처음이에요?',
      },
      options: [
        {
          id: 'first-best',
          text: { en: "Yes, it's my first time here.", ko: '네, 여기는 처음이에요.' },
          quality: 'best',
          next: 'places',
        },
        {
          id: 'first-ok',
          text: { en: 'Yes, first time.', ko: '네, 처음이요.' },
          quality: 'ok',
          next: 'places',
          feedback: {
            en: "Good! “Yes, it's my first time here.” is a full, natural answer.",
            ko: "좋아요! “Yes, it's my first time here.”라고 하면 완전한 문장이라 더 자연스러워요.",
          },
        },
        {
          id: 'first-wrong',
          text: { en: 'Yes, I am first time.', ko: '네, 저는 처음 시간이에요.' },
          quality: 'wrong',
          next: 'first',
          feedback: {
            en: "“I am first time” is not correct. Say “It's my first time.”",
            ko: "“I am first time”은 틀린 표현이에요. ‘처음이에요’는 “It's my first time.”이라고 해요.",
          },
        },
      ],
      vocab: [{ term: 'first time', meaning: '처음', example: "It's my first time in Korea." }],
      tip: "한국어 ‘저는 처음이에요’를 그대로 옮긴 “I am first time”은 아주 흔한 실수예요. “It's my first time.”으로 기억해 두세요.",
    },
    places: {
      id: 'places',
      line: {
        en: "Great! There's a cafe, a restaurant, a clinic, and a store around the plaza.",
        ko: '좋아요! 광장 주변에 카페, 레스토랑, 병원, 가게가 있어요.',
      },
      options: [
        {
          id: 'places-best',
          text: { en: 'Cool! Where should I go first?', ko: '멋지네요! 어디부터 가 보면 좋을까요?' },
          quality: 'best',
          next: 'suggest',
        },
        {
          id: 'places-ok',
          text: { en: 'Where go first?', ko: '어디 먼저 가요?' },
          quality: 'ok',
          next: 'suggest',
          feedback: {
            en: 'I understand you! Try “Where should I go first?”',
            ko: '뜻은 통해요! 문법에 맞게 “Where should I go first?”라고 해 보세요.',
          },
        },
        {
          id: 'places-wrong',
          text: { en: 'See you tomorrow!', ko: '내일 봐요!' },
          quality: 'wrong',
          next: 'places',
          feedback: {
            en: 'That ends the talk. Ask “Where should I go first?”',
            ko: '대화를 끝내는 인사예요. 어디부터 가면 좋을지 물어보려면 “Where should I go first?”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'plaza', meaning: '광장', example: "Let's meet at the plaza." },
        { term: 'around', meaning: '~ 주변에', example: 'There are many shops around the plaza.' },
        { term: 'clinic', meaning: '병원, 의원', example: 'I need to go to the clinic.' },
      ],
      tip: 'clinic은 동네의 작은 병원(의원)이에요. 큰 종합병원은 hospital이라고 해요.',
    },
    suggest: {
      id: 'suggest',
      line: {
        en: 'Try Sunny Cafe first. Just go in and talk to Mia, the barista.',
        ko: '먼저 써니 카페에 가 보세요. 안에 들어가서 바리스타 Mia에게 말을 걸면 돼요.',
      },
      options: [
        {
          id: 'suggest-best',
          text: { en: 'Okay, I will. Thanks, Sam!', ko: '네, 그럴게요. 고마워요, Sam!' },
          quality: 'best',
          next: 'lost',
        },
        {
          id: 'suggest-ok',
          text: { en: 'Okay.', ko: '네.' },
          quality: 'ok',
          next: 'lost',
          feedback: {
            en: 'Good! Adding “Thanks!” sounds warmer.',
            ko: '좋아요! 도움을 받았으니 “Thanks!”를 덧붙이면 더 따뜻하게 들려요.',
          },
        },
        {
          id: 'suggest-wrong',
          text: { en: "You're welcome.", ko: '천만에요.' },
          quality: 'wrong',
          next: 'suggest',
          feedback: {
            en: "“You're welcome” answers “Thank you”. Here, say “Thanks!”",
            ko: "“You're welcome”은 상대가 고맙다고 할 때 하는 대답이에요. 도움을 받았으니 “Thanks!”라고 해요.",
          },
        },
      ],
      vocab: [
        { term: 'barista', meaning: '바리스타(커피를 만드는 직원)', example: 'The barista made my latte.' },
        { term: 'Try ~', meaning: '~해 보세요, ~에 가 보세요', example: "Try the cafe. It's really good." },
      ],
      tip: '사람 가까이에서 Space 키를 누르면 대화를 시작할 수 있어요. 화면 왼쪽 위에서 지금 할 미션을 확인해 보세요.',
    },
    lost: {
      id: 'lost',
      line: {
        en: 'If you get lost, ask Emma. She knows the town really well.',
        ko: '길을 잃으면 Emma에게 물어보세요. 마을을 정말 잘 알거든요.',
      },
      options: [
        {
          id: 'lost-best',
          text: { en: 'Got it. See you later!', ko: '알겠어요. 나중에 봐요!' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'lost-ok',
          text: { en: 'Bye.', ko: '안녕히 계세요.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: 'Fine! “See you later!” sounds friendlier.',
            ko: '괜찮아요! “See you later!”라고 하면 더 친근하게 들려요.',
          },
        },
        {
          id: 'lost-wrong',
          text: { en: 'Hello!', ko: '안녕하세요!' },
          quality: 'wrong',
          next: 'lost',
          feedback: {
            en: '“Hello” is for meeting someone. When you leave, say “See you later!”',
            ko: '“Hello”는 만날 때 하는 인사예요. 헤어질 때는 “See you later!”나 “Bye!”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'get lost', meaning: '길을 잃다', example: 'I always get lost in big cities.' },
        { term: 'Got it.', meaning: '알겠어요.', example: 'Turn left at the corner? Got it.' },
        { term: 'See you later!', meaning: '나중에 봐요!', example: 'Thanks for your help. See you later!' },
      ],
      tip: '“Got it.”은 ‘알겠어요’라는 뜻으로 일상에서 아주 자주 써요.',
    },
    end: {
      id: 'end',
      line: { en: 'Have fun in Maple Town!', ko: '메이플 타운에서 즐거운 시간 보내세요!' },
      options: [],
      vocab: [{ term: 'Have fun!', meaning: '즐거운 시간 보내세요!', example: 'Have fun at the party!' }],
    },
  },
};
