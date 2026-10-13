import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { FeedbackSummary } from '../conversation/mockFeedback';
import type { NpcId } from '../npc/npcProfiles';

export interface FeedbackReport extends FeedbackSummary {
  id: string;
  npcId: NpcId;
  createdAt: string;
}

const MAX_SAVED_REPORTS = 20;

interface FeedbackState {
  /** 지금 화면에 띄운 피드백. 생성 중이면 null이고 isGenerating이 true다. */
  currentReport: FeedbackReport | null;
  isGenerating: boolean;
  /** 다시 열람할 수 있도록 남기는 지난 피드백(최신순) */
  savedReports: FeedbackReport[];
  startGenerating: () => void;
  showReport: (report: FeedbackReport) => void;
  closeReport: () => void;
}

export const useFeedbackStore = create<FeedbackState>()(
  persist(
    (set) => ({
      currentReport: null,
      isGenerating: false,
      savedReports: [],
      startGenerating: () => set({ currentReport: null, isGenerating: true }),
      showReport: (report) =>
        set((state) => ({
          currentReport: report,
          isGenerating: false,
          savedReports: [report, ...state.savedReports].slice(0, MAX_SAVED_REPORTS),
        })),
      closeReport: () => set({ currentReport: null, isGenerating: false }),
    }),
    {
      name: 'a305-feedback-reports',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ savedReports: state.savedReports }),
    },
  ),
);
