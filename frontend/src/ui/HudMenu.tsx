import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { UsageBadge } from '../usage/UsageBadge';
import { usePanelStore, type LearningPanel } from './panelStore';

const PANEL_KEYS: Record<string, LearningPanel> = {
  KeyQ: 'quests',
  KeyB: 'vocabulary',
  KeyR: 'review',
  KeyH: 'history',
};
const VIEW_TOGGLE_KEY = 'KeyV';

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/**
 * 탐험 중 언제든 여는 퀘스트·단어장·복습·지난 피드백 메뉴와 시점 전환.
 * 대화 중에는 대화에 집중하도록 숨긴다.
 */
export function HudMenu() {
  const phase = useGameStore((state) => state.phase);
  const openPanel = usePanelStore((state) => state.openPanel);
  const togglePanel = usePanelStore((state) => state.togglePanel);
  const viewMode = useGameStore((state) => state.viewMode);
  const toggleViewMode = useGameStore((state) => state.toggleViewMode);
  const isExploring = phase === 'EXPLORE';

  useEffect(() => {
    if (!isExploring) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        usePanelStore.getState().closePanel();
        return;
      }
      if (event.repeat || isTypingTarget(event.target)) {
        return;
      }
      if (event.code === VIEW_TOGGLE_KEY) {
        useGameStore.getState().toggleViewMode();
        return;
      }
      const panel = PANEL_KEYS[event.code];
      if (panel) {
        usePanelStore.getState().togglePanel(panel);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExploring]);

  if (!isExploring) {
    return null;
  }
  return (
    <nav className="hud-menu" aria-label="학습 메뉴">
      <button
        type="button"
        className={openPanel === 'quests' ? 'primary-button' : 'secondary-button'}
        onClick={() => togglePanel('quests')}
      >
        📜 퀘스트 <kbd>Q</kbd>
      </button>
      <button
        type="button"
        className={openPanel === 'vocabulary' ? 'primary-button' : 'secondary-button'}
        onClick={() => togglePanel('vocabulary')}
      >
        📒 단어장 <kbd>B</kbd>
      </button>
      <button
        type="button"
        className={openPanel === 'review' ? 'primary-button' : 'secondary-button'}
        onClick={() => togglePanel('review')}
      >
        📝 복습 <kbd>R</kbd>
      </button>
      <button
        type="button"
        className={openPanel === 'history' ? 'primary-button' : 'secondary-button'}
        onClick={() => togglePanel('history')}
      >
        🗂 지난 피드백 <kbd>H</kbd>
      </button>
      <button type="button" className="secondary-button" onClick={toggleViewMode}>
        👁 {viewMode === 'THIRD_PERSON' ? '1인칭으로' : '3인칭으로'} <kbd>V</kbd>
      </button>
      <UsageBadge />
    </nav>
  );
}
