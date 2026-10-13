import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useConversationStore } from './conversationStore';

const LAST_HINT_STAGE = 3;

/** 텍스트로 말하기(REQ-12 텍스트 대체 입력)와 힌트 요청 */
export function LearnerInput() {
  const [draft, setDraft] = useState('');
  const status = useConversationStore((state) => state.status);
  const hintStage = useConversationStore((state) => state.hintStage);
  const submitLearnerText = useConversationStore((state) => state.submitLearnerText);
  const showNextHint = useConversationStore((state) => state.showNextHint);
  const isProcessing = status === 'AI_PROCESSING';

  const send = () => {
    if (!draft.trim() || isProcessing) {
      return;
    }
    void submitLearnerText(draft);
    setDraft('');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 입력 중 키가 이동·상호작용 단축키로 전달되지 않게 막는다. ESC는 대화 종료에 쓴다.
    if (event.key !== 'Escape') {
      event.stopPropagation();
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  return (
    <form className="learner-input" onSubmit={handleSubmit}>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="영어로 말해 보세요. 한국어를 섞어도 괜찮아요."
        rows={2}
        aria-label="NPC에게 할 말"
      />
      <div className="learner-input__actions">
        <button
          type="button"
          className="secondary-button"
          onClick={() => void showNextHint()}
          disabled={hintStage === LAST_HINT_STAGE}
        >
          도움 받기 {hintStage}/{LAST_HINT_STAGE}
        </button>
        <button type="submit" className="primary-button" disabled={isProcessing || !draft.trim()}>
          보내기
        </button>
      </div>
    </form>
  );
}
