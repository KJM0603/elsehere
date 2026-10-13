import { create } from 'zustand';

export type LearningPanel = 'vocabulary' | 'review';

interface PanelState {
  openPanel: LearningPanel | null;
  togglePanel: (panel: LearningPanel) => void;
  closePanel: () => void;
}

export const usePanelStore = create<PanelState>((set) => ({
  openPanel: null,
  togglePanel: (panel) => set((state) => ({ openPanel: state.openPanel === panel ? null : panel })),
  closePanel: () => set({ openPanel: null }),
}));
