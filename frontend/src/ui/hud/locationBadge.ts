import { gameEvents } from '../../core/events';
import type { LocationId } from '../../game/types';
import { el, replayAnimation } from './dom';
import { locationIcon, locationName } from './locations';

/** 왼쪽 위 현재 위치 배지입니다. 'location:changed'가 오면 이름을 바꿉니다. */
export function createLocationBadge(): HTMLElement {
  const icon = el('span', { class: 'hud-badge__icon', 'aria-hidden': 'true' });
  const ko = el('strong', { class: 'hud-badge__ko' });
  const en = el('span', { class: 'hud-badge__en', lang: 'en' });
  const badge = el('div', { class: 'hud-panel hud-badge', 'aria-live': 'polite' }, [
    icon,
    el('div', { class: 'hud-badge__names' }, [el('span', { class: 'visually-hidden', text: '현재 위치:' }), ko, en]),
  ]);

  function render(location: LocationId): void {
    const name = locationName(location);
    icon.textContent = locationIcon(location);
    ko.textContent = name.ko;
    en.textContent = name.en;
  }

  render('town');
  gameEvents.on('location:changed', ({ location }) => {
    render(location);
    replayAnimation(badge, 'is-changed');
  });

  return badge;
}
