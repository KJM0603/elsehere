import { gameEvents } from '../../core/events';
import { progress } from '../../state/progress';
import { el, hudButton, replayAnimation } from './dom';
import type { ModalId } from './modalHost';

export interface Toolbar {
  element: HTMLElement;
  /** 대화 중에는 모달을 열 수 없으므로 버튼을 잠시 끕니다. */
  setEnabled(enabled: boolean): void;
  /** 열린 모달에 해당하는 버튼을 눌린 상태로 표시합니다. */
  setActive(openId: ModalId | null): void;
}

/** returnFocus는 키보드로 눌렀을 때만 버튼 자신이고, 마우스로 눌렀으면 null입니다. */
type SelectHandler = (id: ModalId, returnFocus: HTMLElement | null) => void;

const BUTTONS: { id: ModalId; icon: string; label: string }[] = [
  { id: 'notebook', icon: '📖', label: '단어장' },
  { id: 'settings', icon: '⚙️', label: '설정' },
  { id: 'help', icon: '❓', label: '도움말' },
];

/** 오른쪽 위 단어장/설정/도움말 버튼 줄입니다. */
export function createToolbar(onSelect: SelectHandler): Toolbar {
  const vocabCount = el('span', { class: 'hud-count', 'aria-hidden': 'true' });
  const buttons = new Map<ModalId, HTMLButtonElement>();

  for (const { id, icon, label } of BUTTONS) {
    const node = hudButton(
      { class: 'hud-btn hud-toolbar__btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', title: label },
      [
        el('span', { class: 'hud-toolbar__icon', 'aria-hidden': 'true', text: icon }),
        el('span', { class: 'hud-toolbar__label', text: label }),
        id === 'notebook' && vocabCount,
      ],
      (viaPointer) => onSelect(id, viaPointer ? null : node),
    );
    buttons.set(id, node);
  }

  const element = el('nav', { class: 'hud hud-toolbar', 'aria-label': '게임 메뉴' }, [...buttons.values()]);

  let lastCount = progress.getVocab().length;
  function renderCount(): void {
    const count = progress.getVocab().length;
    vocabCount.textContent = count > 99 ? '99+' : String(count);
    vocabCount.hidden = count === 0;
    buttons.get('notebook')?.setAttribute('aria-label', `단어장, 표현 ${count}개`);
    if (count > lastCount) replayAnimation(vocabCount, 'is-bumped');
    lastCount = count;
  }
  renderCount();
  gameEvents.on('progress:changed', renderCount);

  return {
    element,
    setEnabled(enabled) {
      buttons.forEach((node) => {
        node.disabled = !enabled;
      });
    },
    setActive(openId) {
      buttons.forEach((node, id) => node.setAttribute('aria-expanded', String(id === openId)));
    },
  };
}
