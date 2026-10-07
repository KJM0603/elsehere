import type { AnswerQuality, LocalizedText, VocabEntry } from '../game/types';
import { speech } from '../core/speech';
import { button, el } from './dom';
import type { EngineChoice } from './engine';
import { FreeInputBox } from './FreeInputBox';
import type { AnswerTally } from './scoring';
import { Typewriter } from './typewriter';

export interface PanelHeader {
  name: string;
  /** 역할(한국어)입니다. 예: 바리스타 */
  role: string;
  /** 대화 상황 설명입니다. null이면 숨깁니다. */
  situation: string | null;
}

export interface TranscriptEntry {
  who: 'npc' | 'you';
  speaker: string;
  text: string;
  quality?: AnswerQuality;
}

export interface SummaryData {
  npcName: string;
  stars: 1 | 2 | 3;
  tally: AnswerTally;
  vocab: VocabEntry[];
}

export type PanelAction = 'continue' | 'close';

export interface PanelCallbacks {
  onChoose(optionId: string): void;
  onSubmitText(text: string): void;
  onContinue(): void;
  onClose(): void;
  onRestart(): void;
}

const FEEDBACK_TITLES: Record<AnswerQuality, string> = {
  best: '완벽해요! 👍',
  ok: '통해요! 하지만…',
  wrong: '이 상황에는 어색해요',
};

const SUMMARY_MESSAGES: Record<1 | 2 | 3, string> = {
  3: '완벽한 대화였어요! 자신 있게 말해 봐요.',
  2: '잘했어요! 조금만 다듬으면 더 자연스러워요.',
  1: '괜찮아요. 다시 연습하면 훨씬 좋아질 거예요.',
};

/** 대화창 화면(DOM)입니다. 진행 규칙은 모르고, 컨트롤러가 시키는 대로 그리기만 합니다. */
export class DialoguePanel {
  readonly element: HTMLElement;
  readonly freeInput: FreeInputBox;
  private readonly callbacks: PanelCallbacks;

  private readonly avatar: HTMLDivElement;
  private readonly nameEl: HTMLSpanElement;
  private readonly roleEl: HTMLSpanElement;
  private readonly situationEl: HTMLParagraphElement;

  private readonly body: HTMLDivElement;
  private readonly transcript: HTMLOListElement;
  private readonly turnView: HTMLDivElement;
  private readonly lineText: HTMLParagraphElement;
  private readonly lineLive: HTMLParagraphElement;
  private readonly speakButton: HTMLButtonElement;
  private readonly after: HTMLDivElement;
  private readonly koRow: HTMLDivElement;
  private readonly lineKo: HTMLParagraphElement;
  private readonly tipEl: HTMLParagraphElement;
  private readonly vocabBox: HTMLDivElement;
  private readonly vocabList: HTMLDivElement;
  private readonly feedbackEl: HTMLDivElement;
  private readonly choicesList: HTMLOListElement;
  private readonly actions: HTMLDivElement;
  private readonly continueButton: HTMLButtonElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly summaryView: HTMLDivElement;

  private readonly typewriter: Typewriter;
  private currentLine: LocalizedText | null = null;
  private choiceButtons: HTMLButtonElement[] = [];

  constructor(callbacks: PanelCallbacks) {
    this.callbacks = callbacks;

    this.element = el('section', 'dlg');
    this.element.hidden = true;
    this.element.tabIndex = -1;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', '대화');

    // 머리글: 이름, 역할, 상황
    const header = el('header', 'dlg-header');
    this.avatar = el('div', 'dlg-avatar');
    this.avatar.setAttribute('aria-hidden', 'true');
    const titles = el('div', 'dlg-titles');
    const nameRow = el('div', 'dlg-name-row');
    this.nameEl = el('span', 'dlg-name');
    this.roleEl = el('span', 'dlg-role');
    nameRow.append(this.nameEl, this.roleEl);
    this.situationEl = el('p', 'dlg-situation');
    titles.append(nameRow, this.situationEl);
    const headerClose = button('dlg-icon-btn dlg-header-close', '✕', '대화 닫기');
    headerClose.addEventListener('click', () => this.callbacks.onClose());
    header.append(this.avatar, titles, headerClose);

    // 본문
    this.body = el('div', 'dlg-body');
    this.transcript = el('ol', 'dlg-transcript');
    this.transcript.setAttribute('aria-label', '지금까지의 대화');
    this.transcript.hidden = true;

    this.turnView = el('div', 'dlg-turn');
    const lineBox = el('div', 'dlg-line');
    this.lineText = el('p', 'dlg-line-en');
    this.lineText.lang = 'en';
    this.lineText.setAttribute('aria-hidden', 'true');
    this.lineText.title = '클릭하면 대사를 바로 볼 수 있어요';
    this.typewriter = new Typewriter(this.lineText);
    this.lineText.addEventListener('click', () => this.finishTyping());
    // 화면 낭독기는 한 글자씩이 아니라 완성된 문장을 한 번에 읽도록 따로 둡니다.
    this.lineLive = el('p', 'visually-hidden');
    this.lineLive.lang = 'en';
    this.lineLive.setAttribute('aria-live', 'polite');
    this.speakButton = button('dlg-icon-btn dlg-speak', '🔊', '다시 듣기');
    this.speakButton.hidden = !speech.isSupported();
    this.speakButton.addEventListener('click', () => {
      if (this.currentLine) speech.speak(this.currentLine.en);
    });
    lineBox.append(this.lineText, this.lineLive, this.speakButton);

    this.after = el('div', 'dlg-after');
    this.koRow = el('div', 'dlg-ko-row');
    this.lineKo = el('p', 'dlg-line-ko');
    const translateButton = button('dlg-translate', '번역 보기');
    translateButton.addEventListener('click', () => this.koRow.classList.add('is-revealed'));
    this.koRow.append(this.lineKo, translateButton);

    this.tipEl = el('p', 'dlg-tip');
    this.vocabBox = el('div', 'dlg-vocab');
    this.vocabBox.append(el('span', 'dlg-vocab-label', '📒 새 표현'));
    this.vocabList = el('div', 'dlg-chips');
    this.vocabBox.append(this.vocabList);

    this.feedbackEl = el('div', 'dlg-feedback');
    this.feedbackEl.setAttribute('role', 'status');
    this.feedbackEl.hidden = true;

    this.choicesList = el('ol', 'dlg-choices');
    this.choicesList.setAttribute('aria-label', '대답 고르기');

    this.freeInput = new FreeInputBox({
      onSubmit: (text) => this.callbacks.onSubmitText(text),
      onEscape: () => this.focusContainer(),
    });

    this.actions = el('div', 'dlg-actions');
    this.continueButton = button('dlg-btn dlg-btn--primary', '계속 ▶');
    this.continueButton.addEventListener('click', () => this.callbacks.onContinue());
    this.closeButton = button('dlg-btn', '닫기');
    this.closeButton.addEventListener('click', () => this.callbacks.onClose());
    this.actions.append(this.continueButton, this.closeButton);

    this.after.append(
      this.koRow,
      this.tipEl,
      this.vocabBox,
      this.feedbackEl,
      this.choicesList,
      this.freeInput.element,
      this.actions,
    );
    this.turnView.append(lineBox, this.after);

    this.summaryView = el('div', 'dlg-summary');
    this.summaryView.hidden = true;

    this.body.append(this.transcript, this.turnView, this.summaryView);

    const hint = el('p', 'dlg-hint', 'Space·Enter 계속 · 1~9 고르기 · Esc 닫기');
    hint.setAttribute('aria-hidden', 'true');

    this.element.append(header, this.body, hint);
    this.element.addEventListener('click', (event) => this.handleClick(event));
  }

  // ---------- 열기, 닫기, 초점 ----------

  /** 머리글을 채우고 내용을 비운 뒤 보여줍니다. */
  show(header: PanelHeader): void {
    this.avatar.textContent = header.name.charAt(0).toUpperCase();
    this.nameEl.textContent = header.name;
    this.roleEl.textContent = header.role;
    this.situationEl.textContent = header.situation ?? '';
    this.situationEl.hidden = !header.situation;
    this.element.setAttribute('aria-label', `${header.name} 님과의 대화`);
    this.resetContent();

    if (this.element.hidden) {
      this.element.hidden = false;
      // 처음 열릴 때만 등장 애니메이션을 줍니다.
      this.element.classList.remove('is-entering');
      void this.element.offsetWidth;
      this.element.classList.add('is-entering');
    }
    this.focusContainer();
  }

  hide(): void {
    this.typewriter.stop();
    this.freeInput.stopListening();
    this.element.hidden = true;
    this.element.classList.remove('is-entering');
    this.currentLine = null;
  }

  focusContainer(): void {
    this.element.focus({ preventScroll: true });
  }

  /** 초점이 사라졌거나 숨겨진 요소에 남아 있으면 대화창으로 되돌립니다. */
  ensureFocus(): void {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || active === document.body) {
      this.focusContainer();
      return;
    }
    if (!this.element.contains(active)) return;
    const unusable = (active instanceof HTMLButtonElement || active instanceof HTMLInputElement) && active.disabled;
    if (unusable || active.closest('[hidden]') !== null) this.focusContainer();
  }

  setShowKorean(show: boolean): void {
    this.element.classList.toggle('dlg--ko', show);
  }

  setBusy(busy: boolean): void {
    this.element.classList.toggle('is-busy', busy);
    this.element.setAttribute('aria-busy', String(busy));
  }

  // ---------- 대화 기록 ----------

  clearTranscript(): void {
    this.transcript.replaceChildren();
    this.transcript.hidden = true;
  }

  addTranscript(entry: TranscriptEntry): void {
    const item = el('li', `dlg-log dlg-log--${entry.who}`);
    if (entry.quality) item.classList.add(`is-${entry.quality}`);
    const speaker = el('span', 'dlg-log-speaker', entry.speaker);
    const text = el('span', 'dlg-log-text', entry.text);
    text.lang = 'en';
    item.append(speaker, text);
    if (entry.quality === 'wrong') item.append(el('span', 'visually-hidden', ' (어색한 답)'));
    this.transcript.append(item);
    this.transcript.hidden = false;
    this.transcript.scrollTop = this.transcript.scrollHeight;
  }

  // ---------- 현재 대사 ----------

  /** NPC 대사를 타자기 효과로 보여줍니다. 다 나오면 아래 내용(번역, 선택지 등)을 펼칩니다. */
  presentLine(line: LocalizedText, options: { koAlways: boolean }, onTyped: () => void): void {
    this.currentLine = line;
    this.lineKo.textContent = line.ko;
    this.koRow.classList.toggle('is-revealed', options.koAlways);
    this.lineLive.textContent = line.en;
    this.after.hidden = true;
    this.turnView.classList.add('is-typing');
    this.typewriter.play(line.en, () => {
      this.turnView.classList.remove('is-typing');
      this.after.hidden = false;
      onTyped();
    });
  }

  isTyping(): boolean {
    return this.typewriter.isRunning();
  }

  finishTyping(): void {
    if (this.typewriter.isRunning()) this.typewriter.finish();
  }

  setTip(tip: string | null): void {
    this.tipEl.textContent = tip ? `💡 ${tip}` : '';
    this.tipEl.hidden = !tip;
  }

  setVocab(entries: VocabEntry[]): void {
    this.vocabList.replaceChildren(...entries.map((entry) => this.createVocabChip(entry)));
    this.vocabBox.hidden = entries.length === 0;
  }

  // ---------- 선택지 ----------

  /** 선택지를 다시 그립니다. shakeId 선택지는 방금 틀린 답이라 살짝 흔듭니다. */
  setChoices(choices: EngineChoice[], shakeId: string | null = null): void {
    this.choiceButtons = choices.map((choice, index) => {
      const choiceButton = el('button', 'dlg-choice');
      choiceButton.type = 'button';
      choiceButton.dataset.optionId = choice.id;
      choiceButton.disabled = choice.disabled;
      if (choice.disabled) {
        choiceButton.classList.add('is-wrong');
        choiceButton.setAttribute('aria-label', `${index + 1}번, ${choice.text.en} (어색한 답)`);
      }
      if (choice.id === shakeId) choiceButton.classList.add('is-shaking');

      const number = el('span', 'dlg-choice-num', String(index + 1));
      number.setAttribute('aria-hidden', 'true');
      const texts = el('span', 'dlg-choice-texts');
      const en = el('span', 'dlg-choice-en', choice.text.en);
      en.lang = 'en';
      texts.append(en, el('span', 'dlg-choice-ko', choice.text.ko));
      choiceButton.append(number, texts);
      choiceButton.addEventListener('click', () => this.callbacks.onChoose(choice.id));
      return choiceButton;
    });

    this.choicesList.replaceChildren(
      ...this.choiceButtons.map((choiceButton) => {
        const item = el('li');
        item.append(choiceButton);
        return item;
      }),
    );
    this.choicesList.hidden = choices.length === 0;
  }

  /** 모든 선택지를 잠그거나 풉니다. 이미 틀린 선택지는 계속 잠겨 있습니다. */
  setChoicesEnabled(enabled: boolean): void {
    for (const choiceButton of this.choiceButtons) {
      choiceButton.disabled = !enabled || choiceButton.classList.contains('is-wrong');
    }
  }

  /** 고른 답을 판정 색으로 표시합니다. */
  markPicked(optionId: string, quality: AnswerQuality): void {
    const picked = this.choiceButtons.find((choiceButton) => choiceButton.dataset.optionId === optionId);
    picked?.classList.add('is-picked', `is-picked-${quality}`);
  }

  /** 화면에 n번째(0부터)로 보이는 선택지 id입니다. 고를 수 없으면 null입니다. */
  choiceIdAt(index: number): string | null {
    const choiceButton = this.choiceButtons[index];
    if (!choiceButton || choiceButton.disabled || this.after.hidden) return null;
    return choiceButton.dataset.optionId ?? null;
  }

  // ---------- 피드백, 버튼 ----------

  showFeedback(quality: AnswerQuality, feedback: LocalizedText | null): void {
    this.feedbackEl.className = `dlg-feedback dlg-feedback--${quality}`;
    const title = el('p', 'dlg-feedback-title', FEEDBACK_TITLES[quality]);
    this.feedbackEl.replaceChildren(title);
    if (feedback) {
      this.feedbackEl.append(el('p', 'dlg-feedback-ko', feedback.ko));
      const en = el('p', 'dlg-feedback-en', feedback.en);
      en.lang = 'en';
      this.feedbackEl.append(en);
    }
    // 연달아 틀려도 등장 애니메이션이 다시 보이도록 한 번 숨겼다가 보여줍니다.
    this.feedbackEl.hidden = true;
    void this.feedbackEl.offsetWidth;
    this.feedbackEl.hidden = false;
    // 피드백을 위쪽에 맞춰 그 아래 선택지나 계속 버튼이 함께 보이게 합니다.
    this.feedbackEl.scrollIntoView({ block: 'start' });
  }

  clearFeedback(): void {
    this.feedbackEl.hidden = true;
    this.feedbackEl.replaceChildren();
  }

  setActions(actions: PanelAction[]): void {
    this.continueButton.hidden = !actions.includes('continue');
    this.closeButton.hidden = !actions.includes('close');
    this.actions.hidden = actions.length === 0;
  }

  // ---------- 결과 ----------

  showSummary(data: SummaryData): void {
    this.typewriter.stop();
    this.freeInput.stopListening();
    this.currentLine = null;
    this.transcript.hidden = true;
    this.turnView.hidden = true;

    const title = el('p', 'dlg-summary-title', `${data.npcName} 님과의 대화 완료!`);
    const stars = el('p', 'dlg-stars');
    stars.setAttribute('aria-label', `별 3개 중 ${data.stars}개`);
    for (let index = 1; index <= 3; index += 1) {
      const star = el('span', index <= data.stars ? 'dlg-star is-on' : 'dlg-star', '★');
      star.setAttribute('aria-hidden', 'true');
      star.style.setProperty('--star-index', String(index));
      stars.append(star);
    }
    const message = el('p', 'dlg-summary-message', SUMMARY_MESSAGES[data.stars]);

    const counts = el('ul', 'dlg-counts');
    const countItems: Array<[AnswerQuality, string]> = [
      ['best', '완벽해요'],
      ['ok', '통해요'],
      ['wrong', '어색해요'],
    ];
    for (const [quality, label] of countItems) {
      const item = el('li', `dlg-count dlg-count--${quality}`);
      item.append(el('span', 'dlg-count-label', label), el('strong', 'dlg-count-value', String(data.tally[quality])));
      counts.append(item);
    }

    const vocab = el('div', 'dlg-summary-vocab');
    vocab.append(el('p', 'dlg-summary-subtitle', '📒 이번 대화에서 배운 표현'));
    if (data.vocab.length > 0) {
      const chips = el('div', 'dlg-chips');
      chips.append(...data.vocab.map((entry) => this.createVocabChip(entry)));
      vocab.append(chips);
    } else {
      vocab.append(el('p', 'dlg-summary-empty', '이번 대화에는 새 표현이 없었어요.'));
    }

    const actions = el('div', 'dlg-actions');
    const restart = button('dlg-btn', '🔁 다시 연습하기');
    restart.addEventListener('click', () => this.callbacks.onRestart());
    const close = button('dlg-btn dlg-btn--primary', '닫기');
    close.addEventListener('click', () => this.callbacks.onClose());
    actions.append(restart, close);

    this.summaryView.replaceChildren(title, stars, message, counts, vocab, actions);
    this.summaryView.hidden = false;
    this.body.scrollTop = 0;
  }

  // ---------- 내부 ----------

  private resetContent(): void {
    this.typewriter.stop();
    this.freeInput.stopListening();
    this.currentLine = null;
    this.clearTranscript();
    this.turnView.hidden = false;
    this.turnView.classList.remove('is-typing');
    this.summaryView.hidden = true;
    this.summaryView.replaceChildren();
    this.lineText.querySelectorAll('span').forEach((span) => {
      span.textContent = '';
    });
    this.lineLive.textContent = '';
    this.after.hidden = true;
    this.setTip(null);
    this.setVocab([]);
    this.setChoices([]);
    this.clearFeedback();
    this.setActions([]);
    this.freeInput.reset(false);
    this.setBusy(false);
  }

  /** 단어 칩입니다. 누르면 뜻을 펼치고 발음을 들려줍니다. 마우스를 올려도 뜻이 보입니다. */
  private createVocabChip(entry: VocabEntry): HTMLButtonElement {
    const chip = el('button', 'dlg-chip');
    chip.type = 'button';
    chip.setAttribute('aria-expanded', 'false');
    chip.title = entry.example ? `${entry.meaning}\n예) ${entry.example}` : entry.meaning;
    const term = el('span', 'dlg-chip-term', entry.term);
    term.lang = 'en';
    chip.append(term, el('span', 'dlg-chip-meaning', entry.meaning));
    chip.addEventListener('click', () => {
      const open = !chip.classList.contains('is-open');
      chip.classList.toggle('is-open', open);
      chip.setAttribute('aria-expanded', String(open));
      if (open) speech.speak(entry.term);
    });
    return chip;
  }

  /**
   * 마우스로 버튼을 누르면 버튼에 초점이 남아 다음 Space가 그 버튼을 또 누르게 됩니다.
   * 그래서 마우스 클릭 뒤에는 대화창으로 초점을 돌려 단축키가 늘 같은 동작을 하게 합니다.
   */
  private handleClick(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    const fromPointer = event.detail > 0;
    if (target && fromPointer && document.activeElement === target) {
      this.focusContainer();
      return;
    }
    this.ensureFocus();
  }
}
