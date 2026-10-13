import { speakEnglish } from '../speech/speakEnglish';
import { usePanelStore } from '../ui/panelStore';
import { AUTO_HIDE_RECALL_COUNT, isAutoCardHidden } from './recall';
import { useVocabularyStore, type ExpressionSource } from './vocabularyStore';

const SOURCE_LABELS: Record<ExpressionSource, string> = {
  object: '사물',
  npc: 'NPC 대사',
  feedback: '피드백',
};

/** 저장한 단어·표현 목록(REQ-16)과 자동 카드 숨김 상태(REQ-18) */
export function VocabularyNotebook() {
  const isOpen = usePanelStore((state) => state.openPanel === 'vocabulary');
  const closePanel = usePanelStore((state) => state.closePanel);
  const savedExpressions = useVocabularyStore((state) => state.savedExpressions);
  const recallProgress = useVocabularyStore((state) => state.recallProgress);
  const removeExpression = useVocabularyStore((state) => state.removeExpression);
  const resetRecallProgress = useVocabularyStore((state) => state.resetRecallProgress);

  if (!isOpen) {
    return null;
  }
  return (
    <section className="side-panel panel" aria-label="단어장">
      <header className="side-panel__header">
        <h2>📒 단어장</h2>
        <button type="button" className="icon-button" onClick={closePanel} aria-label="닫기">
          ✕
        </button>
      </header>
      {savedExpressions.length === 0 ? (
        <p className="side-panel__empty">
          사물 카드를 클릭해 단어를 저장하거나, 대화 중 마음에 드는 표현을 저장해 보세요.
        </p>
      ) : (
        <ul className="notebook-list">
          {savedExpressions.map((expression) => {
            const progress = expression.vocabularyId
              ? recallProgress[expression.vocabularyId]
              : undefined;
            return (
              <li key={expression.id} className="notebook-item">
                <div className="notebook-item__text">
                  <strong lang="en">{expression.english}</strong>
                  {expression.korean && <span>{expression.korean}</span>}
                  <span className="notebook-item__meta">
                    {SOURCE_LABELS[expression.source]}
                    {expression.vocabularyId &&
                      ` · 복습 정답 ${Math.min(progress?.recallSuccessCount ?? 0, AUTO_HIDE_RECALL_COUNT)}/${AUTO_HIDE_RECALL_COUNT}`}
                  </span>
                  {expression.vocabularyId && isAutoCardHidden(progress) && (
                    <span className="notebook-item__meta">
                      자동 카드 숨김 중(클릭하면 볼 수 있어요)
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          expression.vocabularyId && resetRecallProgress(expression.vocabularyId)
                        }
                      >
                        다시 켜기
                      </button>
                    </span>
                  )}
                </div>
                <div className="notebook-item__actions">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => speakEnglish(expression.english)}
                    aria-label={`${expression.english} 듣기`}
                  >
                    🔊
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => removeExpression(expression.id)}
                    aria-label={`${expression.english} 삭제`}
                  >
                    🗑
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
