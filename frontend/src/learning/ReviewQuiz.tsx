import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { usePanelStore } from '../ui/panelStore';
import { AUTO_HIDE_RECALL_COUNT, isCorrectRecall } from './recall';
import { VOCABULARY, type VocabularyId } from './vocabulary';
import { useVocabularyStore } from './vocabularyStore';

interface AnswerResult {
  isCorrect: boolean;
  answer: string;
}

function maskWord(sentence: string, word: string): string {
  return sentence.replace(new RegExp(word, 'i'), '_____');
}

/** 저장한 사물 단어의 회상 복습(REQ-17). 한국어 뜻을 보고 영어를 떠올려 입력한다. */
export function ReviewQuiz() {
  const isOpen = usePanelStore((state) => state.openPanel === 'review');
  const closePanel = usePanelStore((state) => state.closePanel);
  const savedExpressions = useVocabularyStore((state) => state.savedExpressions);
  const recallProgress = useVocabularyStore((state) => state.recallProgress);
  const recordRecallAttempt = useVocabularyStore((state) => state.recordRecallAttempt);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<AnswerResult | null>(null);

  if (!isOpen) {
    return null;
  }

  const quizWords: VocabularyId[] = [];
  for (const expression of savedExpressions) {
    if (expression.vocabularyId) {
      quizWords.push(expression.vocabularyId);
    }
  }
  const currentWord = quizWords.length > 0 ? quizWords[questionIndex % quizWords.length] : null;

  const submitAnswer = (event: FormEvent) => {
    event.preventDefault();
    if (!currentWord || result || !answer.trim()) {
      return;
    }
    const isCorrect = isCorrectRecall(answer, VOCABULARY[currentWord].english);
    recordRecallAttempt(currentWord, isCorrect);
    setResult({ isCorrect, answer });
  };

  const goToNextQuestion = () => {
    setQuestionIndex((index) => index + 1);
    setAnswer('');
    setResult(null);
  };

  const stopGameKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    // 답을 입력하는 동안 WASD·단축키가 게임으로 전달되지 않게 한다.
    if (event.key !== 'Escape') {
      event.stopPropagation();
    }
  };

  return (
    <section className="side-panel panel" aria-label="복습">
      <header className="side-panel__header">
        <h2>📝 회상 복습</h2>
        <button type="button" className="icon-button" onClick={closePanel} aria-label="닫기">
          ✕
        </button>
      </header>
      {!currentWord ? (
        <p className="side-panel__empty">
          사물 단어를 단어장에 저장하면 복습 문제가 생겨요. 같은 단어를 {AUTO_HIDE_RECALL_COUNT}번
          맞히면 탐험 중 자동 카드가 숨겨져요.
        </p>
      ) : (
        <form className="review-quiz" onSubmit={submitAnswer}>
          <p className="review-quiz__meaning">{VOCABULARY[currentWord].korean}</p>
          <p className="review-quiz__example" lang="en">
            {maskWord(VOCABULARY[currentWord].example, VOCABULARY[currentWord].english)}
          </p>
          <input
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            onKeyDown={stopGameKeys}
            placeholder="영어로 입력하세요"
            aria-label="정답 입력"
            disabled={result !== null}
            lang="en"
          />
          {result ? (
            <div
              className={
                result.isCorrect ? 'review-quiz__result--correct' : 'review-quiz__result--wrong'
              }
              role="status"
            >
              {result.isCorrect
                ? '정답이에요! '
                : `아쉬워요. 정답은 “${VOCABULARY[currentWord].english}” `}
              (정답{' '}
              {Math.min(
                recallProgress[currentWord]?.recallSuccessCount ?? 0,
                AUTO_HIDE_RECALL_COUNT,
              )}
              /{AUTO_HIDE_RECALL_COUNT})
              <button type="button" className="primary-button" onClick={goToNextQuestion}>
                다음 문제
              </button>
            </div>
          ) : (
            <button type="submit" className="primary-button" disabled={!answer.trim()}>
              확인
            </button>
          )}
        </form>
      )}
    </section>
  );
}
