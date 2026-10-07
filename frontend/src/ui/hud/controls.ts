import { el } from './dom';

/** 타이틀 화면과 도움말이 함께 쓰는 조작법 목록입니다. */
export function renderControls(): HTMLElement {
  return el('ul', { class: 'hud-keys' }, [
    keyRow([kbd('방향키'), ' / ', kbd('WASD')], '이동'),
    keyRow([kbd('Space')], '대화 / 계속'),
    keyRow([kbd('1'), ' ~ ', kbd('9')], '선택지 고르기'),
    keyRow([kbd('B')], '단어장'),
    keyRow([kbd('Esc')], '닫기'),
  ]);
}

function keyRow(keys: (HTMLElement | string)[], action: string): HTMLElement {
  return el('li', { class: 'hud-keys__row' }, [
    el('span', { class: 'hud-keys__keys' }, keys),
    el('span', { class: 'hud-keys__action', text: action }),
  ]);
}

function kbd(label: string): HTMLElement {
  return el('kbd', { class: 'hud-kbd', text: label });
}
