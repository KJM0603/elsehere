import { create } from 'zustand';
import { getUsageSnapshot, setRemainingForDemo, type UsageSnapshot } from './mockUsageServer';

interface UsageState {
  /** 서버가 알려 준 마지막 사용량 상태(API-13). 최종 승인은 항상 서버가 한다. */
  usage: UsageSnapshot;
  /** AI 기능을 쓰려다 막혔을 때 띄우는 안내 */
  isNoticeOpen: boolean;
  refreshUsage: () => void;
  openNotice: () => void;
  closeNotice: () => void;
  setRemainingForDemo: (remaining: number) => void;
}

export const useUsageStore = create<UsageState>((set) => ({
  usage: getUsageSnapshot(),
  isNoticeOpen: false,
  refreshUsage: () => set({ usage: getUsageSnapshot() }),
  openNotice: () => set({ isNoticeOpen: true }),
  closeNotice: () => set({ isNoticeOpen: false }),
  setRemainingForDemo: (remaining) => {
    setRemainingForDemo(remaining);
    set({ usage: getUsageSnapshot() });
  },
}));

export function isAiExhausted(): boolean {
  return useUsageStore.getState().usage.accessStatus === 'AI_EXHAUSTED';
}
