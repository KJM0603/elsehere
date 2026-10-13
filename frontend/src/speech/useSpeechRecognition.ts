import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * 브라우저 내장 음성 인식(Web Speech API)으로 마이크 입력을 받아 전사한다.
 * STT 벤더가 정해지지 않아 프로토타입에서만 쓰는 대체 수단이다. Chrome 계열은
 * 음성을 브라우저 제조사 서버로 보내 인식하므로 실제 서비스 STT와는 별개로 본다.
 * 표준 타입 정의가 없어 쓰는 부분만 직접 선언한다.
 */

interface RecognitionAlternative {
  transcript: string;
}

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: RecognitionAlternative;
}

interface RecognitionResultEvent {
  readonly results: ArrayLike<RecognitionResult>;
}

interface RecognitionErrorEvent {
  readonly error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type RecognitionConstructor = new () => BrowserSpeechRecognition;

function findRecognitionConstructor(): RecognitionConstructor | null {
  const candidates = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return candidates.SpeechRecognition ?? candidates.webkitSpeechRecognition ?? null;
}

export type RecognitionLanguage = 'en-US' | 'ko-KR';

export type RecognitionStatus =
  'idle' | 'listening' | 'unsupported' | 'permission-denied' | 'error';

export function useSpeechRecognition(onTranscript: (transcript: string) => void) {
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const [status, setStatus] = useState<RecognitionStatus>(() =>
    findRecognitionConstructor() ? 'idle' : 'unsupported',
  );

  useEffect(() => () => recognitionRef.current?.abort(), []);

  const start = useCallback(
    (language: RecognitionLanguage) => {
      const Recognition = findRecognitionConstructor();
      if (!Recognition) {
        setStatus('unsupported');
        return;
      }
      recognitionRef.current?.abort();
      const recognition = new Recognition();
      recognition.lang = language;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((result) => result[0].transcript)
          .join(' ');
        onTranscript(transcript);
      };
      recognition.onerror = (event) => {
        const isPermissionError =
          event.error === 'not-allowed' || event.error === 'service-not-allowed';
        setStatus(isPermissionError ? 'permission-denied' : 'error');
      };
      recognition.onend = () => {
        setStatus((current) => (current === 'listening' ? 'idle' : current));
      };
      recognitionRef.current = recognition;
      setStatus('listening');
      recognition.start();
    },
    [onTranscript],
  );

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  return { status, start, stop };
}
