import { CHARACTER_FRAME_COLUMNS, DIRECTIONS } from '../game/constants';
import type { CharacterId, Direction } from '../game/types';
import type { PixelPoint } from './grid';

/** 캐릭터 스프라이트 시트 텍스처 키입니다. */
export function characterTexture(id: CharacterId): string {
  return `char-${id}`;
}

/** 방향별 정지 자세 프레임(가운데 열)입니다. */
export function idleFrame(direction: Direction): number {
  return DIRECTIONS.indexOf(direction) * CHARACTER_FRAME_COLUMNS + 1;
}

export function walkAnimationKey(id: CharacterId, direction: Direction): string {
  return `${characterTexture(id)}-walk-${direction}`;
}

/** from에서 to를 바라보는 네 방향 중 하나입니다. */
export function directionToward(from: PixelPoint, to: PixelPoint): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** 가만히 서 있다가 잠깐 둘러볼 방향입니다. (원래 방향과 반대쪽은 제외) */
export function glanceDirections(facing: Direction): Direction[] {
  if (facing === 'up' || facing === 'down') return ['left', 'right'];
  return ['down'];
}
