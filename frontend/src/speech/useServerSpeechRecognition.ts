import { useCallback, useEffect, useRef, useState } from 'react';
import { createEndpointDetector, type EndpointDetector } from './endpointDetector';

/*
 * 마이크로 한 발화를 녹음해 로컬 AI 서버의 다국어 STT로 전사한다(REQ-09). 브라우저 음성
 * 인식과 달리 언어를 고르지 않아도 한국어·영어를 섞은 말을 받아 적는다. 말을 멈추면
 * 음량으로 발화 끝을 판단해 자동으로 녹음을 멈춘다. 녹음은 전사에만 쓰고 저장하지 않는다.
 */

export type ServerRecognitionStatus =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'no-speech'
  | 'unsupported'
  | 'permission-denied'
  | 'error';

/** 한 발화의 측정값. 발화 종료 감지와 전사에 걸린 시간을 확인한다. */
export interface RecognitionMetrics {
  /** 녹음 길이 */
  recordedMs: number;
  /** 녹음을 멈춘 뒤 전사 결과를 받기까지 */
  roundTripMs: number;
  /** 서버 STT 처리 시간 */
  sttMs: number;
  language: string;
}

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
const SAMPLE_INTERVAL_MS = 50;

interface RecordingSession {
  recorder: MediaRecorder;
  stream: MediaStream;
  audioContext: AudioContext;
  timer: number;
  detector: EndpointDetector;
  startedAt: number;
  keep: boolean;
}

function isSupported(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
}

function pickMimeType(): string | undefined {
  return MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

function rmsOf(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length);
}

export function useServerSpeechRecognition(onTranscript: (transcript: string) => void) {
  const [status, setStatus] = useState<ServerRecognitionStatus>(() =>
    isSupported() ? 'idle' : 'unsupported',
  );
  const [metrics, setMetrics] = useState<RecognitionMetrics | null>(null);
  const sessionRef = useRef<RecordingSession | null>(null);

  const finish = useCallback((keep: boolean) => {
    const session = sessionRef.current;
    if (!session || session.recorder.state === 'inactive') {
      return;
    }
    session.keep = keep;
    session.recorder.stop();
  }, []);

  // 화면을 떠나면 녹음을 버리고 마이크를 끈다.
  useEffect(() => () => finish(false), [finish]);

  const transcribe = useCallback(
    async (audio: Blob, recordedMs: number) => {
      setStatus('transcribing');
      const sentAt = performance.now();
      try {
        const response = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': audio.type },
          body: audio,
        });
        if (response.status === 400) {
          setStatus('no-speech'); // 너무 짧거나 소리가 없는 녹음
          return;
        }
        if (!response.ok) {
          setStatus('error');
          return;
        }
        const result = (await response.json()) as {
          text: string;
          language: string;
          latencyMs: number;
        };
        const nextMetrics = {
          recordedMs: Math.round(recordedMs),
          roundTripMs: Math.round(performance.now() - sentAt),
          sttMs: result.latencyMs,
          language: result.language,
        };
        setMetrics(nextMetrics);
        console.info('[stt]', nextMetrics);
        if (!result.text.trim()) {
          setStatus('no-speech');
          return;
        }
        onTranscript(result.text.trim());
        setStatus('idle');
      } catch {
        setStatus('error');
      }
    },
    [onTranscript],
  );

  const start = useCallback(async () => {
    if (!isSupported()) {
      setStatus('unsupported');
      return;
    }
    finish(false);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } catch (error) {
      const isDenied = error instanceof DOMException && error.name === 'NotAllowedError';
      setStatus(isDenied ? 'permission-denied' : 'error');
      return;
    }
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const chunks: Blob[] = [];

    const session: RecordingSession = {
      recorder,
      stream,
      audioContext,
      detector: createEndpointDetector(),
      startedAt: performance.now(),
      keep: true,
      timer: window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const state = session.detector.update(
          rmsOf(samples),
          performance.now() - session.startedAt,
        );
        if (state === 'ended' || state === 'max-duration') {
          finish(true);
        } else if (state === 'no-speech') {
          finish(false);
          setStatus('no-speech');
        }
      }, SAMPLE_INTERVAL_MS),
    };

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.onstop = () => {
      window.clearInterval(session.timer);
      session.stream.getTracks().forEach((track) => track.stop());
      void session.audioContext.close();
      if (sessionRef.current === session) {
        sessionRef.current = null;
      }
      if (!session.keep) {
        setStatus((current) => (current === 'listening' ? 'idle' : current));
        return;
      }
      const audio = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      void transcribe(audio, performance.now() - session.startedAt);
    };

    sessionRef.current = session;
    recorder.start(250);
    setStatus('listening');
  }, [finish, transcribe]);

  /** 사용자가 직접 멈춘다. 녹음한 만큼 전사한다. */
  const stop = useCallback(() => finish(true), [finish]);
  /** 녹음을 버리고 멈춘다. */
  const cancel = useCallback(() => finish(false), [finish]);

  return { status, metrics, start, stop, cancel };
}
