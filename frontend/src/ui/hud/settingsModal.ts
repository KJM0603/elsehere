import { gameEvents } from '../../core/events';
import { speech } from '../../core/speech';
import { settings } from '../../state/settings';
import type { Settings } from '../../state/settings';
import { button, el, guardInputKeys } from './dom';
import type { ModalView } from './modalHost';
import { confirmResetProgress } from './resetProgress';

/** UI_LOCK_REASONS에는 설정 항목이 없어 HUD에서 따로 정합니다. */
const SETTINGS_LOCK_REASON = 'settings';

const RATE_MIN = 0.6;
const RATE_MAX = 1.2;
const SAMPLE_SENTENCE = "Hi! Can I get an iced latte, please?";

type BooleanSetting = 'showKorean' | 'autoSpeak';

/** 설정 모달입니다. 값은 settings 스토어에 바로 저장됩니다. */
export function createSettingsModal(requestClose: () => void): ModalView {
  const speechSupported = speech.isSupported();

  const koreanToggle = createSwitch('showKorean', '한국어 번역 보기', '대사와 선택지 아래에 한국어 번역을 함께 보여줘요.', requestClose);
  const speakToggle = createSwitch('autoSpeak', '대사 자동 읽기', 'NPC가 말할 때 영어 문장을 소리 내어 읽어 줘요.', requestClose);
  speakToggle.input.disabled = !speechSupported;

  const rateValue = el('output', { class: 'hud-setting__value', for: 'hud-speech-rate' });
  const rateInput = el('input', {
    type: 'range',
    id: 'hud-speech-rate',
    class: 'hud-range',
    min: RATE_MIN,
    max: RATE_MAX,
    step: 0.1,
    disabled: !speechSupported,
  });
  guardInputKeys(rateInput, requestClose);
  rateInput.addEventListener('input', () => {
    settings.update({ speechRate: clampRate(Number(rateInput.value)) });
  });

  const sampleButton = button(
    { class: 'hud-btn hud-btn--small', disabled: !speechSupported },
    [el('span', { 'aria-hidden': 'true', text: '🔊 ' }), '들어보기'],
    () => speech.speak(SAMPLE_SENTENCE),
  );

  const resetButton = button({ class: 'hud-btn hud-btn--danger' }, ['진행 초기화'], () => {
    if (!confirmResetProgress()) return;
    gameEvents.emit('ui:toast', { message: '진행 상황을 초기화했어요. 처음부터 다시 시작해요!' });
  });

  const body = el('div', { class: 'hud-settings' }, [
    el('section', { class: 'hud-setting-group', 'aria-label': '대화' }, [
      el('h3', { class: 'hud-section-title', text: '대화' }),
      koreanToggle.element,
      speakToggle.element,
      !speechSupported &&
        el('p', { class: 'hud-note hud-note--warn', text: '이 브라우저는 음성 읽기를 지원하지 않아요. Chrome이나 Edge를 권장해요.' }),
    ]),
    el('section', { class: 'hud-setting-group', 'aria-label': '읽기 속도' }, [
      el('div', { class: 'hud-setting__row' }, [
        el('label', { class: 'hud-setting__label', for: 'hud-speech-rate', text: '읽기 속도' }),
        rateValue,
      ]),
      rateInput,
      el('div', { class: 'hud-setting__row' }, [
        el('span', { class: 'hud-note', text: '느리게' }),
        sampleButton,
        el('span', { class: 'hud-note', text: '빠르게' }),
      ]),
    ]),
    el('section', { class: 'hud-setting-group hud-danger-zone', 'aria-label': '진행 초기화' }, [
      el('h3', { class: 'hud-section-title', text: '진행 상황' }),
      el('p', { class: 'hud-note', text: '완료한 미션, 단어장, 방문 기록을 모두 지워요. 되돌릴 수 없어요.' }),
      resetButton,
    ]),
  ]);

  function sync(): void {
    const current = settings.get();
    koreanToggle.input.checked = current.showKorean;
    speakToggle.input.checked = speechSupported && current.autoSpeak;
    const rate = clampRate(current.speechRate);
    rateInput.value = String(rate);
    rateValue.textContent = `${rate.toFixed(1)}x`;
  }

  // 다른 곳(대화창 등)에서 설정을 바꿔도 화면을 맞춥니다.
  gameEvents.on('settings:changed', sync);

  return {
    id: 'settings',
    lockReason: SETTINGS_LOCK_REASON,
    icon: '⚙️',
    title: '설정',
    body,
    onOpen: sync,
  };
}

function createSwitch(
  key: BooleanSetting,
  label: string,
  description: string,
  requestClose: () => void,
): { element: HTMLElement; input: HTMLInputElement } {
  const input = el('input', { type: 'checkbox', role: 'switch', class: 'hud-switch__input' });
  guardInputKeys(input, requestClose);
  input.addEventListener('change', () => {
    const patch: Partial<Settings> = { [key]: input.checked };
    settings.update(patch);
  });

  const element = el('label', { class: 'hud-switch' }, [
    input,
    el('span', { class: 'hud-switch__track', 'aria-hidden': 'true' }),
    el('span', { class: 'hud-switch__text' }, [
      el('span', { class: 'hud-switch__label', text: label }),
      el('span', { class: 'hud-note', text: description }),
    ]),
  ]);
  return { element, input };
}

function clampRate(value: number): number {
  if (!Number.isFinite(value)) return 0.9;
  return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, value)) * 10) / 10;
}
