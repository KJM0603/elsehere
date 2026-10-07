/** 클래스와 글자를 지정해 요소를 만듭니다. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** type="button"인 버튼을 만듭니다. (폼 안에서 실수로 제출되지 않도록) */
export function button(className: string, text: string, label?: string): HTMLButtonElement {
  const element = el('button', className, text);
  element.type = 'button';
  if (label) {
    element.setAttribute('aria-label', label);
    element.title = label;
  }
  return element;
}

/** 글자를 입력하는 요소인지 확인합니다. 이런 곳에서 누른 키는 단축키로 쓰지 않습니다. */
export function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/** 키보드로 직접 누를 수 있는 요소인지 확인합니다. Space/Enter는 브라우저 기본 동작에 맡깁니다. */
export function isInteractive(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('button, a[href], input, select, textarea, summary, [role="button"]') !== null
  );
}
