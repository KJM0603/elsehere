import { progress } from '../../state/progress';

const RESET_CONFIRM_MESSAGE = '지금까지의 미션 진행과 단어장이 모두 지워져요. 처음부터 다시 시작할까요?';

/** 확인 창을 띄운 뒤 진행 상황을 지웁니다. 지웠으면 true를 돌려줍니다. */
export function confirmResetProgress(): boolean {
  if (!window.confirm(RESET_CONFIRM_MESSAGE)) return false;
  progress.reset();
  return true;
}
