const CHAR_INTERVAL_MS = 26;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * 대사를 한 글자씩 보여줍니다.
 * 아직 나오지 않은 글자도 투명하게 미리 깔아 두어 줄바꿈 위치가 흔들리지 않습니다.
 */
export class Typewriter {
  private readonly typed: HTMLSpanElement;
  private readonly rest: HTMLSpanElement;
  private chars: string[] = [];
  private shown = 0;
  private timer: number | null = null;
  private onDone: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.typed = document.createElement('span');
    this.rest = document.createElement('span');
    this.rest.className = 'dlg-untyped';
    container.append(this.typed, this.rest);
  }

  play(text: string, onDone: () => void): void {
    this.stop();
    this.chars = Array.from(text);
    this.shown = 0;
    this.onDone = onDone;
    if (this.chars.length === 0 || prefersReducedMotion()) {
      this.finish();
      return;
    }
    this.render();
    this.timer = window.setInterval(() => this.tick(), CHAR_INTERVAL_MS);
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  /** 남은 글자를 한 번에 보여주고 완료 콜백을 부릅니다. */
  finish(): void {
    this.stopTimer();
    this.shown = this.chars.length;
    this.render();
    const done = this.onDone;
    this.onDone = null;
    done?.();
  }

  /** 콜백 없이 멈춥니다. */
  stop(): void {
    this.stopTimer();
    this.onDone = null;
  }

  private tick(): void {
    this.shown += 1;
    // 공백은 기다리지 않고 바로 넘깁니다.
    while (this.shown < this.chars.length && this.chars[this.shown - 1] === ' ') this.shown += 1;
    if (this.shown >= this.chars.length) this.finish();
    else this.render();
  }

  private render(): void {
    this.typed.textContent = this.chars.slice(0, this.shown).join('');
    this.rest.textContent = this.chars.slice(this.shown).join('');
  }

  private stopTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }
}
