import { describe, expect, it } from 'vitest';
import { createEndpointDetector, DEFAULT_ENDPOINT_OPTIONS } from './endpointDetector';

const QUIET = 0.004;
const LOUD = 0.08;

/** 50ms 간격으로 음량 표본을 넣고 마지막 상태와 시각을 돌려준다. */
function feed(levels: (elapsedMs: number) => number, untilMs: number) {
  const detector = createEndpointDetector();
  let state = detector.update(levels(0), 0);
  let at = 0;
  for (let elapsed = 50; elapsed <= untilMs; elapsed += 50) {
    state = detector.update(levels(elapsed), elapsed);
    at = elapsed;
    if (state !== 'waiting' && state !== 'speaking') {
      break;
    }
  }
  return { state, at, startedAt: detector.speechStartedAt() };
}

describe('createEndpointDetector', () => {
  it('말한 뒤 1.1초 조용하면 발화 끝으로 본다', () => {
    const result = feed((t) => (t >= 500 && t < 2000 ? LOUD : QUIET), 10000);
    expect(result.state).toBe('ended');
    expect(result.startedAt).toBe(500);
    expect(result.at).toBe(2000 + DEFAULT_ENDPOINT_OPTIONS.silenceEndMs);
  });

  it('말 사이의 짧은 쉼에서는 끊지 않는다', () => {
    const pause = (t: number) => t >= 1200 && t < 1800;
    const result = feed((t) => (t >= 500 && t < 3000 && !pause(t) ? LOUD : QUIET), 10000);
    expect(result.state).toBe('ended');
    expect(result.at).toBeGreaterThanOrEqual(3000 + DEFAULT_ENDPOINT_OPTIONS.silenceEndMs);
  });

  it('짧은 잡음은 말하기 시작으로 보지 않는다', () => {
    const result = feed((t) => (t === 600 ? LOUD : QUIET), 10000);
    expect(result.state).toBe('no-speech');
    expect(result.startedAt).toBeNull();
  });

  it('주변이 시끄러우면 그만큼 큰 소리만 말소리로 본다', () => {
    const noisy = 0.03;
    const result = feed((t) => (t >= 500 && t < 1500 ? noisy * 1.5 : noisy), 10000);
    expect(result.state).toBe('no-speech');
  });

  it('계속 말하면 최대 길이에서 멈춘다', () => {
    const result = feed((t) => (t >= 400 ? LOUD : QUIET), 30000);
    expect(result.state).toBe('max-duration');
    expect(result.at).toBe(DEFAULT_ENDPOINT_OPTIONS.maxDurationMs);
  });
});
