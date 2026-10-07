import { getDialogue, getNpc } from '../content';
import { gameEvents } from '../core/events';
import { speech } from '../core/speech';
import { uiLock } from '../core/uiLock';
import { UI_LOCK_REASONS } from '../game/constants';
import type { DialogueScript, LocalizedText, NpcDefinition, NpcId, VocabEntry } from '../game/types';
import { progress } from '../state/progress';
import { settings } from '../state/settings';
import { DialoguePanel } from './DialoguePanel';
import { isInteractive, isTextField } from './dom';
import { ScriptedConversationEngine } from './engine';
import type { ConversationEngine, EngineResult, EngineTurn } from './engine';
import { computeStars, createTally, totalAnswers } from './scoring';
import type { AnswerTally } from './scoring';

/** 대본으로 엔진을 만듭니다. AI 엔진으로 바꿀 때 이 함수만 교체하면 됩니다. */
export type EngineFactory = (script: DialogueScript, attempt: number) => ConversationEngine;

const defaultEngineFactory: EngineFactory = (script, attempt) => new ScriptedConversationEngine(script, { attempt });

/** 대화창을 연 직후에는 말을 건 키(Space)가 대화를 넘기지 않도록 잠시 키를 무시합니다. */
const OPEN_KEY_GUARD_MS = 250;
/** 결과 카드가 뜬 직후 연타로 바로 닫히지 않도록 잠시 기다립니다. */
const SUMMARY_KEY_GUARD_MS = 500;
/** 완벽한 답 뒤 자동으로 넘어가기까지의 시간입니다. 설명이 있으면 읽을 시간을 더 줍니다. */
const BEST_AUTO_CONTINUE_MS = 800;
const BEST_WITH_FEEDBACK_MS = 2000;

/** 다른 화면(단어장, 도움말 등)이 대화창 위에 열려 있으면 단축키를 쓰지 않습니다. */
const OTHER_OVERLAY_LOCKS = Object.values(UI_LOCK_REASONS).filter((reason) => reason !== UI_LOCK_REASONS.dialogue);

/**
 * 대화창이 처리한 키는 기본 동작(스크롤, 버튼 누름)을 막고,
 * window에서 키를 듣는 Phaser에도 전달하지 않습니다. (닫는 키가 곧바로 다시 말을 걸지 않도록)
 */
function consume(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

type Phase =
  | 'closed'
  | 'locked' // 먼저 해야 할 목표가 남아 안내 대사만 보여줌
  | 'answering' // 선택지나 직접 입력을 기다림
  | 'busy' // 엔진 응답을 기다림
  | 'feedback' // 판정 결과를 보여주고 '계속'을 기다림
  | 'ending' // 마지막 대사를 보여주고 '계속'을 기다림
  | 'summary'; // 결과 카드

/** 대화 진행을 맡습니다. 엔진(규칙)과 패널(화면) 사이를 잇고 진행 상황을 기록합니다. */
export class DialogueController {
  private readonly panel: DialoguePanel;
  private readonly createEngine: EngineFactory;
  private phase: Phase = 'closed';
  private phaseStartedAt = 0;
  private openedAt = 0;
  /** 늦게 도착한 엔진 응답이 이미 닫히거나 다시 시작한 대화에 섞이지 않도록 구분합니다. */
  private session = 0;

  private npc: NpcDefinition | null = null;
  private script: DialogueScript | null = null;
  private engine: ConversationEngine | null = null;
  private turn: EngineTurn | null = null;
  /** 현재 NPC 대사를 대화 기록에 옮겼는지입니다. */
  private lineArchived = false;
  /** 피드백 뒤에 보여줄 다음 차례입니다. null이면 대화가 끝납니다. */
  private pendingTurn: EngineTurn | null = null;
  private tally: AnswerTally = createTally();
  private learned = new Map<string, VocabEntry>();
  private autoContinueTimer: number | null = null;
  private previousFocus: HTMLElement | null = null;
  /** 대본별로 시작한 횟수입니다. 다시 연습할 때 선택지 순서가 바뀝니다. */
  private readonly attempts = new Map<string, number>();

  constructor(root: HTMLElement, createEngine: EngineFactory = defaultEngineFactory) {
    this.createEngine = createEngine;
    this.panel = new DialoguePanel({
      onChoose: (optionId) => void this.choose(optionId),
      onSubmitText: (text) => void this.submitText(text),
      onContinue: () => this.continue(),
      onClose: () => this.close(),
      onRestart: () => this.restart(),
    });
    this.panel.setShowKorean(settings.get().showKorean);
    root.append(this.panel.element);

    gameEvents.on('npc:interact', ({ npcId }) => this.open(npcId));
    gameEvents.on('settings:changed', () => this.panel.setShowKorean(settings.get().showKorean));
    document.addEventListener('keydown', (event) => this.handleKeyDown(event));
  }

  // ---------- 열기, 닫기 ----------

  open(npcId: NpcId): void {
    // 이미 대화 중이거나 다른 화면(타이틀 등)이 열려 있으면 무시합니다.
    if (this.phase !== 'closed' || uiLock.isLocked()) return;

    let npc: NpcDefinition;
    let script: DialogueScript;
    try {
      npc = getNpc(npcId);
      script = getDialogue(npc.dialogueId);
    } catch (error) {
      console.error('[dialogue]', error);
      gameEvents.emit('ui:toast', { message: '대화를 불러오지 못했어요.' });
      return;
    }

    this.npc = npc;
    this.script = script;
    this.openedAt = performance.now();
    const active = document.activeElement;
    this.previousFocus = active instanceof HTMLElement && active !== document.body ? active : null;
    uiLock.acquire(UI_LOCK_REASONS.dialogue);
    gameEvents.emit('dialogue:opened', { npcId });

    if (script.requires && !progress.isObjectiveDone(script.requires.objectiveId)) {
      this.showLocked(npc, script.requires.lockedLine);
    } else {
      void this.startConversation();
    }
  }

  close(): void {
    if (this.phase === 'closed') return;
    const npc = this.npc;

    this.session += 1;
    this.clearAutoContinue();
    this.engine?.dispose();
    this.engine = null;
    speech.stop();
    this.panel.hide();
    this.setPhase('closed');
    this.npc = null;
    this.script = null;
    this.turn = null;
    this.pendingTurn = null;

    uiLock.release(UI_LOCK_REASONS.dialogue);
    this.restoreFocus();
    if (npc) gameEvents.emit('dialogue:closed', { npcId: npc.id });
  }

  // ---------- 진행 ----------

  private showLocked(npc: NpcDefinition, line: LocalizedText): void {
    this.session += 1;
    this.panel.show({ name: npc.name, role: npc.role.ko, situation: null });
    this.panel.setActions(['close']);
    this.setPhase('locked');
    this.speakIfAuto(line.en);
    this.panel.presentLine(line, { koAlways: true }, () => undefined);
  }

  private async startConversation(): Promise<void> {
    const { npc, script } = this;
    if (!npc || !script) return;

    this.session += 1;
    const session = this.session;
    this.clearAutoContinue();
    this.engine?.dispose();

    const attempt = this.attempts.get(script.id) ?? 0;
    this.attempts.set(script.id, attempt + 1);
    const engine = this.createEngine(script, attempt);
    this.engine = engine;

    this.turn = null;
    this.lineArchived = false;
    this.pendingTurn = null;
    this.tally = createTally();
    this.learned = new Map();

    this.panel.show({ name: npc.name, role: npc.role.ko, situation: script.situation });
    this.panel.setBusy(true);
    this.setPhase('busy');

    try {
      const turn = await engine.start();
      if (session !== this.session) return;
      this.panel.setBusy(false);
      this.presentTurn(turn);
    } catch (error) {
      if (session === this.session) this.fail(error);
    }
  }

  private restart(): void {
    if (this.phase !== 'summary') return;
    void this.startConversation();
  }

  /** NPC의 새 차례를 보여줍니다. */
  private presentTurn(turn: EngineTurn): void {
    this.archiveLine();
    this.turn = turn;
    this.lineArchived = false;
    this.pendingTurn = null;

    for (const entry of turn.vocab) {
      progress.addVocab(entry);
      this.learned.set(entry.term.toLowerCase(), entry);
    }

    this.panel.clearFeedback();
    this.panel.setTip(turn.tip);
    this.panel.setVocab(turn.vocab);
    this.panel.setChoices(turn.choices);
    this.panel.freeInput.reset(turn.acceptsText);
    this.panel.setActions(turn.isEnd ? ['continue'] : []);
    this.setPhase(turn.isEnd ? 'ending' : 'answering');
    this.panel.ensureFocus();
    this.speakIfAuto(turn.line.en);

    const session = this.session;
    this.panel.presentLine(turn.line, { koAlways: false }, () => {
      // 직접 입력 모드를 켜 둔 학습자라면 대사가 끝나자마자 바로 입력할 수 있게 합니다.
      if (session === this.session && this.phase === 'answering') this.panel.freeInput.focusInput();
    });
  }

  private async choose(optionId: string): Promise<void> {
    const engine = this.engine;
    if (!engine || !this.canAnswer()) return;
    const choice = this.turn?.choices.find((item) => item.id === optionId);
    if (!choice || choice.disabled) return;
    await this.evaluate(() => engine.choose(optionId), optionId);
  }

  private async submitText(text: string): Promise<void> {
    const engine = this.engine;
    if (!engine || !this.canAnswer() || !this.turn?.acceptsText) return;
    await this.evaluate(() => engine.submitText(text), null);
  }

  private canAnswer(): boolean {
    return this.phase === 'answering' && !this.panel.isTyping();
  }

  /** 엔진에 답을 보내고 결과를 화면과 진행 상황에 반영합니다. optionId가 null이면 직접 입력한 답입니다. */
  private async evaluate(request: () => Promise<EngineResult>, optionId: string | null): Promise<void> {
    const session = this.session;
    this.setPhase('busy');
    this.panel.setBusy(true);
    this.panel.setChoicesEnabled(false);
    this.panel.freeInput.setEnabled(false);

    let result: EngineResult;
    try {
      result = await request();
    } catch (error) {
      if (session === this.session) this.fail(error);
      return;
    }
    if (session !== this.session) return;
    this.panel.setBusy(false);
    this.applyResult(result, optionId);
  }

  private applyResult(result: EngineResult, optionId: string | null): void {
    const npc = this.npc;
    if (!npc) return;

    this.archiveLine();
    this.panel.addTranscript({ who: 'you', speaker: 'You', text: result.utterance.text, quality: result.quality });
    this.tally[result.quality] += 1;
    gameEvents.emit('answer:evaluated', { npcId: npc.id, quality: result.quality });
    for (const objectiveId of result.completedObjectives) progress.completeObjective(objectiveId);

    this.panel.showFeedback(result.quality, result.feedback);

    if (!result.advanced) {
      // 같은 차례에서 다시 고릅니다. 틀린 선택지는 엔진이 disabled로 돌려줍니다.
      if (result.turn) this.turn = result.turn;
      this.panel.setChoices(this.turn?.choices ?? [], optionId);
      this.panel.freeInput.setEnabled(true);
      this.setPhase('answering');
      if (optionId === null) this.panel.freeInput.focusInput(true);
      this.panel.ensureFocus();
      return;
    }

    this.pendingTurn = result.turn;
    if (optionId) this.panel.markPicked(optionId, result.quality);
    this.panel.setActions(['continue']);
    this.setPhase('feedback');
    this.panel.ensureFocus();
    // 입력창에 초점이 남아 있으면 Space/Enter로 계속할 수 없으므로 대화창으로 옮깁니다.
    if (optionId === null) this.panel.focusContainer();

    if (result.quality === 'best') {
      const session = this.session;
      const delay = result.feedback ? BEST_WITH_FEEDBACK_MS : BEST_AUTO_CONTINUE_MS;
      this.autoContinueTimer = window.setTimeout(() => {
        this.autoContinueTimer = null;
        if (session === this.session && this.phase === 'feedback') this.continue();
      }, delay);
    }
  }

  private continue(): void {
    this.clearAutoContinue();
    if (this.phase === 'feedback') {
      if (this.pendingTurn) this.presentTurn(this.pendingTurn);
      else this.finish();
    } else if (this.phase === 'ending') {
      this.archiveLine();
      this.finish();
    } else if (this.phase === 'locked') {
      this.close();
    }
  }

  /** 결과 카드를 보여주고 기록합니다. 답한 적이 없는 짧은 대화라면 그냥 닫습니다. */
  private finish(): void {
    const npc = this.npc;
    if (!npc) return;
    if (totalAnswers(this.tally) === 0) {
      this.close();
      return;
    }
    const stars = computeStars(this.tally);
    progress.recordConversation(npc.id, stars);
    this.panel.showSummary({
      npcName: npc.name,
      stars,
      tally: { ...this.tally },
      vocab: [...this.learned.values()],
    });
    this.setPhase('summary');
    this.panel.focusContainer();
  }

  private fail(error: unknown): void {
    console.error('[dialogue]', error);
    gameEvents.emit('ui:toast', { message: '대화를 이어가지 못했어요. 다시 말을 걸어 주세요.' });
    this.close();
  }

  // ---------- 키보드 ----------

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.phase === 'closed' || event.defaultPrevented) return;
    if (isTextField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (OTHER_OVERLAY_LOCKS.some((reason) => uiLock.has(reason))) return;

    const isConfirmKey = event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar';
    const tooSoon = performance.now() - this.openedAt < OPEN_KEY_GUARD_MS;
    if (event.repeat || tooSoon) {
      // 무시하는 동안에도 Space가 대화창을 스크롤하지 않게 합니다.
      if (isConfirmKey && !isInteractive(event.target)) event.preventDefault();
      return;
    }

    if (event.key === 'Escape') {
      consume(event);
      this.close();
      return;
    }

    if (isConfirmKey) {
      // 키보드로 초점을 옮긴 버튼은 브라우저가 한 번만 누르도록 맡깁니다.
      if (isInteractive(event.target)) return;
      consume(event);
      this.confirm();
      return;
    }

    if (/^[1-9]$/.test(event.key) && this.canAnswer()) {
      const optionId = this.panel.choiceIdAt(Number(event.key) - 1);
      if (optionId) {
        consume(event);
        void this.choose(optionId);
      }
    }
  }

  /** Space/Enter: 타자기 효과를 끝내거나 다음으로 넘어갑니다. */
  private confirm(): void {
    if (this.panel.isTyping()) {
      this.panel.finishTyping();
      return;
    }
    if (this.phase === 'summary') {
      if (performance.now() - this.phaseStartedAt >= SUMMARY_KEY_GUARD_MS) this.close();
      return;
    }
    this.continue();
  }

  // ---------- 도움 함수 ----------

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.phaseStartedAt = performance.now();
  }

  /** 현재 NPC 대사를 대화 기록으로 옮깁니다. 한 대사는 한 번만 옮깁니다. */
  private archiveLine(): void {
    if (!this.turn || this.lineArchived || !this.npc) return;
    this.panel.addTranscript({ who: 'npc', speaker: this.npc.name, text: this.turn.line.en });
    this.lineArchived = true;
  }

  private speakIfAuto(text: string): void {
    if (settings.get().autoSpeak) speech.speak(text);
  }

  private clearAutoContinue(): void {
    if (this.autoContinueTimer !== null) window.clearTimeout(this.autoContinueTimer);
    this.autoContinueTimer = null;
  }

  private restoreFocus(): void {
    const previous = this.previousFocus;
    this.previousFocus = null;
    if (previous?.isConnected && !this.panel.element.contains(previous)) {
      previous.focus({ preventScroll: true });
    } else if (this.panel.element.contains(document.activeElement)) {
      (document.activeElement as HTMLElement | null)?.blur();
    }
  }
}
