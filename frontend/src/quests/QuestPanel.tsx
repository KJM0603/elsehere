import { useEffect } from 'react';
import { usePanelStore } from '../ui/panelStore';
import { QUESTS, type QuestId } from './questCatalog';
import { useQuestStore } from './questStore';

const KIND_LABELS = { LIFE: '생활', LEARNING: '학습' } as const;

/** 오늘의 퀘스트 고르기(REQ-25). 수락하지 않아도 자유 탐험은 그대로다. */
export function QuestPanel() {
  const isOpen = usePanelStore((state) => state.openPanel === 'quests');
  const closePanel = usePanelStore((state) => state.closePanel);
  const board = useQuestStore((state) => state.board);
  const refreshDay = useQuestStore((state) => state.refreshDay);
  const accept = useQuestStore((state) => state.accept);
  const abandon = useQuestStore((state) => state.abandon);

  useEffect(() => {
    if (isOpen) {
      refreshDay();
    }
  }, [isOpen, refreshDay]);

  if (!isOpen) {
    return null;
  }
  return (
    <section className="side-panel panel" aria-label="오늘의 퀘스트">
      <header className="side-panel__header">
        <h2>📜 오늘의 퀘스트</h2>
        <button type="button" className="icon-button" onClick={closePanel} aria-label="닫기">
          ✕
        </button>
      </header>
      <p className="side-panel__empty">
        하고 싶은 것만 골라 수락하세요. 퀘스트 없이 자유롭게 돌아다녀도 돼요.
      </p>
      <ul className="notebook-list">
        {(Object.keys(board) as QuestId[]).map((id) => {
          const template = QUESTS[id];
          const quest = board[id]!;
          return (
            <li key={id} className="notebook-item notebook-item--column quest-item">
              <span className="notebook-item__meta">
                {KIND_LABELS[template.kind]}
                {quest.status !== 'OFFERED' && ` · ${quest.progress}/${template.goal}`}
              </span>
              <strong>
                {quest.status === 'COMPLETED' && '✅ '}
                {template.title}
              </strong>
              <span>{template.guide}</span>
              {quest.status === 'OFFERED' && (
                <button type="button" className="primary-button" onClick={() => accept(id)}>
                  수락하기
                </button>
              )}
              {quest.status === 'ACCEPTED' && (
                <button type="button" className="text-button" onClick={() => abandon(id)}>
                  그만두기
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
