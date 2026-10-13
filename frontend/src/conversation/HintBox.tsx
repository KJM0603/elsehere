import { useConversationStore } from './conversationStore';

/** 사용자가 요청할 때만 단계별로 펼치는 힌트(REQ-11). 정답을 강요하지 않는다. */
export function HintBox() {
  const hint = useConversationStore((state) => state.hint);
  const hintStage = useConversationStore((state) => state.hintStage);

  if (!hint || hintStage === 0) {
    return null;
  }
  return (
    <div className="hint-box" aria-live="polite">
      <div className="hint-box__keywords">
        <span className="hint-box__label">키워드</span>
        {hint.keywords.map((keyword) => (
          <span key={keyword} className="chip" lang="en">
            {keyword}
          </span>
        ))}
      </div>
      {hintStage >= 2 && (
        <p>
          <span className="hint-box__label">문장 시작</span> <span lang="en">{hint.starter}</span>
        </p>
      )}
      {hintStage >= 3 && (
        <p>
          <span className="hint-box__label">예문</span> <span lang="en">{hint.example}</span>
        </p>
      )}
    </div>
  );
}
