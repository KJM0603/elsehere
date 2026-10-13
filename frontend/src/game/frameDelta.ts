/**
 * 탭을 오갔을 때처럼 프레임 간격이 길어지면 한 번에 크게 움직여 벽을 뚫거나 차가 순간 이동한다.
 * 이동 계산에는 간격을 이 값(초)까지만 쓴다.
 */
const MAX_FRAME_DELTA = 0.1;

export function clampFrameDelta(delta: number): number {
  return Math.min(delta, MAX_FRAME_DELTA);
}
