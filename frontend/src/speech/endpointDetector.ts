/*
 * 마이크 음량으로 발화 시작과 끝을 판단한다. 처음 잠깐의 음량으로 주변 소음 수준을 잡고,
 * 그보다 충분히 큰 소리가 이어지면 말하기 시작, 말한 뒤 조용함이 이어지면 발화 끝으로 본다.
 * 시간은 밀리초, 음량은 0~1의 RMS 값이다.
 */

export interface EndpointOptions {
  /** 주변 소음 수준을 재는 시간 */
  calibrationMs: number;
  /** 소음 수준 대비 말소리로 볼 배수 */
  speechRatio: number;
  /** 소음이 아주 작아도 이보다 작으면 말소리로 보지 않는다 */
  minSpeechLevel: number;
  /** 이만큼 큰 소리가 이어져야 말하기 시작으로 본다(기침·클릭 무시) */
  speechStartMs: number;
  /** 말한 뒤 이만큼 조용하면 발화가 끝났다고 본다 */
  silenceEndMs: number;
  /** 말을 시작하지 않고 이만큼 지나면 포기한다 */
  noSpeechTimeoutMs: number;
  /** 한 번에 녹음하는 최대 길이 */
  maxDurationMs: number;
}

export const DEFAULT_ENDPOINT_OPTIONS: EndpointOptions = {
  calibrationMs: 300,
  speechRatio: 3,
  minSpeechLevel: 0.015,
  speechStartMs: 150,
  silenceEndMs: 1100,
  noSpeechTimeoutMs: 7000,
  maxDurationMs: 15000,
};

export type EndpointState = 'waiting' | 'speaking' | 'ended' | 'no-speech' | 'max-duration';

export interface EndpointDetector {
  /** 새 음량 표본을 넣고 현재 상태를 받는다. 끝난 뒤에는 같은 끝 상태를 계속 돌려준다. */
  update: (level: number, elapsedMs: number) => EndpointState;
  /** 말하기 시작한 시각. 아직 말하지 않았으면 null */
  speechStartedAt: () => number | null;
}

export function createEndpointDetector(
  options: EndpointOptions = DEFAULT_ENDPOINT_OPTIONS,
): EndpointDetector {
  let noiseSum = 0;
  let noiseSamples = 0;
  let threshold = options.minSpeechLevel;
  let loudSince: number | null = null;
  let quietSince: number | null = null;
  let startedAt: number | null = null;
  let state: EndpointState = 'waiting';

  function update(level: number, elapsedMs: number): EndpointState {
    if (state !== 'waiting' && state !== 'speaking') {
      return state;
    }
    if (elapsedMs < options.calibrationMs) {
      noiseSum += level;
      noiseSamples += 1;
      threshold = Math.max(options.minSpeechLevel, (noiseSum / noiseSamples) * options.speechRatio);
      return state;
    }
    if (elapsedMs >= options.maxDurationMs) {
      state = startedAt === null ? 'no-speech' : 'max-duration';
      return state;
    }
    const isLoud = level >= threshold;
    if (state === 'waiting') {
      if (isLoud) {
        loudSince ??= elapsedMs;
        if (elapsedMs - loudSince >= options.speechStartMs) {
          state = 'speaking';
          startedAt = loudSince;
        }
      } else {
        loudSince = null;
        if (elapsedMs >= options.noSpeechTimeoutMs) {
          state = 'no-speech';
        }
      }
      return state;
    }
    if (isLoud) {
      quietSince = null;
    } else {
      quietSince ??= elapsedMs;
      if (elapsedMs - quietSince >= options.silenceEndMs) {
        state = 'ended';
      }
    }
    return state;
  }

  return { update, speechStartedAt: () => startedAt };
}
