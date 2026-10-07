/**
 * 대화창이나 단어장처럼 화면을 가리는 UI가 열려 있는지 관리합니다.
 * 잠겨 있는 동안 Phaser 장면은 플레이어 이동과 상호작용 입력을 무시해야 합니다.
 */
const activeReasons = new Set<string>();

export const uiLock = {
  acquire(reason: string): void {
    activeReasons.add(reason);
  },
  release(reason: string): void {
    activeReasons.delete(reason);
  },
  isLocked(): boolean {
    return activeReasons.size > 0;
  },
  has(reason: string): boolean {
    return activeReasons.has(reason);
  },
};
