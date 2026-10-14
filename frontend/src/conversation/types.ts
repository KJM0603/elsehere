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

/** NPC가 직전 대사에서 기대하는 대답 종류. 추천 단어·문장을 고를 때 쓴다. */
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
  /** NPC의 새 대사에 대답할 때 쓸 추천 단어·문장. 명세서 API-05 응답의 hint에 해당한다. */
  recommendation: Recommendation;
  /** AI가 NPC 대사와 함께 보낸 단어 뜻(소문자 단어 → 한국어 뜻). 고정 첫 대사는 사전을 쓴다. */
  glossary?: Readonly<Record<string, string>>;
  /** NPC의 이 대사로 대화가 자연스럽게 끝났는지(작별 인사 등). 화면이 잠시 뒤 대화를 닫는다. */
  closing?: boolean;
}

/** 대화 직후 보여 주는 짧은 피드백(REQ-13). 명세서 API-07의 summary feedback에 해당한다. */
export interface FeedbackSummary {
  /** 의도가 전달됐는지에 대한 의사소통 결과 */
  outcome: string;
  /** 잘한 점 1개 */
  strength: string;
  /** 개선 표현 1개. 원래 말과 더 자연스러운 영어 문장 */
  improvement: { original: string; better: string; reason: string } | null;
}

/** 실제 AI 응답의 측정값. 응답 지연과 토큰 수로 비용을 가늠한다. */
export interface AiResponseMeta {
  provider: 'llm';
  model: string;
  latencyMs: number;
  tokens: { prompt: number; completion: number } | null;
}

export interface RecommendedExpression {
  english: string;
  korean: string;
}

export interface Recommendation {
  words: RecommendedExpression[];
  sentences: RecommendedExpression[];
}
