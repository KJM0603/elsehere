import { afterEach, describe, expect, it } from 'vitest';
import { resolveCollisions } from '../game/collision';
import { useGameStore } from '../game/gameStore';
import { playerPose } from '../game/playerPose';
import { SCENES } from './scenes';
import { SEATS } from './seats';

const PLAYER_RADIUS = 0.45;

afterEach(() => {
  useGameStore.setState({ seatedAt: null });
});

describe('의자·벤치에 앉기', () => {
  it('카페 의자 4개와 거리 벤치 3개(광장 2·교차로 모퉁이 1)를 앉을 자리로 만든다', () => {
    expect(SEATS.filter((seat) => seat.sceneId === 'cafe')).toHaveLength(4);
    expect(SEATS.filter((seat) => seat.sceneId === 'street')).toHaveLength(3);
  });

  it.each(SEATS.map((seat) => [seat.id, seat] as const))(
    '%s에서 일어서면 가구·테이블과 겹치지 않는 자리에 선다',
    (_, seat) => {
      const { sitDown, standUp } = useGameStore.getState();
      sitDown(seat);
      standUp();

      const scene = SCENES[seat.sceneId];
      const resolved = resolveCollisions(
        playerPose.x,
        playerPose.z,
        PLAYER_RADIUS,
        scene.colliders,
        scene.bounds,
      );
      expect(useGameStore.getState().seatedAt).toBeNull();
      expect(resolved.x).toBeCloseTo(playerPose.x);
      expect(resolved.z).toBeCloseTo(playerPose.z);
    },
  );
});
