import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { useVocabularyStore } from '../learning/vocabularyStore';
import { useAmbientGreetingStore } from '../npc/ambientGreetingStore';
import { QUESTS, type QuestId } from './questCatalog';
import { useQuestStore } from './questStore';

const COMPLETION_NOTICE_MS = 4000;

function countObjectWords(state: ReturnType<typeof useVocabularyStore.getState>): number {
  return state.savedExpressions.filter((expression) => expression.source === 'object').length;
}

function countRecallSuccesses(state: ReturnType<typeof useVocabularyStore.getState>): number {
  return Object.values(state.recallProgress).reduce(
    (sum, progress) => sum + (progress?.recallSuccessCount ?? 0),
    0,
  );
}

/** 단어장 저장·회상 정답을 학습형 퀘스트 사건으로 넘긴다. */
function useLearningQuestEvents() {
  useEffect(
    () =>
      useVocabularyStore.subscribe((state, previous) => {
        const { record } = useQuestStore.getState();
        if (countObjectWords(state) > countObjectWords(previous)) {
          record({ type: 'OBJECT_WORD_SAVED' });
        }
        if (countRecallSuccesses(state) > countRecallSuccesses(previous)) {
          record({ type: 'RECALL_CORRECT' });
        }
      }),
    [],
  );
}

/** 진행 중인 퀘스트 목록과 완료 알림. 탐험 중에만 보인다. */
export function QuestTracker() {
  useLearningQuestEvents();
  const isExploring = useGameStore((state) => state.phase === 'EXPLORE');
  // 행인이 말을 건 동안에는 말풍선 선택지를 가리지 않도록 잠시 숨긴다.
  const isBeingGreeted = useAmbientGreetingStore((state) => state.greetingNpcId !== null);
  const board = useQuestStore((state) => state.board);
  const justCompleted = useQuestStore((state) => state.justCompleted);
  const clearJustCompleted = useQuestStore((state) => state.clearJustCompleted);

  useEffect(() => {
    if (!justCompleted) {
      return;
    }
    const timer = window.setTimeout(clearJustCompleted, COMPLETION_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [justCompleted, clearJustCompleted]);

  const active = (Object.keys(board) as QuestId[]).filter((id) => board[id]?.status === 'ACCEPTED');

  return (
    <>
      {justCompleted && (
        <p className="quest-complete panel" role="status">
          🎉 퀘스트 완료: <strong>{QUESTS[justCompleted].title}</strong>
        </p>
      )}
      {isExploring && !isBeingGreeted && active.length > 0 && (
        <aside className="quest-tracker panel" aria-label="진행 중인 퀘스트">
          {active.map((id) => (
            <p key={id}>
              <strong>
                {QUESTS[id].title} {board[id]!.progress}/{QUESTS[id].goal}
              </strong>
              <span>{QUESTS[id].guide}</span>
            </p>
          ))}
        </aside>
      )}
    </>
  );
}
