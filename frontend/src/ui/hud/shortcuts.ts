import { uiLock } from '../../core/uiLock';
import { UI_LOCK_REASONS } from '../../game/constants';
import { isFormField } from './dom';

export interface ShortcutActions {
  startGame(): void;
  /** 열린 모달이 있으면 닫고 true를 돌려줍니다. */
  closeModal(): boolean;
  toggleNotebook(): void;
}

/**
 * 문서 전체 단축키입니다.
 * - 타이틀 화면: Enter로 시작합니다. (그 밖의 키는 무시)
 * - 대화 중이거나 입력칸에 글자를 쓰는 중에는 아무것도 하지 않습니다.
 * - B: 단어장 열기/닫기, Esc: 열린 모달 닫기
 */
export function installShortcuts(actions: ShortcutActions): void {
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isFormField(event.target)) return;

    if (uiLock.has(UI_LOCK_REASONS.title)) {
      // 버튼에 포커스가 있으면 Enter는 그 버튼이 처리합니다.
      if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        actions.startGame();
      }
      return;
    }

    if (uiLock.has(UI_LOCK_REASONS.dialogue)) return;

    if (event.key === 'Escape') {
      if (actions.closeModal()) event.preventDefault();
      return;
    }

    // 한글 입력 상태에서도 동작하도록 실제 키 위치(code)로 확인합니다.
    if (event.code === 'KeyB' && !event.repeat) {
      event.preventDefault();
      actions.toggleNotebook();
    }
  });
}
