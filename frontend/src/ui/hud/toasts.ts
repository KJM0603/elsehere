import { findObjective } from '../../content';
import { gameEvents } from '../../core/events';
import type { VocabEntry } from '../../game/types';
import { el, prefersReducedMotion } from './dom';
import { areAllMissionsComplete, isMissionComplete } from './missionProgress';

type ToastVariant = 'info' | 'success' | 'mission' | 'vocab' | 'celebrate';

const MAX_VISIBLE = 3;
const DEFAULT_DURATION_MS = 2800;
const LEAVE_ANIMATION_MS = 220;
/** 이 시간 안에 연달아 배운 표현은 알림 하나로 묶습니다. */
const VOCAB_BURST_MS = 400;

/** 화면 위쪽 가운데에 짧은 알림을 쌓아 보여줍니다. */
export function mountToasts(root: HTMLElement): void {
  const stack = el('div', { class: 'hud hud-toasts', role: 'status', 'aria-live': 'polite' });
  root.append(stack);
  /** 알림마다 닫힘 타이머를 기억해, 같은 알림이 다시 오면 시간을 연장합니다. */
  const timers = new WeakMap<Element, number>();

  function dismiss(toast: HTMLElement): void {
    if (toast.classList.contains('is-leaving')) return;
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), prefersReducedMotion() ? 0 : LEAVE_ANIMATION_MS);
  }

  function scheduleDismiss(toast: HTMLElement, durationMs: number): void {
    window.clearTimeout(timers.get(toast));
    timers.set(toast, window.setTimeout(() => dismiss(toast), durationMs));
  }

  function show(message: string, variant: ToastVariant = 'info', durationMs = DEFAULT_DURATION_MS): void {
    const visible = Array.from(stack.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement && !child.classList.contains('is-leaving'),
    );

    // 같은 알림이 이미 떠 있으면 새로 쌓지 않고 맨 아래로 옮겨 시간만 연장합니다.
    const duplicate = visible.find((child) => child.textContent === message);
    if (duplicate) {
      stack.append(duplicate);
      duplicate.style.animation = 'none';
      void duplicate.offsetWidth;
      duplicate.style.animation = '';
      scheduleDismiss(duplicate, durationMs);
      return;
    }

    // 최대 개수를 넘으면 가장 오래된 알림부터 바로 지웁니다.
    while (visible.length >= MAX_VISIBLE) visible.shift()?.remove();

    const toast = el('div', { class: `hud-toast hud-toast--${variant}` }, [message]);
    stack.append(toast);
    scheduleDismiss(toast, durationMs);
  }

  gameEvents.on('ui:toast', ({ message }) => show(message));

  gameEvents.on('objective:completed', ({ objectiveId }) => {
    const found = findObjective(objectiveId);
    if (!found) return;
    show(`✅ 목표 완료: ${found.objective.text.ko}`, 'success');
    if (isMissionComplete(found.mission)) show(`🎉 미션 완료: ${found.mission.title}`, 'mission', 3600);
    if (areAllMissionsComplete()) show('🏆 모든 미션을 완료했어요! 메이플 타운 여행 영어 마스터!', 'celebrate', 6000);
  });

  let pendingVocab: VocabEntry[] = [];
  let vocabTimer: number | undefined;

  function flushVocab(): void {
    const entries = pendingVocab;
    pendingVocab = [];
    vocabTimer = undefined;
    if (entries.length === 1) show(`📖 새 표현: ${entries[0].term}`, 'vocab');
    else if (entries.length > 1) show(`📖 새 표현 ${entries.length}개를 단어장에 담았어요`, 'vocab');
  }

  gameEvents.on('vocab:learned', ({ entry }) => {
    pendingVocab.push(entry);
    window.clearTimeout(vocabTimer);
    vocabTimer = window.setTimeout(flushVocab, VOCAB_BURST_MS);
  });
}
