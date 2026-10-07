import { UI_LOCK_REASONS } from '../../game/constants';
import { renderControls } from './controls';
import { el } from './dom';
import type { ModalView } from './modalHost';

/** 조작법과 학습 방법을 설명하는 도움말 모달입니다. 내용은 고정입니다. */
export function createHelpModal(): ModalView {
  const body = el('div', { class: 'hud-help' }, [
    section('🎮 조작법', [renderControls()]),
    section('🎯 미션', [
      el('p', { text: '장소마다 미션이 있어요. 왼쪽 위 미션 목록에서 지금 할 일과 전체 진행 상황을 확인할 수 있어요.' }),
      el('p', { text: '건물 문으로 가면 안으로 들어갈 수 있고, 실내의 출구 매트를 밟으면 마을로 돌아와요.' }),
    ]),
    section('💬 대화와 피드백', [
      el('p', { text: '사람 가까이에서 Space를 누르면 대화가 시작돼요. 상황에 맞는 영어 문장을 골라 보세요.' }),
      el('ul', { class: 'hud-legend' }, [
        legendItem('best', '초록', '자연스럽고 상황에 딱 맞는 표현이에요.'),
        legendItem('ok', '노랑', '뜻은 통하지만 더 좋은 표현이 있어요.'),
        legendItem('wrong', '빨강', '상황에 맞지 않아요. 다시 골라 보세요.'),
      ]),
      el('p', { text: '직접 입력 칸이 보이면 영어로 자유롭게 써 볼 수도 있어요. 핵심 단어가 들어 있으면 통과해요.' }),
    ]),
    section('⭐ 별점', [
      el('p', {
        text: '대화를 마치면 답변에 따라 별을 1~3개 받아요. 처음부터 자연스러운 표현을 고를수록 별이 많아져요. 언제든 다시 대화해서 기록을 높일 수 있어요.',
      }),
    ]),
    section('📖 단어장', [
      el('p', { text: '대화 중에 새로 나온 표현은 자동으로 단어장에 모여요. B 키나 오른쪽 위 버튼으로 열 수 있어요.' }),
    ]),
    section('🔊 음성 기능', [
      el('p', {
        text: '영어 읽어 주기는 브라우저에 내장된 음성 기능을 사용해요. 브라우저마다 목소리와 지원 여부가 달라서 Chrome을 권장해요. 소리가 나지 않으면 기기 음량과 설정의 "대사 자동 읽기"를 확인해 주세요.',
      }),
    ]),
  ]);

  return {
    id: 'help',
    lockReason: UI_LOCK_REASONS.help,
    icon: '❓',
    title: '도움말',
    body,
  };
}

function section(title: string, children: HTMLElement[]): HTMLElement {
  return el('section', { class: 'hud-help__section' }, [el('h3', { class: 'hud-section-title', text: title }), ...children]);
}

function legendItem(quality: 'best' | 'ok' | 'wrong', color: string, meaning: string): HTMLElement {
  return el('li', { class: `hud-legend__item hud-legend__item--${quality}` }, [
    el('span', { class: 'hud-legend__swatch', 'aria-hidden': 'true' }),
    el('strong', { text: color }),
    el('span', { text: meaning }),
  ]);
}
