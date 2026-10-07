// HUD 모듈에서 함께 쓰는 작은 DOM 도우미입니다.

type Child = Node | string | null | undefined | false;
type AttrValue = string | number | boolean | null | undefined;

/**
 * 요소를 만듭니다. `class`와 `text`는 특별히 처리하고 나머지는 속성으로 넣습니다.
 * 값이 false, null, undefined인 속성과 자식은 건너뜁니다. true는 빈 속성이 됩니다.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, AttrValue> = {},
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (name === 'class') node.className = String(value);
    else if (name === 'text') node.textContent = String(value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) node.append(child);
  }
  return node;
}

/** 글자를 입력받는 요소인지 확인합니다. 이런 요소에서는 전역 단축키를 무시합니다. */
export function isFormField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

function isTextField(target: Element | null): boolean {
  return (
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement && ['text', 'search'].includes(target.type))
  );
}

/**
 * 입력칸의 키 입력이 Phaser나 전역 단축키로 새어 나가지 않게 막습니다.
 * Esc는 onEscape로 넘겨 모달을 닫을 수 있게 합니다.
 */
export function guardInputKeys(input: HTMLElement, onEscape?: () => void): void {
  // 이 입력칸 안에서 눌린 키입니다. 포커스 전부터 누르고 있던 키의 keyup은 게임으로 보내 키가 눌린 채로 남지 않게 합니다.
  const pressedHere = new Set<string>();
  input.addEventListener('keydown', (event) => {
    if (!event.repeat) pressedHere.add(event.code);
    event.stopPropagation();
    if (event.key === 'Escape' && !event.isComposing && onEscape) {
      event.preventDefault();
      onEscape();
    }
  });
  input.addEventListener('keyup', (event) => {
    if (pressedHere.delete(event.code)) event.stopPropagation();
  });
  input.addEventListener('blur', () => pressedHere.clear());
}

/** 모달 안에서 쓰는 평범한 버튼입니다. 모달이 열린 동안에는 게임이 입력을 무시하므로 따로 막지 않습니다. */
export function button(attrs: Record<string, AttrValue>, children: Child[], onClick: () => void): HTMLButtonElement {
  const node = el('button', { type: 'button', ...attrs }, children);
  node.addEventListener('click', onClick);
  return node;
}

const MOVEMENT_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

/**
 * 게임 화면 위에 늘 떠 있는 HUD 버튼을 만듭니다.
 * - 버튼에 포커스가 있을 때 누른 Space/Enter가 게임으로 전달되지 않게 막습니다.
 * - 마우스로 누른 뒤나 이동 키를 누르면 포커스를 풀어, 다음 Space 입력이 다시 게임으로 가게 합니다.
 */
export function hudButton(
  attrs: Record<string, AttrValue>,
  children: Child[],
  onClick: (viaPointer: boolean, event: MouseEvent) => void,
): HTMLButtonElement {
  const button = el('button', { type: 'button', ...attrs }, children);
  button.addEventListener('keydown', (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.stopPropagation();
      return;
    }
    // 이동 키는 그대로 게임에 전달하면서 버튼 포커스만 풉니다.
    if (MOVEMENT_CODES.has(event.code) && !event.ctrlKey && !event.metaKey && !event.altKey) button.blur();
  });
  button.addEventListener('keyup', (event) => {
    if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
  });
  button.addEventListener('click', (event) => {
    // 키보드로 누른 click은 detail이 0입니다.
    const viaPointer = event.detail > 0;
    if (viaPointer) button.blur();
    onClick(viaPointer, event);
  });
  return button;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** 컨테이너 안에서 실제로 보이는, 포커스 가능한 요소 목록입니다. */
export function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (node) => node.getClientRects().length > 0,
  );
}

/** 텍스트 입력칸에는 바로 포커스하지 않습니다. (B 단축키로 닫을 수 있게, 터치에서 가상 키보드가 뜨지 않게) */
export function shouldAutoFocus(target: Element | null): boolean {
  return !isTextField(target);
}

export function prefersReducedMotion(): boolean {
  return matchesMedia('(prefers-reduced-motion: reduce)');
}

export function matchesMedia(query: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

/** 같은 애니메이션 클래스를 다시 붙여 처음부터 재생합니다. */
export function replayAnimation(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}
