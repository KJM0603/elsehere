import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  applyQuestEvent,
  dayKeyOf,
  offeredQuestIds,
  QUESTS,
  type QuestBoard,
  type QuestEvent,
  type QuestId,
} from './questCatalog';

/*
 * 오늘의 퀘스트 진행 상태. 프로토타입은 서버 저장이 없어 브라우저 저장소에 둔다.
 * 수락하지 않아도 자유 탐험은 그대로고, 포기·미완료에 벌점은 없다.
 */

function freshBoard(dayKey: string): QuestBoard {
  return Object.fromEntries(
    offeredQuestIds(dayKey).map((id) => [id, { status: 'OFFERED', progress: 0 }]),
  );
}

interface QuestState {
  dayKey: string;
  board: QuestBoard;
  /** 방금 완료되어 알림을 띄울 퀘스트 */
  justCompleted: QuestId | null;
  /** 날짜가 바뀌었으면 새 퀘스트를 내놓는다. */
  refreshDay: () => void;
  accept: (id: QuestId) => void;
  abandon: (id: QuestId) => void;
  record: (event: QuestEvent) => void;
  clearJustCompleted: () => void;
}

export const useQuestStore = create<QuestState>()(
  persist(
    (set, get) => ({
      dayKey: dayKeyOf(new Date()),
      board: freshBoard(dayKeyOf(new Date())),
      justCompleted: null,
      refreshDay: () => {
        const today = dayKeyOf(new Date());
        if (get().dayKey !== today) {
          set({ dayKey: today, board: freshBoard(today), justCompleted: null });
        }
      },
      accept: (id) =>
        set((state) =>
          state.board[id]?.status === 'OFFERED'
            ? { board: { ...state.board, [id]: { status: 'ACCEPTED', progress: 0 } } }
            : state,
        ),
      abandon: (id) =>
        set((state) =>
          state.board[id]?.status === 'ACCEPTED'
            ? { board: { ...state.board, [id]: { status: 'OFFERED', progress: 0 } } }
            : state,
        ),
      record: (event) => {
        get().refreshDay();
        const { board, completed } = applyQuestEvent(get().board, event);
        set({ board, justCompleted: completed[0] ?? get().justCompleted });
      },
      clearJustCompleted: () => set({ justCompleted: null }),
    }),
    {
      name: 'a305-daily-quests',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ dayKey: state.dayKey, board: state.board }),
    },
  ),
);

/** 수락했지만 아직 끝내지 않은 퀘스트가 찾아가라고 가리키는 NPC인지 */
export function isQuestTarget(board: QuestBoard, npcId: string): boolean {
  return (Object.entries(board) as [QuestId, { status: string }][]).some(
    ([id, quest]) => quest.status === 'ACCEPTED' && QUESTS[id].npcId === npcId,
  );
}
