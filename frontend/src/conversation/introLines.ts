import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import type { NpcLine, Recommendation } from './types';

/*
 * NPC가 대화를 여는 첫 대사와 그에 맞춘 추천 표현. 첫 대사는 AI를 부르지 않는 고정 문장이라
 * 대화 화면이 바로 열리고, 행인이 먼저 말을 걸 때 띄우는 말풍선에도 같은 문장을 쓴다.
 * AI 서버는 이 문장을 대화 기록의 첫 줄로 받아 이어서 대답한다. 문장은 예시 콘텐츠다.
 */

function expression(english: string, korean: string) {
  return { english, korean };
}

interface Opening {
  line: NpcLine;
  recommendation: Recommendation;
}

const EMMA_GREETING: Opening = {
  line: {
    text: 'Hi there! Welcome in. What can I get for you today?',
    korean: '안녕하세요! 어서 오세요. 오늘 뭐 드릴까요?',
    expects: 'ORDER',
  },
  recommendation: {
    words: [
      expression('latte', '라테'),
      expression('americano', '아메리카노'),
      expression('croissant', '크루아상'),
      expression('please', '부탁해요'),
    ],
    sentences: [
      expression('Can I get an iced latte, please?', '아이스 라테 한 잔 주시겠어요?'),
      expression('What do you recommend?', '뭘 추천하세요?'),
    ],
  },
};

const ALEX_ASKS_WAY: Opening = {
  line: {
    text: "Hi! Sorry to bother you. I'm looking for the fountain. Do you know where it is?",
    korean: '안녕하세요! 방해해서 미안해요. 분수를 찾고 있는데, 어디 있는지 아세요?',
    expects: 'DIRECTIONS',
  },
  recommendation: {
    words: [
      expression('fountain', '분수'),
      expression('park', '공원'),
      expression('over there', '저쪽에'),
      expression('straight', '똑바로'),
    ],
    sentences: [
      expression("It's in the park, just over there.", '저기 공원 안에 있어요.'),
      expression("Sorry, I'm not sure.", '미안해요, 잘 모르겠어요.'),
    ],
  },
};

const ALEX_SMALL_TALK: Opening = {
  line: {
    text: "Hey! It's a nice day for a walk, isn't it?",
    korean: '안녕! 산책하기 좋은 날이지?',
    expects: 'SMALL_TALK',
  },
  recommendation: {
    words: [
      expression('great', '아주 좋은'),
      expression('today', '오늘'),
      expression('weather', '날씨'),
    ],
    sentences: [
      expression("It's a really nice day today!", '오늘 날씨 정말 좋네요!'),
      expression("I'm doing great, thanks.", '저는 잘 지내요, 고마워요.'),
    ],
  },
};

export function openingOf(npcId: NpcId, trigger: DialogueTrigger): Opening {
  if (npcId === 'emma') {
    return EMMA_GREETING;
  }
  return trigger === 'AMBIENT_TRIGGER' ? ALEX_ASKS_WAY : ALEX_SMALL_TALK;
}

export const ALL_OPENINGS: readonly Opening[] = [EMMA_GREETING, ALEX_ASKS_WAY, ALEX_SMALL_TALK];
