import './hud.css';
import { gameEvents } from '../../core/events';
import { uiLock } from '../../core/uiLock';
import { UI_LOCK_REASONS } from '../../game/constants';
import { el } from './dom';
import { createHelpModal } from './helpModal';
import { createLocationBadge } from './locationBadge';
import { createMissionTracker } from './missionTracker';
import { ModalHost } from './modalHost';
import type { ModalId, ModalView } from './modalHost';
import { createNotebookModal } from './notebookModal';
import { createSettingsModal } from './settingsModal';
import { installShortcuts } from './shortcuts';
import { mountTitleScreen } from './titleScreen';
import { mountToasts } from './toasts';
import { createToolbar } from './toolbar';

/** 이 잠금이 걸려 있으면 HUD 모달을 열지 않습니다. */
const MODAL_BLOCKING_LOCKS = [UI_LOCK_REASONS.title, UI_LOCK_REASONS.dialogue, UI_LOCK_REASONS.map];

const NEW_PLAYER_HINT = '안내원 Sam에게 말을 걸어보세요! (Space)';
const RETURNING_PLAYER_HINT = '다시 오신 걸 환영해요! 왼쪽 위 미션 목록을 확인해 보세요.';

let mounted = false;

/** 대화창을 뺀 모든 DOM UI(타이틀, 위치, 미션, 메뉴, 모달, 알림)를 한 번만 붙입니다. */
export function mountHud(root: HTMLElement): void {
  if (mounted) return;
  mounted = true;

  // 타이틀 화면이 uiLock을 잡는 것이 가장 먼저여야 Phaser가 입력을 받지 않습니다.
  const titleScreen = mountTitleScreen(root, (returning) => {
    setHudVisible(true);
    gameEvents.emit('ui:toast', { message: returning ? RETURNING_PLAYER_HINT : NEW_PLAYER_HINT });
  });

  const status = el('div', { class: 'hud hud-status' }, [createLocationBadge(), createMissionTracker()]);
  root.append(status);

  const modals = new ModalHost(root);
  const views: Record<ModalId, ModalView> = {
    notebook: createNotebookModal(() => modals.close()),
    settings: createSettingsModal(() => modals.close()),
    help: createHelpModal(),
  };

  const toolbar = createToolbar((id, returnFocus) => toggleModal(id, returnFocus));
  root.append(toolbar.element);
  modals.onChange((openId) => toolbar.setActive(openId));

  mountToasts(root);

  function setHudVisible(visible: boolean): void {
    status.hidden = !visible;
    toolbar.element.hidden = !visible;
  }

  function toggleModal(id: ModalId, returnFocus: HTMLElement | null): void {
    if (modals.isOpen(id)) {
      modals.close();
      return;
    }
    if (MODAL_BLOCKING_LOCKS.some((reason) => uiLock.has(reason))) return;
    modals.open(views[id], returnFocus);
  }

  gameEvents.on('dialogue:opened', () => {
    modals.close();
    toolbar.setEnabled(false);
    status.classList.add('is-dialogue');
  });
  gameEvents.on('dialogue:closed', () => {
    toolbar.setEnabled(true);
    status.classList.remove('is-dialogue');
  });

  installShortcuts({
    startGame: () => titleScreen.start(),
    closeModal: () => modals.close(),
    toggleNotebook: () => toggleModal('notebook', focusedElement()),
  });

  setHudVisible(false);
}

/** 단축키로 열었을 때 닫은 뒤 돌아갈 요소입니다. 아무것도 포커스되어 있지 않으면 null입니다. */
function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}
