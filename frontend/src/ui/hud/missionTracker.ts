import { getMissionAt, MISSIONS } from '../../content';
import { gameEvents } from '../../core/events';
import type { LocationId, Mission } from '../../game/types';
import { progress } from '../../state/progress';
import { el, hudButton, matchesMedia } from './dom';
import { locationIcon, locationName } from './locations';
import {
  areAllMissionsComplete,
  countDone,
  doneObjectiveIds,
  isMissionComplete,
  nextMissionElsewhere,
  overallProgress,
} from './missionProgress';

const BODY_ID = 'hud-tracker-body';

/** 왼쪽 위 미션 목록입니다. 현재 장소의 미션과 전체 진행 상황을 보여줍니다. */
export function createMissionTracker(): HTMLElement {
  let location: LocationId = 'town';
  let expanded = !matchesMedia('(max-width: 639px)');
  let lastDone = doneObjectiveIds();

  const heading = el('span', { class: 'hud-tracker__heading' });
  const count = el('span', { class: 'hud-tracker__count' });
  const toggle = hudButton(
    { class: 'hud-tracker__toggle', 'aria-controls': BODY_ID },
    [
      el('span', { class: 'hud-tracker__icon', 'aria-hidden': 'true', text: '🎯' }),
      heading,
      count,
      el('span', { class: 'hud-tracker__chevron', 'aria-hidden': 'true' }),
    ],
    () => {
      expanded = !expanded;
      applyExpanded();
    },
  );
  const body = el('div', { class: 'hud-tracker__body', id: BODY_ID });
  const tracker = el('section', { class: 'hud-panel hud-tracker', 'aria-label': '미션' }, [toggle, body]);

  function applyExpanded(): void {
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.title = expanded ? '미션 접기' : '미션 펼치기';
    tracker.classList.toggle('is-collapsed', !expanded);
    body.hidden = !expanded;
  }

  function render(): void {
    const mission = getMissionAt(location);
    const done = doneObjectiveIds();
    const newlyDone = new Set([...done].filter((id) => !lastDone.has(id)));
    lastDone = done;

    if (mission) {
      heading.textContent = mission.title;
      count.textContent = `${countDone(mission)}/${mission.objectives.length}`;
      tracker.classList.toggle('is-complete', isMissionComplete(mission));
    } else {
      heading.textContent = '미션';
      count.textContent = '';
      tracker.classList.remove('is-complete');
    }

    body.replaceChildren(renderCurrentMission(mission, newlyDone), renderOverview(location, mission));
  }

  applyExpanded();
  render();
  gameEvents.on('progress:changed', render);
  gameEvents.on('location:changed', (payload) => {
    location = payload.location;
    render();
  });

  return tracker;
}

function renderCurrentMission(mission: Mission | undefined, newlyDone: Set<string>): HTMLElement {
  if (!mission) {
    return el('p', { class: 'hud-tracker__empty', text: '이곳에는 미션이 없어요. 아래 목록에서 다음 목적지를 골라 보세요.' });
  }

  const items = mission.objectives.map((objective) => {
    const isDone = progress.isObjectiveDone(objective.id);
    const classes = ['hud-objective', isDone && 'is-done', newlyDone.has(objective.id) && 'just-done'];
    return el('li', { class: classes.filter(Boolean).join(' ') }, [
      el('span', { class: 'hud-objective__mark', 'aria-hidden': 'true', text: isDone ? '✓' : '○' }),
      el('span', { class: 'hud-objective__ko' }, [
        el('span', { class: 'visually-hidden', text: isDone ? '완료: ' : '진행 중: ' }),
        objective.text.ko,
      ]),
      el('span', { class: 'hud-objective__en', lang: 'en', text: objective.text.en }),
    ]);
  });

  return el('div', { class: 'hud-tracker__current' }, [
    el('p', { class: 'hud-tracker__desc', text: mission.description }),
    el('ul', { class: 'hud-objectives' }, items),
  ]);
}

function renderOverview(location: LocationId, currentMission: Mission | undefined): HTMLElement {
  const { done, total } = overallProgress();
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const meter = el(
    'div',
    {
      class: 'hud-meter',
      role: 'progressbar',
      'aria-label': '전체 진행',
      'aria-valuemin': 0,
      'aria-valuemax': total,
      'aria-valuenow': done,
    },
    [el('div', { class: 'hud-meter__fill', style: `width: ${percent}%` })],
  );

  const rows = MISSIONS.map((mission) => {
    const complete = isMissionComplete(mission);
    const name = locationName(mission.location);
    const classes = ['hud-mission-row', mission.location === location && 'is-here', complete && 'is-complete'];
    return el('li', { class: classes.filter(Boolean).join(' '), title: mission.title }, [
      el('span', { class: 'hud-mission-row__icon', 'aria-hidden': 'true', text: locationIcon(mission.location) }),
      el('span', { class: 'hud-mission-row__name', text: name.ko }),
      mission.location === location && el('span', { class: 'hud-mission-row__here', text: '여기' }),
      el('span', {
        class: 'hud-mission-row__count',
        text: complete ? '✓ 완료' : `${countDone(mission)}/${mission.objectives.length}`,
      }),
    ]);
  });

  return el('div', { class: 'hud-overview' }, [
    el('div', { class: 'hud-overview__head' }, [
      el('span', { text: '전체 진행' }),
      el('strong', { text: `${done}/${total}` }),
    ]),
    meter,
    el('ul', { class: 'hud-mission-list' }, rows),
    renderNextHint(location, currentMission),
  ]);
}

/** 지금 장소의 미션이 끝났거나 없으면 다음에 갈 곳을 알려줍니다. */
function renderNextHint(location: LocationId, currentMission: Mission | undefined): HTMLElement | null {
  if (areAllMissionsComplete()) {
    return el('p', { class: 'hud-next is-all-done', text: '🏆 모든 미션을 완료했어요!' });
  }
  if (currentMission && !isMissionComplete(currentMission)) return null;

  const next = nextMissionElsewhere(location);
  if (!next) return null;
  return el('p', { class: 'hud-next' }, [
    '👉 다음 목적지: ',
    el('strong', { text: locationName(next.location).ko }),
  ]);
}
