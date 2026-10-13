/** 사용자 발화에서 추론한 의도 후보. 명세서 §4 analysis_candidate.intent에 해당한다. */
export type Intent =
  | 'GREETING'
  | 'ORDER_DRINK'
  | 'ORDER_FOOD'
  | 'ASK_PRICE'
  | 'ASK_RECOMMENDATION'
  | 'PAY'
  | 'SMALL_TALK'
  | 'ASK_NAME'
  | 'GIVE_DIRECTIONS'
  | 'DONT_KNOW'
  | 'THANKS'
  | 'GOODBYE'
  | 'UNKNOWN';

/** NPC가 직전 대사에서 기대하는 대답 종류. 힌트를 고를 때 쓴다. */
export type ExpectedReply =
  'OPEN' | 'ORDER' | 'TEMPERATURE' | 'HERE_OR_TO_GO' | 'PAYMENT' | 'SMALL_TALK' | 'DIRECTIONS';

export interface OrderSlots {
  drink?: string;
  food?: string;
  temperature?: 'hot' | 'iced';
  place?: 'for here' | 'to go';
  payment?: 'card' | 'cash';
}

export interface NpcLine {
  text: string;
  /** NPC 대사의 한국어 뜻(REQ-10). 사용자가 요청할 때만 보여준다. */
  korean: string;
  expects: ExpectedReply;
}

export interface AnalysisCandidate {
  intent: Intent;
  slots: OrderSlots;
  usedKorean: boolean;
}

export interface TurnResult {
  npcLine: NpcLine;
  analysis: AnalysisCandidate;
  /** 한국어가 섞였거나 불완전한 발화를 영어로 바꿔 말하는 예시. 없으면 null */
  suggestion: string | null;
}

export interface Hint {
  keywords: string[];
  starter: string;
  example: string;
}
