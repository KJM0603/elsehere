import { gameEvents } from '../../core/events';
import { speech } from '../../core/speech';
import { UI_LOCK_REASONS } from '../../game/constants';
import type { VocabEntry } from '../../game/types';
import { progress } from '../../state/progress';
import { button, el, guardInputKeys } from './dom';
import type { ModalView } from './modalHost';

/** 단어장 모달입니다. 대화에서 모은 표현을 검색하고 들어볼 수 있습니다. */
export function createNotebookModal(requestClose: () => void): ModalView {
  const search = el('input', {
    type: 'search',
    class: 'hud-input',
    placeholder: '단어나 뜻으로 찾기',
    'aria-label': '단어장 검색',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const summary = el('p', { class: 'hud-notebook__summary', 'aria-live': 'polite' });
  const list = el('ul', { class: 'hud-vocab-list' });
  const body = el('div', { class: 'hud-notebook' }, [search, summary, list]);

  // Esc: 검색어가 있으면 먼저 지우고, 비어 있으면 모달을 닫습니다.
  guardInputKeys(search, () => {
    if (search.value) {
      search.value = '';
      render();
    } else {
      requestClose();
    }
  });
  search.addEventListener('input', render);

  function render(): void {
    const all = progress.getVocab();
    const query = search.value.trim().toLowerCase();
    // 최근에 배운 표현이 위에 오도록 뒤집습니다.
    const entries = [...all].reverse().filter((entry) => matches(entry, query));

    summary.textContent = query ? `${all.length}개 중 ${entries.length}개` : `모은 표현 ${all.length}개`;

    if (all.length === 0) {
      list.replaceChildren(
        el('li', { class: 'hud-empty' }, [
          el('span', { class: 'hud-empty__icon', 'aria-hidden': 'true', text: '📭' }),
          '아직 모은 표현이 없어요.',
          el('br'),
          '사람들과 대화하면 새 표현이 여기에 쌓여요!',
        ]),
      );
      return;
    }
    if (entries.length === 0) {
      list.replaceChildren(el('li', { class: 'hud-empty', text: `'${search.value.trim()}'에 맞는 표현이 없어요.` }));
      return;
    }
    list.replaceChildren(...entries.map(renderEntry));
  }

  // 열려 있는 동안 새 표현이 생기거나 초기화되면 바로 반영합니다.
  gameEvents.on('progress:changed', () => {
    if (body.isConnected) render();
  });

  return {
    id: 'notebook',
    lockReason: UI_LOCK_REASONS.notebook,
    icon: '📖',
    title: '단어장',
    body,
    onOpen: render,
  };
}

function matches(entry: VocabEntry, query: string): boolean {
  if (!query) return true;
  return [entry.term, entry.meaning, entry.example ?? ''].some((text) => text.toLowerCase().includes(query));
}

function renderEntry(entry: VocabEntry): HTMLElement {
  return el('li', { class: 'hud-vocab' }, [
    el('div', { class: 'hud-vocab__head' }, [
      el('strong', { class: 'hud-vocab__term', lang: 'en', text: entry.term }),
      speakButton(entry.term, `'${entry.term}' 듣기`),
    ]),
    el('p', { class: 'hud-vocab__meaning', text: entry.meaning }),
    entry.example &&
      el('p', { class: 'hud-vocab__example' }, [
        el('em', { lang: 'en', text: entry.example }),
        speakButton(entry.example, '예문 듣기'),
      ]),
  ]);
}

function speakButton(text: string, label: string): HTMLButtonElement | null {
  if (!speech.isSupported()) return null;
  return button({ class: 'hud-btn hud-btn--icon hud-btn--small', 'aria-label': label, title: label }, ['🔊'], () =>
    speech.speak(text),
  );
}
