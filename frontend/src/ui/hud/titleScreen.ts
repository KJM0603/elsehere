import { uiLock } from '../../core/uiLock';
import { UI_LOCK_REASONS } from '../../game/constants';
import { progress } from '../../state/progress';
import { renderControls } from './controls';
import { el, hudButton, prefersReducedMotion } from './dom';
import { hasMeaningfulProgress, overallProgress } from './missionProgress';
import { confirmResetProgress } from './resetProgress';

const FADE_OUT_MS = 450;

export interface TitleScreen {
  /** 게임을 시작합니다. 이미 시작했다면 아무 일도 하지 않습니다. */
  start(): void;
}

/** returning: 이어하기로 시작했는지 여부입니다. */
type StartHandler = (returning: boolean) => void;

/**
 * 처음 화면입니다. 시작하기 전까지 uiLock 'title'을 잡고 있어 게임이 입력을 무시합니다.
 * Phaser 장면이 시작되기 전에 잠가야 하므로 mountHud에서 가장 먼저 동기적으로 호출합니다.
 */
export function mountTitleScreen(root: HTMLElement, onStart: StartHandler): TitleScreen {
  uiLock.acquire(UI_LOCK_REASONS.title);

  let started = false;
  let returning = hasMeaningfulProgress();

  const startLabel = el('span');
  const startButton = hudButton({ class: 'hud-btn hud-btn--primary hud-title__start' }, [startLabel], () => start());
  const summary = el('p', { class: 'hud-title__summary' });
  const resetButton = hudButton({ class: 'hud-linkbtn hud-title__reset' }, ['처음부터 다시'], () => {
    if (!confirmResetProgress()) return;
    returning = false;
    render();
    startButton.focus();
  });

  const card = el('div', { class: 'hud-panel hud-title__card' }, [
    el('h1', { class: 'hud-title__logo', lang: 'en', text: 'English Town' }),
    el('p', { class: 'hud-title__subtitle', text: '말하며 배우는 여행 영어' }),
    el('p', {
      class: 'hud-title__intro',
      text: '메이플 타운을 자유롭게 걸어 다니며 카페, 식당, 병원, 편의점에 들어가 보세요. 그곳 사람들과 영어로 대화하면서 미션을 하나씩 완료하면, 여행에서 바로 쓸 수 있는 표현이 내 단어장에 차곡차곡 쌓여요.',
    }),
    el('div', { class: 'hud-title__controls' }, [el('h2', { class: 'hud-section-title', text: '조작법' }), renderControls()]),
    summary,
    el('div', { class: 'hud-title__actions' }, [
      startButton,
      el('p', { class: 'hud-title__press', 'aria-hidden': 'true', text: '— Enter 키를 눌러도 시작해요 —' }),
      resetButton,
    ]),
    el('p', { class: 'hud-note hud-title__footnote', text: '🔊 소리를 켜면 원어민 발음을 들을 수 있어요. (Chrome 권장)' }),
  ]);

  const overlay = el('div', { class: 'hud hud-title', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'English Town 시작 화면' }, [
    renderScenery(),
    card,
  ]);
  root.append(overlay);

  function render(): void {
    startLabel.textContent = returning ? '이어하기' : '시작하기';
    resetButton.hidden = !returning;
    if (returning) {
      const { done, total } = overallProgress();
      summary.textContent = `지난 기록 · 미션 목표 ${done}/${total} · 모은 표현 ${progress.getVocab().length}개`;
    }
    summary.hidden = !returning;
  }

  function start(): void {
    if (started) return;
    started = true;
    uiLock.release(UI_LOCK_REASONS.title);

    overlay.inert = true;
    if (document.activeElement instanceof HTMLElement && overlay.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    overlay.classList.add('is-leaving');
    window.setTimeout(() => overlay.remove(), prefersReducedMotion() ? 0 : FADE_OUT_MS);
    onStart(returning);
  }

  render();
  startButton.focus();
  return { start };
}

/** 그림 파일 없이 CSS 도형만으로 만든 하늘, 구름, 마을 풍경입니다. */
function renderScenery(): HTMLElement {
  const houses = [
    { body: '#f2c46d', roof: '#c25a22', height: 48 },
    { body: '#9fd3c7', roof: '#2f6f73', height: 64 },
    { body: '#f4a6a6', roof: '#a8324a', height: 40 },
    { body: '#c9b8f0', roof: '#5b4a9b', height: 56 },
    { body: '#f7e3a1', roof: '#8a5a2b', height: 44 },
  ];
  return el('div', { class: 'hud-title__scenery', 'aria-hidden': 'true' }, [
    el('div', { class: 'title-sun' }),
    el('div', { class: 'title-star', style: 'left: 12%; top: 10%' }),
    el('div', { class: 'title-star', style: 'left: 78%; top: 6%; animation-delay: 0.6s' }),
    el('div', { class: 'title-star', style: 'left: 64%; top: 18%; animation-delay: 1.2s' }),
    el('div', { class: 'title-cloud', style: 'top: 14%; animation-duration: 48s' }),
    el('div', { class: 'title-cloud title-cloud--small', style: 'top: 30%; animation-duration: 64s; animation-delay: -30s' }),
    el(
      'div',
      { class: 'title-town' },
      houses.map(({ body, roof, height }) =>
        el('div', { class: 'title-house', style: `--house: ${body}; --roof: ${roof}; height: ${height}px` }),
      ),
    ),
    el('div', { class: 'title-ground' }),
  ]);
}
