import { NPC_PROFILES } from '../npc/npcProfiles';
import { usePanelStore } from '../ui/panelStore';
import { useFeedbackStore } from './feedbackStore';
import { SaveExpressionButton } from './SaveExpressionButton';

/** 이미 만들어진 피드백 다시 보기. AI를 새로 호출하지 않으므로 사용량과 상관없이 열린다. */
export function FeedbackHistory() {
  const isOpen = usePanelStore((state) => state.openPanel === 'history');
  const closePanel = usePanelStore((state) => state.closePanel);
  const savedReports = useFeedbackStore((state) => state.savedReports);

  if (!isOpen) {
    return null;
  }
  return (
    <section className="side-panel panel" aria-label="지난 피드백">
      <header className="side-panel__header">
        <h2>🗂 지난 피드백</h2>
        <button type="button" className="icon-button" onClick={closePanel} aria-label="닫기">
          ✕
        </button>
      </header>
      {savedReports.length === 0 ? (
        <p className="side-panel__empty">
          NPC와 대화를 마치면 여기에서 피드백을 다시 볼 수 있어요.
        </p>
      ) : (
        <ul className="notebook-list">
          {savedReports.map((report) => (
            <li key={report.id} className="notebook-item notebook-item--column">
              <span className="notebook-item__meta">
                {NPC_PROFILES[report.npcId].name} · {new Date(report.createdAt).toLocaleString()}
              </span>
              <span>{report.outcome}</span>
              {report.improvement && (
                <span>
                  ✏️ <strong lang="en">{report.improvement.better}</strong>
                  <SaveExpressionButton
                    english={report.improvement.better}
                    korean={null}
                    source="feedback"
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
