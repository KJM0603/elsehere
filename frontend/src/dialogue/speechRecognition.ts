/**
 * 브라우저 음성 인식(Web Speech API)으로 영어 한 문장을 받아 적습니다.
 * 표준 타입 정의에 SpeechRecognition 본체가 없어서 필요한 부분만 직접 선언합니다.
 */

interface RecognitionAlternativeLike {
  readonly transcript: string;
}

interface RecognitionResultLike {
  readonly length: number;
  readonly [index: number]: RecognitionAlternativeLike | undefined;
}

interface RecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: RecognitionResultLike | undefined;
}

interface RecognitionResultEventLike {
  readonly results: RecognitionResultListLike;
}

interface RecognitionErrorEventLike {
  readonly error: string;
}

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionResultEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

type RecognitionConstructor = new () => RecognitionLike;

interface RecognitionGlobals {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
}

const ERROR_MESSAGES: Record<string, string> = {
  'no-speech': '목소리가 들리지 않았어요. 🎤를 누르고 다시 말해 보세요.',
  'not-allowed': '마이크 권한이 필요해요. 브라우저 주소창 옆에서 마이크 사용을 허용해 주세요.',
  'service-not-allowed': '마이크 권한이 필요해요. 브라우저 주소창 옆에서 마이크 사용을 허용해 주세요.',
  'audio-capture': '마이크를 찾지 못했어요. 마이크가 연결되어 있는지 확인해 주세요.',
  network: '음성 인식 서버에 연결하지 못했어요. 대신 직접 입력해 보세요.',
  'language-not-supported': '이 브라우저에서는 영어 음성 인식을 쓸 수 없어요.',
  unsupported: '이 브라우저는 음성 인식을 지원하지 않아요.',
};
const DEFAULT_ERROR_MESSAGE = '음성을 알아듣지 못했어요. 다시 시도하거나 직접 입력해 보세요.';

/** 음성 인식 실패 이유입니다. code가 'aborted'이면 사용자가 직접 멈춘 것이므로 안내하지 않아도 됩니다. */
export class RecognitionError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(ERROR_MESSAGES[code] ?? DEFAULT_ERROR_MESSAGE);
    this.name = 'RecognitionError';
    this.code = code;
  }
}

function getConstructor(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const globals = window as unknown as RecognitionGlobals;
  return globals.SpeechRecognition ?? globals.webkitSpeechRecognition ?? null;
}

interface ActiveSession {
  recognition: RecognitionLike;
  /** 기다리는 쪽에 'aborted'를 알리고 인식을 멈춥니다. */
  cancel(): void;
}

let active: ActiveSession | null = null;

function abortActive(): void {
  const session = active;
  active = null;
  session?.cancel();
}

export const speechRecognition = {
  isSupported(): boolean {
    return getConstructor() !== null;
  },

  isListening(): boolean {
    return active !== null;
  },

  /** 한 문장을 듣고 받아 적은 글을 돌려줍니다. 실패하면 RecognitionError로 거부됩니다. */
  listen(): Promise<string> {
    const Recognition = getConstructor();
    if (!Recognition) return Promise.reject(new RecognitionError('unsupported'));
    abortActive();

    return new Promise<string>((resolve, reject) => {
      const recognition = new Recognition();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let settled = false;
      const succeed = (text: string): void => {
        if (settled) return;
        settled = true;
        resolve(text);
      };
      const fail = (code: string): void => {
        if (settled) return;
        settled = true;
        reject(new RecognitionError(code));
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript.trim() ?? '';
        if (transcript) succeed(transcript);
        else fail('no-speech');
      };
      recognition.onerror = (event) => fail(event.error);
      recognition.onend = () => {
        if (active?.recognition === recognition) active = null;
        // 결과 없이 끝나면 말소리를 못 들은 것으로 봅니다.
        fail('no-speech');
      };

      active = {
        recognition,
        cancel: () => {
          fail('aborted');
          recognition.abort();
        },
      };
      try {
        recognition.start();
      } catch {
        active = null;
        fail('start-failed');
      }
    });
  },

  /** 듣는 중이면 멈춥니다. 진행 중인 listen()은 'aborted'로 거부됩니다. */
  abort(): void {
    abortActive();
  },
};
