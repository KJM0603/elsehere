import { describe, expect, it } from 'vitest';
import { advanceTaxi, departTaxi, initialTaxiState, TAXI_STANDS } from './taxi';

function driveUntilStopped() {
  let state = departTaxi(initialTaxiState());
  for (let frame = 0; frame < 2000 && state.destinationIndex !== null; frame += 1) {
    state = advanceTaxi(state, 1 / 60);
  }
  return state;
}

describe('택시 운행', () => {
  it('출발하면 다른 정류장을 향해 방향을 잡는다', () => {
    const departed = departTaxi(initialTaxiState());
    expect(departed.destinationIndex).toBe(1);
    expect(departed.facing).toBeCloseTo(-Math.PI / 2);
  });

  it('다른 정류장에 도착하면 그곳에 선다', () => {
    const arrived = driveUntilStopped();
    expect(arrived.destinationIndex).toBeNull();
    expect(arrived.standIndex).toBe(1);
    expect(arrived.x).toBe(TAXI_STANDS[1].x);
  });

  it('출발하지 않은 택시는 정류장에 그대로 있다', () => {
    const waiting = initialTaxiState();
    expect(advanceTaxi(waiting, 1)).toBe(waiting);
  });

  it('도착한 뒤 다시 출발하면 처음 정류장으로 돌아간다', () => {
    const returning = departTaxi(driveUntilStopped());
    expect(returning.destinationIndex).toBe(0);
    expect(returning.facing).toBeCloseTo(Math.PI / 2);
  });
});
