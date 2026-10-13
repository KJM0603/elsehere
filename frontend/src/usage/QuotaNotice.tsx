import { usePanelStore, type LearningPanel } from '../ui/panelStore';
import { useUsageStore } from './usageStore';

/**
 * AI 기능을 쓰려다 사용량 때문에 막혔을 때의 안내(REQ-29·30). 마을과 학습 기록은
 * 그대로이며, AI 없이 할 수 있는 활동으로 바로 이어갈 수 있게 한다.
 */
export function QuotaNotice() {
  const isOpen = useUsageStore((state) => state.isNoticeOpen);
  const resumeAt = useUsageStore((state) => state.usage.resumeAt);
  const closeNotice = useUsageStore((state) => state.closeNotice);
  const togglePanel = usePanelStore((state) => state.togglePanel);

  if (!isOpen) {
    return null;
  }
  const openLearningPanel = (panel: LearningPanel) => {
    closeNotice();
    togglePanel(panel);
  };

  return (
    <section className="quota-notice panel" role="alertdialog" aria-label="AI 사용량 소진 안내">
      <h2>AI 사용량을 모두 사용했어요</h2>
      <p>
        NPC와의 새 AI 대화는 잠시 쉬어야 해요. 마을 탐험, 사물 학습, 단어장·복습과 지난 기록은 계속
        이용할 수 있어요.
      </p>
      {/* 정책상 재개 시각이 정해진 경우에만 알려 주고, 임의 날짜를 약속하지 않는다. */}
      {resumeAt && <p>다시 사용할 수 있는 시각: {new Date(resumeAt).toLocaleString()}</p>}
      <div className="quota-notice__actions">
        <button type="button" className="primary-button" onClick={closeNotice}>
          탐험 계속
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={() => openLearningPanel('vocabulary')}
        >
          📒 단어장
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={() => openLearningPanel('review')}
        >
          📝 복습
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={() => openLearningPanel('history')}
        >
          🗂 지난 피드백
        </button>
      </div>
    </section>
  );
}
