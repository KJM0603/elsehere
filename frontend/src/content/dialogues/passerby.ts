import type { DialogueScript } from '../../game/types';

// 질문 표현과 장소 이름을 조합해 직접 입력 답안을 만듭니다.
const ASK_WORDS = ['where', "where's", 'wheres', 'get to', 'find', 'way to', 'go to', 'looking for', 'which way', 'is there', 'need'];
const CLINIC_WORDS = ['clinic', 'hospital', 'doctor'];
const askForClinic = ASK_WORDS.flatMap((ask) => CLINIC_WORDS.map((place) => [ask, place]));

// 마을 주민 Emma: 정중하게 길을 묻고 길 안내 표현을 익히는 대화입니다.
export const passerbyDialogue: DialogueScript = {
  id: 'passerby',
  npcId: 'passerby',
  situation: '길에서 마을 주민 Emma를 만났어요. 그린 병원(Green Clinic)이 어디 있는지 정중하게 물어보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: {
        en: 'Hi there! You look a little lost. Can I help you?',
        ko: '안녕하세요! 길을 잃으신 것 같네요. 도와드릴까요?',
      },
      options: [
        {
          id: 'start-best',
          text: { en: 'Yes, please. Where is the clinic?', ko: '네, 부탁해요. 병원이 어디에 있나요?' },
          quality: 'best',
          next: 'directions',
          feedback: { en: 'Perfect! Polite and clear.', ko: '완벽해요! 정중하고 분명한 질문이에요.' },
          completesObjective: 'town-directions',
        },
        {
          id: 'start-ok',
          text: { en: 'Where hospital?', ko: '병원 어디?' },
          quality: 'ok',
          next: 'directions',
          feedback: {
            en: 'She understands, but it sounds blunt. Try “Yes, please. Where is the clinic?”',
            ko: '뜻은 통하지만 무뚝뚝하게 들려요. “Yes, please. Where is the clinic?”처럼 완전한 문장으로 물어보세요.',
          },
          completesObjective: 'town-directions',
        },
        {
          id: 'start-wrong',
          text: { en: 'Yes, I can help you.', ko: '네, 제가 도와드릴 수 있어요.' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: 'Emma is offering to help you. Accept and ask: “Yes, please. Where is the clinic?”',
            ko: 'Emma가 도와주겠다고 묻는 거예요. “Yes, please.”로 답하고 “Where is the clinic?”이라고 물어보세요.',
          },
        },
      ],
      freeInput: {
        accept: askForClinic,
        next: 'directions',
        sample: 'Yes, please. Where is the clinic?',
        completesObjective: 'town-directions',
      },
      vocab: [
        { term: 'Yes, please.', meaning: '네, 부탁해요.(제안을 받아들일 때)', example: 'Can I help you? — Yes, please.' },
        { term: 'Excuse me.', meaning: '실례합니다.(말을 걸 때)', example: 'Excuse me, can you help me?' },
        { term: 'Where is ~?', meaning: '~은 어디에 있나요?', example: 'Where is the bus stop?' },
        { term: 'look lost', meaning: '길을 잃은 것 같아 보이다', example: 'You look lost. Can I help?' },
      ],
      tip: '도와주겠다는 말에는 “Yes, please.”로 답하고 질문해요. 내가 먼저 모르는 사람에게 말을 걸 때는 “Excuse me”로 시작하면 정중해요. 병원 이름(clinic 또는 hospital)을 넣어 직접 입력해 봐도 좋아요.',
    },
    directions: {
      id: 'directions',
      line: {
        en: "The clinic? Sure! It's right on this street.",
        ko: '병원이요? 그럼요! 바로 이 길에 있어요.',
      },
      options: [
        {
          id: 'directions-best',
          text: { en: 'Should I turn left or right?', ko: '왼쪽으로 돌아야 하나요, 오른쪽으로 돌아야 하나요?' },
          quality: 'best',
          next: 'look',
        },
        {
          id: 'directions-ok',
          text: { en: 'Left? Right?', ko: '왼쪽? 오른쪽?' },
          quality: 'ok',
          next: 'look',
          feedback: {
            en: 'She gets it! A full question is better: “Should I turn left or right?”',
            ko: '뜻은 통해요! “Should I turn left or right?”처럼 문장으로 물으면 더 자연스러워요.',
          },
        },
        {
          id: 'directions-wrong',
          text: { en: 'How much is it?', ko: '얼마예요?' },
          quality: 'wrong',
          next: 'directions',
          feedback: {
            en: 'That asks about price. To ask about direction, say “Should I turn left or right?”',
            ko: '가격을 묻는 표현이에요. 방향을 물으려면 “Should I turn left or right?”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'go straight', meaning: '똑바로 가다, 직진하다', example: 'Go straight for two blocks.' },
        { term: 'turn left / turn right', meaning: '왼쪽으로 돌다 / 오른쪽으로 돌다', example: 'Turn left at the bank.' },
        { term: 'on this street', meaning: '이 길에', example: 'The bank is on this street.' },
      ],
      tip: '길 안내에서 자주 나오는 표현이에요. go straight(직진), turn left(좌회전), turn right(우회전), on this street(이 길에).',
    },
    look: {
      id: 'look',
      line: {
        en: "Turn left and go straight down this street. It's on your right, next to the flower garden.",
        ko: '왼쪽으로 돌아서 이 길을 따라 쭉 가세요. 오른쪽에 있어요. 꽃밭 바로 옆이에요.',
      },
      options: [
        {
          id: 'look-best',
          text: { en: 'Is it far from here?', ko: '여기서 먼가요?' },
          quality: 'best',
          next: 'far',
        },
        {
          id: 'look-ok',
          text: { en: 'Far?', ko: '멀어요?' },
          quality: 'ok',
          next: 'far',
          feedback: {
            en: 'Understandable! Try the full question: “Is it far from here?”',
            ko: '이해는 돼요! “Is it far from here?”라고 완전한 문장으로 물어보세요.',
          },
        },
        {
          id: 'look-wrong',
          text: { en: "Yes, it's far from here.", ko: '네, 여기서 멀어요.' },
          quality: 'wrong',
          next: 'look',
          feedback: {
            en: "You don't know the way yet, so ask: “Is it far from here?”",
            ko: '길을 모르는 상황이니 대답이 아니라 질문을 해야 해요. “Is it far from here?”라고 물어보세요.',
          },
        },
      ],
      vocab: [
        { term: 'next to', meaning: '~ 옆에', example: 'The bank is next to the post office.' },
        { term: 'across from', meaning: '~ 맞은편에', example: 'The bus stop is across from the park.' },
        { term: 'on your right', meaning: '(가는 방향의) 오른쪽에', example: "Walk a little more. It's on your right." },
      ],
      tip: '건물 위치를 설명할 때는 next to(~ 옆에), across from(~ 맞은편에), on your right/left(오른쪽/왼쪽에)를 많이 써요.',
    },
    far: {
      id: 'far',
      line: {
        en: "No, it's close. It's about a two-minute walk.",
        ko: '아니요, 가까워요. 걸어서 2분 정도 거리예요.',
      },
      options: [
        {
          id: 'far-best',
          text: { en: 'Great. Thank you so much!', ko: '좋네요. 정말 고마워요!' },
          quality: 'best',
          next: 'more',
        },
        {
          id: 'far-ok',
          text: { en: 'Okay.', ko: '네.' },
          quality: 'ok',
          next: 'more',
          feedback: {
            en: 'She helped you, so say “Thank you so much!”',
            ko: '길을 알려 줬으니 “Thank you so much!”라고 감사 인사를 해 보세요.',
          },
        },
        {
          id: 'far-wrong',
          text: { en: "You're welcome.", ko: '천만에요.' },
          quality: 'wrong',
          next: 'far',
          feedback: {
            en: "“You're welcome” answers “Thank you”. You should say “Thank you so much!”",
            ko: "“You're welcome”은 고맙다는 말에 대한 대답이에요. 도움을 받았으니 “Thank you so much!”라고 해요.",
          },
        },
      ],
      vocab: [
        { term: 'far from here', meaning: '여기서 먼', example: 'Is the station far from here?' },
        { term: 'a two-minute walk', meaning: '걸어서 2분 거리', example: "The park is a two-minute walk from my house." },
      ],
      tip: '“a two-minute walk”처럼 숫자와 단위를 하이픈으로 묶을 때는 minute에 s를 붙이지 않아요.',
    },
    more: {
      id: 'more',
      line: { en: 'Happy to help! Do you need anything else?', ko: '도움이 돼서 기뻐요! 더 필요한 거 있으세요?' },
      options: [
        {
          id: 'more-best',
          text: { en: "No, I'm good. Thanks!", ko: '아니요, 괜찮아요. 고마워요!' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'more-ok',
          text: { en: 'No.', ko: '아니요.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: "A bit short. “No, I'm good. Thanks!” sounds friendlier.",
            ko: "조금 짧고 딱딱하게 들려요. “No, I'm good. Thanks!”라고 하면 더 친근해요.",
          },
        },
        {
          id: 'more-wrong',
          text: { en: 'Hi! Can I help you?', ko: '안녕하세요! 도와드릴까요?' },
          quality: 'wrong',
          next: 'more',
          feedback: {
            en: "That is what a helper says. If you need nothing, say “No, I'm good. Thanks!”",
            ko: "도움을 주는 사람이 하는 말이에요. 더 필요한 게 없으면 “No, I'm good. Thanks!”라고 해요.",
          },
        },
      ],
      vocab: [
        { term: "I'm good.", meaning: '괜찮아요.(필요 없어요)', example: "More coffee? No, I'm good." },
        { term: 'anything else', meaning: '그 밖에 다른 것', example: 'Do you need anything else?' },
      ],
      tip: "“I'm good.”은 ‘잘 지내요’ 말고도 ‘(더 필요 없으니) 괜찮아요’라는 뜻으로 자주 써요.",
    },
    end: {
      id: 'end',
      line: { en: 'Okay! Have a nice day!', ko: '네! 좋은 하루 보내세요!' },
      options: [],
      vocab: [{ term: 'Have a nice day!', meaning: '좋은 하루 보내세요!', example: 'Thank you! Have a nice day!' }],
    },
  },
};
