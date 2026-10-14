import { speakEnglish } from '../speech/speakEnglish';
import { useConversationStore } from './conversationStore';

/**
 * NPC가 말할 때마다 자동으로 바뀌는 추천 단어·문장(REQ-11). 정답을 강요하지 않고,
 * 문장을 누르면 입력창에 넣어 고쳐 말하거나 그대로 보낼 수 있다.
 */
export function RecommendationBox() {
  const recommendation = useConversationStore((state) => state.recommendation);
  const status = useConversationStore((state) => state.status);
  const setDraftText = useConversationStore((state) => state.setDraftText);

  const isClosing = useConversationStore((state) => state.isClosing);

  // NPC가 대답을 만드는 동안에는 지난 질문의 추천을 감춰 헷갈리지 않게 한다.
  // 대화가 마무리되는 중이거나 AI가 추천을 주지 않았으면 빈 상자를 띄우지 않는다.
  const isEmpty = !recommendation?.words.length && !recommendation?.sentences.length;
  if (
    !recommendation ||
    isEmpty ||
    isClosing ||
    status === 'AI_PROCESSING' ||
    status === 'QUOTA_EXHAUSTED'
  ) {
    return null;
  }
  return (
    <div className="recommendation-box" aria-live="polite">
      <div className="recommendation-box__words">
        <span className="recommendation-box__label">추천 단어</span>
        {recommendation.words.map((word) => (
          <span key={word.english} className="chip" lang="en" title={word.korean}>
            {word.english} <span className="chip__meaning">{word.korean}</span>
          </span>
        ))}
      </div>
      <span className="recommendation-box__label">추천 문장</span>
      <ul className="recommendation-box__sentences">
        {recommendation.sentences.map((sentence) => (
          <li key={sentence.english}>
            <button
              type="button"
              className="recommendation-box__sentence"
              onClick={() => setDraftText(sentence.english)}
              title="입력창에 넣기"
            >
              <span lang="en">{sentence.english}</span>
              <span className="recommendation-box__meaning">{sentence.korean}</span>
            </button>
            <button
              type="button"
              className="icon-button icon-button--small"
              onClick={() => speakEnglish(sentence.english)}
              aria-label={`${sentence.english} 듣기`}
            >
              🔊
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
