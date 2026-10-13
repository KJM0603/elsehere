import { speakEnglish } from '../speech/speakEnglish';
import { useObjectFocusStore } from './objectFocusStore';
import { VOCABULARY } from './vocabulary';

export function VocabularyCard() {
  const focusedObject = useObjectFocusStore((state) => state.focusedObject);
  const clearFocus = useObjectFocusStore((state) => state.clearFocus);

  if (!focusedObject) {
    return null;
  }
  const entry = VOCABULARY[focusedObject.vocabularyId];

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
        {focusedObject.isPinned && (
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
    </section>
  );
}
