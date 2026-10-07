import { uiLock } from '../../core/uiLock';
import { button, el, focusableIn, shouldAutoFocus } from './dom';

export type ModalId = 'notebook' | 'settings' | 'help';

/** 모달 하나의 내용입니다. 본문 요소는 한 번 만들어 두고 열 때마다 다시 씁니다. */
export interface ModalView {
  id: ModalId;
  /** 열려 있는 동안 잡고 있을 uiLock 이유입니다. */
  lockReason: string;
  icon: string;
  title: string;
  body: HTMLElement;
  /** 열릴 때마다 호출합니다. 내용을 최신 상태로 맞춥니다. */
  onOpen?(): void;
}

type ChangeListener = (openId: ModalId | null) => void;

/**
 * 단어장, 설정, 도움말 모달을 한 번에 하나만 띄웁니다.
 * 다른 모달을 열면 이전 모달은 닫히고, 닫을 때는 연 버튼으로 포커스를 돌려줍니다.
 */
export class ModalHost {
  private readonly backdrop: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly iconText: HTMLSpanElement;
  private readonly titleText: HTMLHeadingElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly slot: HTMLDivElement;
  private readonly listeners = new Set<ChangeListener>();
  private current: { view: ModalView; returnFocus: HTMLElement | null } | null = null;
  private pressedOnBackdrop = false;

  constructor(root: HTMLElement) {
    this.iconText = el('span', { class: 'hud-modal__icon', 'aria-hidden': 'true' });
    this.titleText = el('h2', { class: 'hud-modal__title', id: 'hud-modal-title' });
    this.closeButton = button({ class: 'hud-btn hud-btn--icon hud-modal__close', 'aria-label': '닫기' }, ['✕'], () =>
      this.close(),
    );
    this.slot = el('div', { class: 'hud-modal__body' });
    this.panel = el(
      'div',
      { class: 'hud-panel hud-modal__panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hud-modal-title', tabindex: -1 },
      [el('header', { class: 'hud-modal__header' }, [this.iconText, this.titleText, this.closeButton]), this.slot],
    );
    this.backdrop = el('div', { class: 'hud hud-modal', hidden: true }, [this.panel]);
    root.append(this.backdrop);

    // 배경을 누르고 뗐을 때만 닫습니다. (입력칸에서 드래그하다 바깥에서 떼는 경우 제외)
    this.backdrop.addEventListener('pointerdown', (event) => {
      this.pressedOnBackdrop = event.target === this.backdrop;
    });
    this.backdrop.addEventListener('click', (event) => {
      if (this.pressedOnBackdrop && event.target === this.backdrop) this.close();
      this.pressedOnBackdrop = false;
    });
    // 입력칸이 키 전파를 막아도 동작하도록 캡처 단계에서 Tab을 가둡니다.
    this.panel.addEventListener('keydown', (event) => this.trapTab(event), true);
  }

  isOpen(id?: ModalId): boolean {
    if (!this.current) return false;
    return id === undefined || this.current.view.id === id;
  }

  onChange(listener: ChangeListener): void {
    this.listeners.add(listener);
  }

  /** returnFocus가 null이면 닫을 때 포커스를 풀어 키 입력이 게임으로 돌아가게 합니다. */
  open(view: ModalView, returnFocus: HTMLElement | null): void {
    if (this.current?.view === view) return;
    if (this.current) uiLock.release(this.current.view.lockReason);

    this.current = { view, returnFocus };
    uiLock.acquire(view.lockReason);

    this.panel.dataset.modal = view.id;
    this.iconText.textContent = view.icon;
    this.titleText.textContent = view.title;
    this.slot.replaceChildren(view.body);
    this.slot.scrollTop = 0;
    view.onOpen?.();
    this.backdrop.hidden = false;
    this.notify();

    // 단축키가 눌린 그 키 입력이 입력칸에 들어가지 않도록 다음 프레임에 포커스합니다.
    window.requestAnimationFrame(() => {
      if (this.current?.view !== view) return;
      const first = focusableIn(this.slot)[0] ?? this.closeButton;
      (shouldAutoFocus(first) ? first : this.panel).focus();
    });
  }

  /** 열린 모달이 있으면 닫고 true를 돌려줍니다. */
  close(): boolean {
    if (!this.current) return false;
    const { view, returnFocus } = this.current;
    this.current = null;
    uiLock.release(view.lockReason);
    this.backdrop.hidden = true;
    this.slot.replaceChildren();
    this.notify();

    if (returnFocus && returnFocus.isConnected && returnFocus.getClientRects().length > 0) {
      returnFocus.focus();
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    return true;
  }

  private notify(): void {
    const openId = this.current?.view.id ?? null;
    this.listeners.forEach((listener) => listener(openId));
  }

  private trapTab(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const items = focusableIn(this.panel);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === this.panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
