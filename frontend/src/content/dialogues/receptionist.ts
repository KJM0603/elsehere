import type { DialogueScript } from '../../game/types';

// 그린 병원 접수 직원 Grace: 예약 없이 방문해 진료 접수를 하는 대화입니다.
export const receptionistDialogue: DialogueScript = {
  id: 'receptionist',
  npcId: 'receptionist',
  situation: '그린 병원 접수 데스크 앞이에요. 예약 없이 왔다고 말하고 진료 접수를 해 보세요.',
  start: 'start',
  nodes: {
    start: {
      id: 'start',
      line: {
        en: 'Hello, welcome to Green Clinic. Do you have an appointment?',
        ko: '안녕하세요, 그린 병원입니다. 예약하셨어요?',
      },
      options: [
        {
          id: 'start-best',
          text: { en: "No, I don't. I'd like to see a doctor.", ko: '아니요. 진료를 받고 싶어요.' },
          quality: 'best',
          next: 'first',
          feedback: { en: 'Clear and polite!', ko: '분명하고 정중한 대답이에요!' },
        },
        {
          id: 'start-ok',
          text: { en: 'No. I want doctor.', ko: '아니요. 의사 원해요.' },
          quality: 'ok',
          next: 'first',
          feedback: {
            en: "She understands. “I'd like to see a doctor.” is more polite and natural.",
            ko: "뜻은 통하지만 어색해요. “I'd like to see a doctor.”라고 하면 정중하고 자연스러워요.",
          },
        },
        {
          id: 'start-wrong',
          text: { en: "No, I'm not.", ko: '아니요, 저는 아니에요.' },
          quality: 'wrong',
          next: 'start',
          feedback: {
            en: "She asked “Do you have ...?”, so say “No, I don't. I'd like to see a doctor.”",
            ko: "“Do you have ~?” 질문에는 “No, I don't.”로 답해요. “No, I don't. I'd like to see a doctor.”라고 해 보세요.",
          },
        },
      ],
      freeInput: {
        // "No, I'm not."(오답)은 통과하지 않고, "I don't have an appointment" 같은 자연스러운 답은 통과합니다.
        accept: [
          ["don't", 'have'],
          ['dont', 'have'],
          ['do', 'not', 'have'],
          ['no', "don't"],
          ['no', 'dont'],
          ['no', 'i', 'do', 'not'],
          ['no', 'appointment'],
          ['nope'],
          ['see', 'doctor'],
          ['need', 'doctor'],
          ['walk', 'in'],
          ['walkin'],
        ],
        next: 'first',
        sample: "No, I don't. I'd like to see a doctor.",
      },
      vocab: [
        { term: 'appointment', meaning: '(병원 등의) 예약', example: 'I have an appointment at 3.' },
        { term: "I'd like to ~", meaning: '~하고 싶어요(정중한 표현)', example: "I'd like to see a doctor." },
        { term: 'see a doctor', meaning: '진료를 받다', example: 'You should see a doctor.' },
      ],
      tip: '병원 예약은 reservation이 아니라 appointment라고 해요. reservation은 식당이나 호텔 예약에 써요.',
    },
    first: {
      id: 'first',
      line: { en: "That's okay. Is this your first visit?", ko: '괜찮아요. 저희 병원은 처음이세요?' },
      options: [
        {
          id: 'first-best',
          text: { en: "Yes, it's my first visit.", ko: '네, 처음 왔어요.' },
          quality: 'best',
          next: 'name',
        },
        {
          id: 'first-ok',
          text: { en: 'Yes, first.', ko: '네, 처음.' },
          quality: 'ok',
          next: 'name',
          feedback: {
            en: "Good! “Yes, it's my first visit.” is a full answer.",
            ko: "좋아요! “Yes, it's my first visit.”이라고 문장으로 말하면 더 자연스러워요.",
          },
        },
        {
          id: 'first-wrong',
          text: { en: "Yes, I'm first visit.", ko: '네, 저는 첫 방문이에요.' },
          quality: 'wrong',
          next: 'first',
          feedback: {
            en: "You are not a “visit”. Say “Yes, it's my first visit.”",
            ko: "“I'm first visit”은 ‘내가 첫 방문이다’라는 틀린 문장이에요. 주어를 it으로 바꿔 “Yes, it's my first visit.”이라고 해요.",
          },
        },
      ],
      vocab: [{ term: 'first visit', meaning: '첫 방문', example: 'Is this your first visit to Korea?' }],
      tip: "‘처음 왔어요’는 “It's my first visit.” 또는 “It's my first time.”이에요. “I'm first ~”라고 하지 않도록 주의하세요.",
    },
    name: {
      id: 'name',
      line: { en: 'Okay. Can I have your name, please?', ko: '네. 성함을 알려 주시겠어요?' },
      options: [
        {
          id: 'name-best',
          text: { en: 'Sure. My name is Minji Kim.', ko: '네. 제 이름은 김민지예요.' },
          quality: 'best',
          next: 'spell',
        },
        {
          id: 'name-ok',
          text: { en: 'Minji Kim.', ko: '김민지요.' },
          quality: 'ok',
          next: 'spell',
          feedback: {
            en: 'That works! “My name is Minji Kim.” is more polite.',
            ko: '통해요! “My name is Minji Kim.”이라고 하면 더 정중하게 들려요.',
          },
        },
        {
          id: 'name-wrong',
          text: { en: 'Yes, I have a name.', ko: '네, 이름 있어요.' },
          quality: 'wrong',
          next: 'name',
          feedback: {
            en: '“Can I have ...?” is a request. Tell her your name: “My name is Minji Kim.”',
            ko: '“Can I have ~?”는 ‘~를 주시겠어요?’라는 부탁이에요. 이름을 알려 달라는 뜻이니 “My name is Minji Kim.”이라고 답해요.',
          },
        },
      ],
      vocab: [{ term: 'Can I have your name?', meaning: '성함을 알려 주시겠어요?', example: 'Can I have your name, please?' }],
    },
    spell: {
      id: 'spell',
      line: { en: 'Thank you. How do you spell your last name?', ko: '감사합니다. 성은 철자가 어떻게 되나요?' },
      options: [
        {
          id: 'spell-best',
          text: { en: 'K-I-M. Kim.', ko: 'K-I-M. 김이요.' },
          quality: 'best',
          next: 'form',
        },
        {
          id: 'spell-ok',
          text: { en: 'Kim.', ko: '김이요.' },
          quality: 'ok',
          next: 'form',
          feedback: {
            en: 'She asked for the spelling. Say each letter: “K-I-M.”',
            ko: '철자를 물었으니 한 글자씩 “K-I-M”이라고 말해 주면 더 좋아요.',
          },
        },
        {
          id: 'spell-wrong',
          text: { en: 'My last name is Minji.', ko: '제 성은 민지예요.' },
          quality: 'wrong',
          next: 'spell',
          feedback: {
            en: 'Your last name is your family name, Kim. Spell it: “K-I-M.”',
            ko: 'last name은 ‘성’이에요. 민지는 이름(first name)이니, 성의 철자를 “K-I-M.”처럼 말해요.',
          },
        },
      ],
      vocab: [
        { term: 'last name', meaning: '성', example: 'My last name is Park.' },
        { term: 'first name', meaning: '이름', example: 'My first name is Minji.' },
        { term: 'How do you spell ~?', meaning: '~ 철자가 어떻게 되나요?', example: 'How do you spell your name?' },
      ],
      tip: '영어권에서는 이름(first name)을 먼저, 성(last name)을 나중에 말해요. 예: Minji Kim',
    },
    form: {
      id: 'form',
      line: {
        en: 'Got it. Please fill out this form. Do you have insurance?',
        ko: '알겠습니다. 이 서류를 작성해 주세요. 보험 있으세요?',
      },
      options: [
        {
          id: 'form-best',
          text: { en: "I'm a tourist. I have travel insurance.", ko: '저는 여행객이에요. 여행자 보험이 있어요.' },
          quality: 'best',
          next: 'seat',
          completesObjective: 'hospital-checkin',
        },
        {
          id: 'form-ok',
          text: { en: 'I have insurance travel.', ko: '보험 여행 있어요.' },
          quality: 'ok',
          next: 'seat',
          feedback: {
            en: 'Close! The word order is “travel insurance”.',
            ko: '거의 맞았어요! 어순을 바꿔서 “I have travel insurance.”라고 해요.',
          },
          completesObjective: 'hospital-checkin',
        },
        {
          id: 'form-wrong',
          text: { en: "Yes, I'm sick.", ko: '네, 저 아파요.' },
          quality: 'wrong',
          next: 'form',
          feedback: {
            en: "She asked about insurance. Say “I'm a tourist. I have travel insurance.”",
            ko: "보험이 있는지 묻는 질문이에요. “I'm a tourist. I have travel insurance.”라고 답해요.",
          },
        },
      ],
      freeInput: {
        // 그냥 "yes"는 넣지 않습니다. ("Yes, I'm sick."이 오답이므로)
        accept: [
          ['insurance'],
          ['tourist'],
          ['travel'],
          ['traveling'],
          ['travelling'],
          ['traveler'],
          ['yes', 'do'],
          ['yes', 'have'],
          ['no', "don't"],
          ['no', 'dont'],
          ['no', 'not'],
        ],
        next: 'seat',
        sample: "I'm a tourist. I have travel insurance.",
        completesObjective: 'hospital-checkin',
      },
      vocab: [
        { term: 'fill out', meaning: '(서류를) 작성하다', example: 'Please fill out this form.' },
        { term: 'insurance', meaning: '보험', example: 'Do you have health insurance?' },
        { term: 'travel insurance', meaning: '여행자 보험', example: 'I bought travel insurance before my trip.' },
      ],
      tip: '해외여행 중 병원에 갈 때는 여행자 보험(travel insurance) 서류를 챙기면 좋아요. 보험이 있는지 직접 입력해서 답해 봐도 좋아요.',
    },
    seat: {
      id: 'seat',
      line: {
        en: 'Great. Please have a seat. The doctor will see you soon.',
        ko: '좋아요. 앉아서 기다려 주세요. 곧 진료해 드릴 거예요.',
      },
      options: [
        {
          id: 'seat-best',
          text: { en: 'Okay. Thank you so much.', ko: '네. 정말 감사해요.' },
          quality: 'best',
          next: 'end',
        },
        {
          id: 'seat-ok',
          text: { en: 'Okay.', ko: '네.' },
          quality: 'ok',
          next: 'end',
          feedback: {
            en: 'Fine! Adding “Thank you.” is more polite.',
            ko: '괜찮아요! “Thank you.”를 덧붙이면 더 공손해요.',
          },
        },
        {
          id: 'seat-wrong',
          text: { en: "Sorry, I don't have a seat.", ko: '죄송해요, 저는 자리가 없어요.' },
          quality: 'wrong',
          next: 'seat',
          feedback: {
            en: '“Have a seat” means “Sit down, please.” Just say “Okay. Thank you so much.”',
            ko: '“Have a seat.”은 ‘앉으세요’라는 뜻이에요. “Okay. Thank you so much.”라고 답하면 돼요.',
          },
        },
      ],
      vocab: [
        { term: 'Have a seat.', meaning: '앉으세요.', example: 'Please have a seat over there.' },
        { term: 'The doctor will see you.', meaning: '의사 선생님이 진료해 주실 거예요.', example: 'The doctor will see you now.' },
      ],
      tip: '“The doctor will see you.”의 see는 ‘보다’가 아니라 ‘진료하다’라는 뜻이에요.',
    },
    end: {
      id: 'end',
      line: {
        en: 'Oh, Dr. Lee is ready for you now. Go ahead!',
        ko: '아, Dr. Lee 선생님이 지금 진료 준비가 되셨어요. 들어가 보세요!',
      },
      options: [],
      vocab: [{ term: 'ready for you', meaning: '(당신을 맞을) 준비가 된', example: 'Your table is ready for you.' }],
    },
  },
};
