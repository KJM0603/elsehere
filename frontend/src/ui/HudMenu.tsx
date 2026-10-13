import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { UsageBadge } from '../usage/UsageBadge';
import { usePanelStore, type LearningPanel } from './panelStore';

const PANEL_KEYS: Record<string, LearningPanel> = {
  KeyV: 'vocabulary',
  KeyR: 'review',
  KeyH: 'history',
};

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/** 탐험 중 언제든 여는 단어장·복습·지난 피드백 메뉴. 대화 중에는 대화에 집중하도록 숨긴다. */
export function HudMenu() {
  const phase = useGameStore((state) => state.phase);
  const openPanel = usePanelStore((state) => state.openPanel);
  const togglePanel = usePanelStore((state) => state.togglePanel);
  const isExploring = phase === 'EXPLORE_THIRD_PERSON';

  useEffect(() => {
    if (!isExploring) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        usePanelStore.getState().closePanel();
        return;
      }
      const panel = PANEL_KEYS[event.code];
      if (panel && !event.repeat && !isTypingTarget(event.target)) {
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
        className={openPanel === 'vocabulary' ? 'primary-button' : 'secondary-button'}
        onClick={() => togglePanel('vocabulary')}
      >
        📒 단어장 <kbd>V</kbd>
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
      <UsageBadge />
    </nav>
  );
}
