import { speakEnglish } from '../speech/speakEnglish';
import { useObjectFocusStore } from './objectFocusStore';
import { AUTO_HIDE_RECALL_COUNT } from './recall';
import { VOCABULARY } from './vocabulary';
import { isExpressionSaved, useVocabularyStore } from './vocabularyStore';

export function VocabularyCard() {
  const focusedObject = useObjectFocusStore((state) => state.focusedObject);
  const clearFocus = useObjectFocusStore((state) => state.clearFocus);
  const savedExpressions = useVocabularyStore((state) => state.savedExpressions);
  const recallProgress = useVocabularyStore((state) => state.recallProgress);
  const saveObjectWord = useVocabularyStore((state) => state.saveObjectWord);

  if (!focusedObject) {
    return null;
  }
  const { vocabularyId, isPinned } = focusedObject;
  const entry = VOCABULARY[vocabularyId];
  const isSaved = isExpressionSaved(savedExpressions, entry.english);
  const recallSuccessCount = recallProgress[vocabularyId]?.recallSuccessCount ?? 0;

  return (
    <section className="vocabulary-card panel" aria-label={`${entry.english} 단어 카드`}>
      <header className="vocabulary-card__header">
        <h2 lang="en">{entry.english}</h2>
        <button
          type="button"
          className="icon-button"
          onClick={() => speakEnglish(entry.english)}
          aria-label="발음 듣기"
        >
          🔊
        </button>
        {isPinned && (
          <button type="button" className="icon-button" onClick={clearFocus} aria-label="닫기">
            ✕
          </button>
        )}
      </header>
      <p className="vocabulary-card__pronunciation">{entry.pronunciation}</p>
      <p className="vocabulary-card__meaning">{entry.korean}</p>
      <p className="vocabulary-card__example" lang="en">
        {entry.example}
        <button
          type="button"
          className="icon-button icon-button--small"
          onClick={() => speakEnglish(entry.example)}
          aria-label="예문 듣기"
        >
          🔊
        </button>
      </p>
      <p className="vocabulary-card__example-korean">{entry.exampleKorean}</p>
      <footer className="vocabulary-card__footer">
        <span>
          복습 정답 {Math.min(recallSuccessCount, AUTO_HIDE_RECALL_COUNT)}/{AUTO_HIDE_RECALL_COUNT}
        </span>
        {isPinned ? (
          <button
            type="button"
            className="secondary-button"
            onClick={() => saveObjectWord(vocabularyId)}
            disabled={isSaved}
          >
            {isSaved ? '★ 단어장에 있음' : '☆ 단어장에 저장'}
          </button>
        ) : (
          <span>클릭하면 카드를 고정하고 저장할 수 있어요</span>
        )}
      </footer>
    </section>
  );
}
