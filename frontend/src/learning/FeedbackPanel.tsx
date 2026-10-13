import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { NPC_PROFILES } from '../npc/npcProfiles';
import { speakEnglish } from '../speech/speakEnglish';
import { useFeedbackStore } from './feedbackStore';
import { SaveExpressionButton } from './SaveExpressionButton';

/** 대화 직후 짧은 피드백(REQ-13). 부담 없이 바로 닫고 탐험으로 돌아갈 수 있다. */
export function FeedbackPanel() {
  const phase = useGameStore((state) => state.phase);
  const closeFeedback = useGameStore((state) => state.closeFeedback);
  const report = useFeedbackStore((state) => state.currentReport);
  const isGenerating = useFeedbackStore((state) => state.isGenerating);
  const unavailableMessage = useFeedbackStore((state) => state.unavailableMessage);
  const closeReport = useFeedbackStore((state) => state.closeReport);
  const isOpen = phase === 'FEEDBACK_OPTIONAL';

  const close = () => {
    closeReport();
    closeFeedback();
  };

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' || event.code === 'KeyF') {
        useFeedbackStore.getState().closeReport();
        useGameStore.getState().closeFeedback();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  return (
    <section className="feedback-panel panel" aria-label="대화 피드백" aria-live="polite">
      <header className="feedback-panel__header">
        <h2>대화 피드백{report && ` · ${NPC_PROFILES[report.npcId].name}`}</h2>
        <button type="button" className="primary-button" onClick={close}>
          닫고 탐험 계속 <kbd>F</kbd>
        </button>
      </header>
      {isGenerating && <p className="feedback-panel__pending">피드백을 정리하는 중…</p>}
      {unavailableMessage && <p className="feedback-panel__pending">{unavailableMessage}</p>}
      {report && (
        <dl className="feedback-panel__items">
          <div>
            <dt>💬 의사소통 결과</dt>
            <dd>{report.outcome}</dd>
          </div>
          <div>
            <dt>👍 잘한 점</dt>
            <dd>{report.strength}</dd>
          </div>
          {report.improvement && (
            <div>
              <dt>✏️ 이렇게 말해 보세요</dt>
              <dd>
                <span className="feedback-panel__original">{report.improvement.original}</span>
                {' → '}
                <strong lang="en">{report.improvement.better}</strong>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => report.improvement && speakEnglish(report.improvement.better)}
                >
                  🔊 모범 문장 듣기
                </button>
                <SaveExpressionButton
                  english={report.improvement.better}
                  korean={null}
                  source="feedback"
                />
                <p className="feedback-panel__reason">{report.improvement.reason}</p>
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
