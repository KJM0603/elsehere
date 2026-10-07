import { getPlace } from '../../content';
import type { LocalizedText, LocationId } from '../../game/types';

const TOWN_NAME: LocalizedText = { en: 'Maple Town', ko: '메이플 타운' };

const LOCATION_ICONS: Record<LocationId, string> = {
  town: '🏘️',
  cafe: '☕',
  restaurant: '🍝',
  hospital: '🏥',
  store: '🏪',
};

/** 위치의 표시 이름입니다. 마을은 고정 이름, 장소는 콘텐츠의 이름을 씁니다. */
export function locationName(location: LocationId): LocalizedText {
  if (location === 'town') return TOWN_NAME;
  // 콘텐츠가 아직 비어 있어도 화면이 깨지지 않도록 id를 대신 보여줍니다.
  return getPlace(location)?.name ?? { en: location, ko: location };
}

export function locationIcon(location: LocationId): string {
  return LOCATION_ICONS[location] ?? '📍';
}
