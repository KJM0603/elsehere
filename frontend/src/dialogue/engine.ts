import type {
  AnswerQuality,
  DialogueNode,
  DialogueScript,
  LocalizedText,
  VocabEntry,
} from '../game/types';
import { seededShuffle } from './shuffle';
import { matchesFreeInput } from './textMatcher';

// ---------- 엔진 공통 규격 ----------
// 대화창(DOM)은 이 규격만 알고 있으므로, 나중에 AI/서버 엔진으로 바꿔 끼울 수 있습니다.

/** 화면에 보여줄 선택지 하나입니다. */
export interface EngineChoice {
  id: string;
  text: LocalizedText;
  /** 이미 어색하다고 판정되어 다시 고를 수 없습니다. */
  disabled: boolean;
}

/** NPC가 말하고 학습자의 답을 기다리는 한 차례입니다. */
export interface EngineTurn {
  /** 차례 식별자입니다. 대본 엔진에서는 노드 id입니다. */
  id: string;
  line: LocalizedText;
  /** 표시 순서대로 정렬된 선택지입니다. */
  choices: EngineChoice[];
  /** 직접 입력(타이핑, 음성)으로 답할 수 있습니다. */
  acceptsText: boolean;
  vocab: VocabEntry[];
  tip: string | null;
  /** 선택지도 직접 입력도 없습니다. 이 대사를 보여준 뒤 대화가 끝납니다. */
  isEnd: boolean;
}

/** 학습자가 한 말입니다. 대화 기록에 표시합니다. */
export interface LearnerUtterance {
  text: string;
  /** 선택지로 답했을 때의 한국어 번역입니다. */
  translation: string | null;
  source: 'choice' | 'text';
}

/** 답을 판정한 결과입니다. */
export interface EngineResult {
  quality: AnswerQuality;
  feedback: LocalizedText | null;
  utterance: LearnerUtterance;
  /** true면 다음 차례로 넘어갑니다. false면 같은 차례에서 다시 답합니다. */
  advanced: boolean;
  /**
   * advanced가 true면 다음 차례이며, null이면 대화가 끝났습니다.
   * advanced가 false면 다시 답할 현재 차례입니다. (어색한 선택지는 disabled로 바뀌어 있습니다)
   */
  turn: EngineTurn | null;
  /** 대화가 끝났습니다. (advanced && turn === null) */
  ended: boolean;
  /** 이번 답으로 완료된 목표 id입니다. */
  completedObjectives: string[];
}

export interface ConversationEngine {
  /** 첫 차례를 돌려줍니다. 다시 부르면 처음부터 시작합니다. */
  start(): Promise<EngineTurn>;
  choose(optionId: string): Promise<EngineResult>;
  submitText(text: string): Promise<EngineResult>;
  /** 진행 중인 요청을 정리합니다. 대화창이 닫힐 때 부릅니다. */
  dispose(): void;
}

// ---------- 대본(DialogueScript) 엔진 ----------

export interface ScriptedEngineOptions {
  /** 같은 대화를 몇 번째 시작하는지입니다. 선택지 순서를 섞는 시드에 사용합니다. */
  attempt?: number;
}

/** 직접 입력이 틀렸을 때 모범 답안을 알려 주는 피드백입니다. */
function sampleFeedback(sample: string): LocalizedText {
  return {
    en: `Try saying: "${sample}"`,
    ko: `필요한 표현이 빠졌어요. 이렇게 말해 보세요: "${sample}"`,
  };
}

/** 미리 작성한 대본을 따라 대화를 진행합니다. DOM에 의존하지 않는 순수 로직입니다. */
export class ScriptedConversationEngine implements ConversationEngine {
  private readonly script: DialogueScript;
  private readonly attempt: number;
  private currentNodeId: string | null = null;
  /** 현재 노드에서 표시할 선택지 순서(id)입니다. */
  private optionOrder: string[] = [];
  private disabledOptionIds = new Set<string>();
  private visitCounts = new Map<string, number>();

  constructor(script: DialogueScript, options: ScriptedEngineOptions = {}) {
    this.script = script;
    this.attempt = options.attempt ?? 0;
  }

  async start(): Promise<EngineTurn> {
    this.visitCounts = new Map();
    return this.enter(this.script.start);
  }

  async choose(optionId: string): Promise<EngineResult> {
    const node = this.currentNode();
    const option = node.options.find((item) => item.id === optionId);
    if (!option) throw new Error(`Unknown option "${optionId}" in node "${node.id}"`);
    if (this.disabledOptionIds.has(option.id)) throw new Error(`Option "${optionId}" is disabled`);

    const utterance: LearnerUtterance = {
      text: option.text.en,
      translation: option.text.ko,
      source: 'choice',
    };
    const feedback = option.feedback ?? null;

    if (option.quality === 'wrong') {
      this.disabledOptionIds.add(option.id);
      return this.stay(node, feedback, utterance);
    }
    const completed = option.completesObjective ? [option.completesObjective] : [];
    return this.advance(option.quality, feedback, utterance, option.next, completed);
  }

  async submitText(text: string): Promise<EngineResult> {
    const node = this.currentNode();
    const rule = node.freeInput;
    if (!rule) throw new Error(`Node "${node.id}" does not accept free input`);

    const utterance: LearnerUtterance = { text: text.trim(), translation: null, source: 'text' };
    if (!matchesFreeInput(rule, text)) {
      return this.stay(node, sampleFeedback(rule.sample), utterance);
    }
    const completed = rule.completesObjective ? [rule.completesObjective] : [];
    return this.advance('best', null, utterance, rule.next, completed);
  }

  dispose(): void {
    this.currentNodeId = null;
  }

  private currentNode(): DialogueNode {
    const node = this.currentNodeId === null ? undefined : this.script.nodes[this.currentNodeId];
    if (!node) throw new Error(`Dialogue "${this.script.id}" is not waiting for an answer`);
    return node;
  }

  /** 같은 노드에 머무르며 다시 답하게 합니다. */
  private stay(node: DialogueNode, feedback: LocalizedText | null, utterance: LearnerUtterance): EngineResult {
    return {
      quality: 'wrong',
      feedback,
      utterance,
      advanced: false,
      turn: this.buildTurn(node),
      ended: false,
      completedObjectives: [],
    };
  }

  private advance(
    quality: AnswerQuality,
    feedback: LocalizedText | null,
    utterance: LearnerUtterance,
    nextNodeId: string | null,
    completedObjectives: string[],
  ): EngineResult {
    const turn = nextNodeId === null ? null : this.enter(nextNodeId);
    if (turn === null) this.currentNodeId = null;
    return { quality, feedback, utterance, advanced: true, turn, ended: turn === null, completedObjectives };
  }

  private enter(nodeId: string): EngineTurn {
    const node = this.script.nodes[nodeId];
    if (!node) throw new Error(`Unknown node "${nodeId}" in dialogue "${this.script.id}"`);

    const visits = (this.visitCounts.get(nodeId) ?? 0) + 1;
    this.visitCounts.set(nodeId, visits);
    this.currentNodeId = nodeId;
    this.disabledOptionIds = new Set();
    // 정답이 항상 첫 번째에 오지 않도록 노드와 시도 횟수로 정해지는 순서로 섞습니다.
    this.optionOrder = seededShuffle(
      node.options.map((option) => option.id),
      `${this.script.id}/${nodeId}/${this.attempt}/${visits}`,
    );
    return this.buildTurn(node);
  }

  private buildTurn(node: DialogueNode): EngineTurn {
    const choices: EngineChoice[] = [];
    for (const optionId of this.optionOrder) {
      const option = node.options.find((item) => item.id === optionId);
      if (option) {
        choices.push({ id: option.id, text: option.text, disabled: this.disabledOptionIds.has(option.id) });
      }
    }
    const acceptsText = node.freeInput !== undefined;
    return {
      id: node.id,
      line: node.line,
      choices,
      acceptsText,
      vocab: node.vocab ? [...node.vocab] : [],
      tip: node.tip ?? null,
      isEnd: choices.length === 0 && !acceptsText,
    };
  }
}
