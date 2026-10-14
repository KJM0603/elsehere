import { useEffect, useRef, useState } from 'react';
import { SaveExpressionButton } from '../learning/SaveExpressionButton';
import { speakEnglish } from '../speech/speakEnglish';
import { useConversationStore } from './conversationStore';
import { endDialogue } from './endDialogue';
import { GlossedText } from './GlossedText';

export function MessageList({ npcName }: { npcName: string }) {
  const turns = useConversationStore((state) => state.turns);
  const status = useConversationStore((state) => state.status);
  const errorMessage = useConversationStore((state) => state.errorMessage);
  const retryLastTurn = useConversationStore((state) => state.retryLastTurn);
  const [translatedTurnIds, setTranslatedTurnIds] = useState<ReadonlySet<number>>(new Set());
  const listRef = useRef<HTMLOListElement>(null);

  // scrollIntoView는 화면 전체까지 밀어 올리므로 목록 안에서만 맨 아래로 내린다.
  useEffect(() => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [turns.length, status]);

  const toggleTranslation = (turnId: number) => {
    setTranslatedTurnIds((current) => {
      const next = new Set(current);
      if (next.has(turnId)) {
        next.delete(turnId);
      } else {
        next.add(turnId);
      }
      return next;
    });
  };

  return (
    <ol ref={listRef} className="message-list" aria-live="polite">
      {turns.map((turn) =>
        turn.speaker === 'npc' ? (
          <li key={turn.id} className="message message--npc">
            <p lang="en">
              <GlossedText text={turn.text} glossary={turn.glossary} />
            </p>
            {translatedTurnIds.has(turn.id) && <p className="message__korean">{turn.korean}</p>}
            <div className="message__actions">
              <button type="button" className="text-button" onClick={() => speakEnglish(turn.text)}>
                🔊 다시 듣기
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => toggleTranslation(turn.id)}
              >
                {translatedTurnIds.has(turn.id) ? '뜻 숨기기' : '한국어 뜻'}
              </button>
              <SaveExpressionButton english={turn.text} korean={turn.korean ?? null} source="npc" />
            </div>
          </li>
        ) : (
          <li key={turn.id} className="message message--learner">
            <p>{turn.text}</p>
            {turn.suggestion && (
              <p className="message__suggestion">
                💡 영어로는 이렇게 말할 수 있어요: <span lang="en">{turn.suggestion}</span>
                <SaveExpressionButton english={turn.suggestion} korean={null} source="feedback" />
              </p>
            )}
          </li>
        ),
      )}
      {status === 'AI_PROCESSING' && (
        <li className="message message--npc message--pending">{npcName}가 대답을 생각하는 중…</li>
      )}
      {status === 'QUOTA_EXHAUSTED' && (
        <li className="message message--quota" role="alert">
          {errorMessage} 대화를 끝내면 마을 탐험·단어장·복습을 계속할 수 있어요.
          <button type="button" className="text-button" onClick={() => void endDialogue()}>
            대화 끝내기
          </button>
        </li>
      )}
      {status === 'ERROR_RECOVERABLE' && (
        <li className="message message--error" role="alert">
          {errorMessage}
          <button type="button" className="text-button" onClick={retryLastTurn}>
            다시 시도
          </button>
        </li>
      )}
    </ol>
  );
}
