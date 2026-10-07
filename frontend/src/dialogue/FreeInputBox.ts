import { speech } from '../core/speech';
import { button, el } from './dom';
import { RecognitionError, speechRecognition } from './speechRecognition';

export interface FreeInputCallbacks {
  onSubmit(text: string): void;
  /** Esc로 입력창을 닫았습니다. 대화창에 다시 초점을 줄 때 씁니다. */
  onEscape(): void;
}

type StatusTone = 'info' | 'error';

let instanceCount = 0;

/** "직접 말해보기" 영역입니다. 글로 쓰거나 🎤로 말해서 답할 수 있습니다. */
export class FreeInputBox {
  readonly element: HTMLDivElement;
  private readonly callbacks: FreeInputCallbacks;
  private readonly toggle: HTMLButtonElement;
  private readonly form: HTMLFormElement;
  private readonly input: HTMLInputElement;
  private readonly submitButton: HTMLButtonElement;
  private readonly micButton: HTMLButtonElement | null;
  private readonly status: HTMLParagraphElement;
  /** 사용자가 입력창을 펼쳐 두었는지입니다. 다음 차례에도 유지합니다. */
  private open = false;
  private enabled = true;
  private listening = false;

  constructor(callbacks: FreeInputCallbacks) {
    this.callbacks = callbacks;
    instanceCount += 1;
    const formId = `dlg-free-form-${instanceCount}`;

    this.element = el('div', 'dlg-free');
    this.toggle = button('dlg-free-toggle', '✏️ 직접 말해보기');
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.setAttribute('aria-controls', formId);

    this.form = el('form', 'dlg-free-form');
    this.form.id = formId;
    this.form.hidden = true;
    this.form.noValidate = true;

    this.input = el('input', 'dlg-free-input');
    this.input.type = 'text';
    this.input.placeholder = '영어로 입력해 보세요';
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.lang = 'en';
    this.input.maxLength = 200;
    this.input.enterKeyHint = 'send';
    this.input.setAttribute('aria-label', '영어로 답하기');

    this.submitButton = el('button', 'dlg-btn dlg-btn--primary dlg-free-submit', '제출');
    this.submitButton.type = 'submit';

    this.micButton = speechRecognition.isSupported() ? button('dlg-icon-btn dlg-mic', '🎤', '음성으로 말하기') : null;

    this.status = el('p', 'dlg-free-status');
    this.status.setAttribute('role', 'status');
    this.status.hidden = true;

    const row = el('div', 'dlg-free-row');
    row.append(this.input);
    if (this.micButton) row.append(this.micButton);
    row.append(this.submitButton);
    this.form.append(row, this.status);
    this.element.append(this.toggle, this.form);

    this.bindEvents();
  }

  /** 새 차례를 위해 비웁니다. 직접 입력을 받지 않는 차례라면 영역을 숨깁니다. */
  reset(available: boolean): void {
    this.stopListening();
    this.input.value = '';
    this.setStatus('', 'info');
    this.setEnabled(true);
    this.element.hidden = !available;
  }

  isOpen(): boolean {
    return this.open && !this.element.hidden;
  }

  setOpen(open: boolean, focus = false): void {
    this.open = open;
    this.form.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    this.toggle.classList.toggle('is-open', open);
    if (!open) this.stopListening();
    if (open && focus) this.focusInput();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.input.disabled = !enabled;
    this.submitButton.disabled = !enabled;
    this.toggle.disabled = !enabled;
    if (this.micButton) this.micButton.disabled = !enabled;
    if (!enabled) this.stopListening();
  }

  focusInput(selectAll = false): void {
    if (!this.isOpen() || !this.enabled) return;
    this.input.focus({ preventScroll: true });
    if (selectAll) this.input.select();
  }

  stopListening(): void {
    if (this.listening) speechRecognition.abort();
  }

  private bindEvents(): void {
    this.toggle.addEventListener('click', () => this.setOpen(!this.open, true));

    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.enabled) return;
      const text = this.input.value.trim();
      if (!text) {
        this.setStatus('영어 문장을 먼저 입력해 주세요.', 'error');
        this.input.focus({ preventScroll: true });
        return;
      }
      this.stopListening();
      this.callbacks.onSubmit(text);
    });

    // 입력 중인 키가 Phaser나 대화창 단축키로 전달되지 않게 막습니다.
    // 단, 포커스 전부터 누르고 있던 키의 keyup은 게임으로 보내 키가 눌린 채로 남지 않게 합니다.
    const pressedHere = new Set<string>();
    this.input.addEventListener('keyup', (event) => {
      if (pressedHere.delete(event.code)) event.stopPropagation();
    });
    this.input.addEventListener('keypress', (event) => event.stopPropagation());
    this.input.addEventListener('blur', () => pressedHere.clear());
    this.input.addEventListener('keydown', (event) => {
      if (!event.repeat) pressedHere.add(event.code);
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        this.setOpen(false);
        this.callbacks.onEscape();
      }
    });
    this.input.addEventListener('input', () => {
      if (this.status.dataset.tone === 'error') this.setStatus('', 'info');
    });

    this.micButton?.addEventListener('click', () => void this.toggleListening());
  }

  private async toggleListening(): Promise<void> {
    if (this.listening) {
      speechRecognition.abort();
      return;
    }
    if (!this.enabled) return;

    // 읽어 주는 목소리가 마이크에 들어가지 않도록 먼저 멈춥니다.
    speech.stop();
    this.setListening(true);
    this.setStatus('듣고 있어요… 영어로 말해 보세요.', 'info');
    try {
      const text = await speechRecognition.listen();
      this.input.value = text;
      this.setStatus('알아들은 문장이에요. 확인하고 제출해 보세요.', 'info');
      this.focusInput();
    } catch (error) {
      if (error instanceof RecognitionError && error.code === 'aborted') {
        this.setStatus('', 'info');
      } else {
        const message = error instanceof RecognitionError ? error.message : '음성을 알아듣지 못했어요.';
        this.setStatus(message, 'error');
      }
    } finally {
      this.setListening(false);
    }
  }

  private setListening(listening: boolean): void {
    this.listening = listening;
    if (!this.micButton) return;
    this.micButton.classList.toggle('is-listening', listening);
    this.micButton.setAttribute('aria-pressed', String(listening));
    const label = listening ? '듣기 멈추기' : '음성으로 말하기';
    this.micButton.setAttribute('aria-label', label);
    this.micButton.title = label;
  }

  private setStatus(message: string, tone: StatusTone): void {
    this.status.textContent = message;
    this.status.dataset.tone = tone;
    this.status.hidden = message === '';
  }
}
