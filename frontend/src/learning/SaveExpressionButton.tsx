import { isExpressionSaved, useVocabularyStore, type ExpressionSource } from './vocabularyStore';

interface SaveExpressionButtonProps {
  english: string;
  korean: string | null;
  source: ExpressionSource;
}

/** NPC 대사·피드백 표현을 단어장에 저장하는 버튼(REQ-16). 같은 표현은 한 번만 저장된다. */
export function SaveExpressionButton({ english, korean, source }: SaveExpressionButtonProps) {
  const isSaved = useVocabularyStore((state) => isExpressionSaved(state.savedExpressions, english));
  const saveSentence = useVocabularyStore((state) => state.saveSentence);

  return (
    <button
      type="button"
      className="text-button"
      onClick={() => saveSentence(english, korean, source)}
      disabled={isSaved}
    >
      {isSaved ? '✓ 저장됨' : '＋ 표현 저장'}
    </button>
  );
}
