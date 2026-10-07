import type { DialogueScript } from '../../game/types';

// 증상 명사는 have/got/caught와 함께 써야 인정합니다. ("I am headache." 같은 오답은 통과하지 않아요.)
const SYMPTOM_NOUNS = [
  'headache',
  'fever',
  'cough',
  'stomachache',
  'stomach ache',
  'sore throat',
  'cold',
  'flu',
  'runny nose',
  'toothache',
  'backache',
  'temperature',
];
// 상태 형용사는 feel / I'm / I am과 함께 써야 인정합니다.
const FEELINGS = ['sick', 'dizzy', 'tired', 'terrible', 'nauseous'];

// 그린 병원 의사 Dr. Lee: 증상을 설명하고 복약 안내를 이해하는 대화입니다.
export const doctorDialogue: DialogueScript = {
  id: 'doctor',
  npcId: 'doctor',
  situation: '진료실에서 Dr. Lee를 만났어요. 어디가 아픈지 설명하고 약 먹는 방법을 잘 들어 보세요.',
  start: 'start',
  requires: {
    objectiveId: 'hospital-checkin',
    lockedLine: { en: 'Hello! Please check in at the front desk first.', ko: '안녕하세요! 먼저 접수 데스크에서 접수해 주세요.' },
  },
  nodes: {
    start: {
      id: 'start',
      line: { en: "Hello, I'm Dr. Lee. What seems to be the problem?", ko: '안녕하세요, 저는 Dr. Lee예요. 어디가 불편하세요?' },
      options: [
        {
          id: 'start-best-head',
          text: { en: 'I have a headache and a fever.', ko: '머리가 아프고 열이 나요.' },
          quality: 'best',
          next: 'since',
          completesObjective: 'hospital-symptoms',
        },
        {
          id: 'start-best-stomach',
          text: { en: 'I have a stomachache.', ko: '배가 아파요.' },
          quality: 'best',
          next: 'since',
          completesObjective: 'hospital-symptoms',
        },
        {
          id: 'start-wrong',
          text: { en: 'I am headache.', ko: '저는 두통이에요.' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: '“I am headache” means you ARE a headache! Say “I have a headache.”',
            ko: '“I am headache”는 ‘내가 두통이다’라는 뜻이에요. 증상은 have를 써서 “I have a headache.”라고 해요.',
          },
        },
      ],
      freeInput: {
        accept: [
          ...SYMPTOM_NOUNS.flatMap((symptom) => [
            ['have', symptom],
            ['got', symptom],
            ['caught', symptom],
          ]),
          ...FEELINGS.flatMap((feeling) => [
            ['feel', feeling],
            ["i'm", feeling],
            ['im', feeling],
            ['i', 'am', feeling],
          ]),
          ['hurts'],
          ['hurt'],
          ['pain'],
          ['coughing'],
          ['sneezing'],
          ['nose', 'running'],
          ['threw', 'up'],
          ["don't", 'feel', 'well'],
          ['dont', 'feel', 'well'],
          ['not', 'feeling', 'well'],
        ],
        next: 'since',
        sample: 'I have a headache and a fever.',
        completesObjective: 'hospital-symptoms',
      },
      vocab: [
        { term: 'headache', meaning: '두통', example: 'I have a bad headache.' },
        { term: 'fever', meaning: '열', example: 'She has a high fever.' },
        { term: 'stomachache', meaning: '복통', example: 'I ate too much and got a stomachache.' },
      ],
      tip: "증상은 “I have a ~”로 말해요. 예: I have a cough.(기침) / I have a sore throat.(목 아픔) / I have a runny nose.(콧물) “What seems to be the problem?”은 ‘어디가 불편하세요?’라는 뜻이에요.",
    },
    since: {
      id: 'since',
      line: { en: 'I see. How long have you had it?', ko: '그렇군요. 언제부터 그랬어요?' },
      options: [
        {
          id: 'since-best',
          text: { en: 'Since yesterday.', ko: '어제부터요.' },
          quality: 'best',
          next: 'allergy',
        },
        {
          id: 'since-ok',
          text: { en: 'From yesterday.', ko: '어제부터요.' },
          quality: 'ok',
          next: 'allergy',
          feedback: {
            en: 'Understandable! For something that is still going on, “Since yesterday.” is better.',
            ko: '뜻은 통해요! 지금까지 계속되는 일에는 from보다 since를 써서 “Since yesterday.”라고 해요.',
          },
        },
        {
          id: 'since-wrong',
          text: { en: 'Tomorrow.', ko: '내일이요.' },
          quality: 'wrong',
          next: 'since',
          feedback: {
            en: 'The doctor asked when it started, so use the past: “Since yesterday.”',
            ko: '언제부터 아팠는지 묻는 질문이라 과거 시점을 말해야 해요. “Since yesterday.”라고 해요.',
          },
        },
      ],
      vocab: [
        { term: 'How long have you had it?', meaning: '언제부터 그랬어요?(얼마나 됐어요?)', example: 'You have a cough? How long have you had it?' },
        { term: 'since yesterday', meaning: '어제부터', example: "I've had a fever since yesterday." },
        { term: 'for two days', meaning: '이틀 동안', example: "I've had a cold for two days." },
      ],
      tip: 'since는 시작 시점(since Monday), for는 기간(for two days)과 함께 써요.',
    },
    allergy: {
      id: 'allergy',
      line: { en: 'Okay. Are you allergic to any medicine?', ko: '알겠어요. 혹시 약물 알레르기가 있나요?' },
      options: [
        {
          id: 'allergy-best-no',
          text: { en: "No, I'm not.", ko: '아니요, 없어요.' },
          quality: 'best',
          next: 'advice',
        },
        {
          id: 'allergy-best-yes',
          text: { en: "Yes, I'm allergic to penicillin.", ko: '네, 페니실린 알레르기가 있어요.' },
          quality: 'best',
          next: 'advice',
          feedback: { en: 'Good to tell the doctor!', ko: '의사에게 꼭 알려야 할 정보를 잘 말했어요!' },
        },
        {
          id: 'allergy-ok',
          text: { en: "No, I don't.", ko: '아니요, 안 해요.' },
          quality: 'ok',
          next: 'advice',
          feedback: {
            en: "The doctor asked “Are you ...?”, so answer “No, I'm not.”",
            ko: "“Are you ~?”로 물었으니 do가 아니라 be동사로 “No, I'm not.”이라고 답해요.",
          },
        },
      ],
      vocab: [
        { term: 'allergic to ~', meaning: '~에 알레르기가 있는', example: "I'm allergic to peanuts." },
        { term: 'medicine', meaning: '약', example: 'Did you take your medicine?' },
      ],
      tip: "allergic은 [얼러직]처럼 발음해요. ‘~에 알레르기가 있어요’는 “I'm allergic to ~.”라고 해요.",
    },
    advice: {
      id: 'advice',
      line: {
        en: "Let me see... It's nothing serious. I'll give you some medicine.",
        ko: '어디 볼까요... 심각한 건 아니에요. 약을 처방해 드릴게요.',
      },
      options: [
        {
          id: 'advice-best',
          text: { en: 'Thank you. How often should I take it?', ko: '감사합니다. 얼마나 자주 먹어야 하나요?' },
          quality: 'best',
          next: 'dose',
        },
        {
          id: 'advice-ok',
          text: { en: 'Medicine, when?', ko: '약, 언제?' },
          quality: 'ok',
          next: 'dose',
          feedback: {
            en: 'The doctor understands. Ask “How often should I take it?”',
            ko: '뜻은 통해요. 복용 횟수를 물을 때는 “How often should I take it?”이라고 해요.',
          },
        },
        {
          id: 'advice-wrong',
          text: { en: "Sorry, I'm not serious.", ko: '죄송해요, 저 진지하지 않아요.' },
          quality: 'wrong',
          next: 'advice',
          feedback: {
            en: '“Nothing serious” means it is not a big problem. Ask “How often should I take it?”',
            ko: "“It's nothing serious.”는 ‘심각한 병이 아니에요’라는 뜻이에요. 약에 대해 “How often should I take it?”이라고 물어보세요.",
          },
        },
      ],
      vocab: [
        { term: 'nothing serious', meaning: '심각한 것은 아닌', example: "Don't worry. It's nothing serious." },
        { term: 'How often ~?', meaning: '얼마나 자주 ~?', example: 'How often do you exercise?' },
        { term: 'take medicine', meaning: '약을 먹다', example: 'Take this medicine with water.' },
      ],
      tip: '영어로 ‘약을 먹다’는 eat이 아니라 take를 써요. 예: take medicine',
    },
    dose: {
      id: 'dose',
      line: { en: 'Take it three times a day after meals.', ko: '하루 세 번, 식후에 드세요.' },
      options: [
        {
          id: 'dose-best',
          text: { en: 'Three times a day after meals. Got it.', ko: '하루 세 번, 식후에요. 알겠습니다.' },
          quality: 'best',
          next: 'rest',
          feedback: { en: 'Great! Repeating it is a smart way to check.', ko: '좋아요! 들은 내용을 다시 말해 확인하는 건 좋은 습관이에요.' },
          completesObjective: 'hospital-advice',
        },
        {
          id: 'dose-ok',
          text: { en: 'Okay, three time.', ko: '네, 세 번.' },
          quality: 'ok',
          next: 'rest',
          feedback: {
            en: 'Almost! “Time” needs an s: “three times a day”.',
            ko: '거의 맞았어요! 횟수를 말할 때는 times에 s를 붙여 “three times a day”라고 해요.',
          },
          completesObjective: 'hospital-advice',
        },
        {
          id: 'dose-wrong',
          text: { en: 'Three times a day before meals?', ko: '하루 세 번, 식전에요?' },
          quality: 'wrong',
          next: 'dose',
          feedback: {
            en: 'Listen again. The doctor said “after meals”, not “before meals”.',
            ko: '다시 들어 보세요. 식전(before meals)이 아니라 식후(after meals)에 먹으라고 했어요.',
          },
        },
      ],
      freeInput: {
        // 식전/식후를 구분하는 듣기 확인이므로 after가 꼭 들어가야 합니다.
        accept: [
          ['after', 'meals'],
          ['after', 'meal'],
          ['after', 'eating'],
          ['after', 'food'],
          ['after', 'i', 'eat'],
        ],
        next: 'rest',
        sample: 'Three times a day after meals. Got it.',
        completesObjective: 'hospital-advice',
      },
      vocab: [
        { term: 'three times a day', meaning: '하루 세 번', example: 'Brush your teeth three times a day.' },
        { term: 'after meals', meaning: '식후에', example: 'Take two pills after meals.' },
      ],
      tip: '복용 횟수: once a day(하루 한 번), twice a day(하루 두 번), three times a day(하루 세 번). before meals는 식전, after meals는 식후예요.',
    },
    rest: {
      id: 'rest',
      line: {
        en: "That's right. Also, drink lots of water and get some rest.",
        ko: '맞아요. 그리고 물을 많이 마시고 푹 쉬세요.',
      },
      options: [
        {
          id: 'rest-best',
          text: { en: 'Thank you, doctor. I will.', ko: '감사합니다, 선생님. 그럴게요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'rest-ok',
          text: { en: 'Okay. Bye.', ko: '네. 안녕히 계세요.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: 'A little short. “Thank you, doctor. I will.” is warmer.',
            ko: '조금 짧아요. “Thank you, doctor. I will.”이라고 감사 인사를 하면 더 좋아요.',
          },
        },
        {
          id: 'rest-wrong',
          text: { en: "Sorry, I don't drink.", ko: '죄송해요, 저는 술을 안 마셔요.' },
          quality: 'wrong',
          next: 'rest',
          feedback: {
            en: 'The doctor means water, not alcohol. Say “Thank you, doctor. I will.”',
            ko: "“I don't drink.”는 보통 ‘술을 안 마셔요’라는 뜻이에요. 의사 선생님은 물을 마시라고 했으니 “Thank you, doctor. I will.”이라고 답해요.",
          },
        },
      ],
      vocab: [
        { term: 'get some rest', meaning: '푹 쉬다', example: "You look tired. Get some rest." },
        { term: 'lots of', meaning: '많은', example: 'Eat lots of fruit and vegetables.' },
      ],
    },
    end: {
      id: 'end',
      line: { en: 'Feel better soon!', ko: '얼른 나으세요!' },
      options: [],
      vocab: [{ term: 'Feel better soon!', meaning: '얼른 나으세요!', example: 'Sorry you are sick. Feel better soon!' }],
    },
  },
};
