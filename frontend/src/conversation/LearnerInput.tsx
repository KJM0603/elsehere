import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useServerHealth } from '../speech/serverHealth';
import {
  useSpeechRecognition,
  type RecognitionLanguage,
  type RecognitionStatus,
} from '../speech/useSpeechRecognition';
import {
  useServerSpeechRecognition,
  type ServerRecognitionStatus,
} from '../speech/useServerSpeechRecognition';
import { useConversationStore } from './conversationStore';

const SERVER_NOTICES: Partial<Record<ServerRecognitionStatus, string>> = {
  listening: '듣고 있어요… 한국어·영어를 섞어 말해도 돼요. 말을 멈추면 자동으로 끝나요.',
  transcribing: '받아 적는 중…',
  'no-speech': '말소리를 듣지 못했어요. 다시 말하거나 텍스트로 입력해 주세요.',
  unsupported: '이 브라우저는 녹음을 지원하지 않아요. 텍스트로 입력해 주세요.',
  'permission-denied': '마이크 권한이 없어요. 브라우저에서 허용하거나 텍스트로 입력해 주세요.',
  error: '음성을 받아 적지 못했어요. 다시 말하거나 텍스트로 입력해 주세요.',
};

const BROWSER_NOTICES: Partial<Record<RecognitionStatus, string>> = {
  listening: '듣고 있어요… 말을 마치면 자동으로 멈춰요.',
  unsupported: '이 브라우저는 음성 인식을 지원하지 않아요. 텍스트로 입력해 주세요.',
  'permission-denied': '마이크 권한이 없어요. 브라우저에서 허용하거나 텍스트로 입력해 주세요.',
  error: '음성을 인식하지 못했어요. 다시 말하거나 텍스트로 입력해 주세요.',
};

interface VoiceControlProps {
  onTranscript: (transcript: string) => void;
  /** 응답을 기다리거나 사용량이 없으면 새 음성 입력을 막는다(REQ-29). */
  disabled: boolean;
  /** 음성 입력이 알려 줄 안내가 없을 때 보여 줄 문장 */
  fallbackNotice: string | null;
}

/** 로컬 AI 서버의 다국어 STT. 언어를 고르지 않는다. */
function ServerVoiceControl({ onTranscript, disabled, fallbackNotice }: VoiceControlProps) {
  const recognition = useServerSpeechRecognition(onTranscript);
  const { status, stop, cancel } = recognition;
  const isListening = status === 'listening';
  const notice = SERVER_NOTICES[status] ?? fallbackNotice;

  // 녹음 중에 문장을 보내면 남은 녹음은 버린다.
  useEffect(() => {
    if (disabled) {
      cancel();
    }
  }, [disabled, cancel]);

  return (
    <>
      <button
        type="button"
        className={isListening ? 'primary-button' : 'secondary-button'}
        onClick={() => (isListening ? stop() : void recognition.start())}
        disabled={
          status === 'unsupported' || status === 'transcribing' || (disabled && !isListening)
        }
      >
        {isListening ? '■ 멈추기' : '🎤 말하기'}
      </button>
      {notice && <span className="learner-input__notice">{notice}</span>}
    </>
  );
}

/** 서버 STT가 없을 때 쓰는 브라우저 음성 인식. 한 번에 한 언어만 인식한다. */
function BrowserVoiceControl({ onTranscript, disabled, fallbackNotice }: VoiceControlProps) {
  const [language, setLanguage] = useState<RecognitionLanguage>('en-US');
  const recognition = useSpeechRecognition(onTranscript);
  const { status, stop } = recognition;
  const isListening = status === 'listening';
  const notice = BROWSER_NOTICES[status] ?? fallbackNotice;

  useEffect(() => {
    if (disabled) {
      stop();
    }
  }, [disabled, stop]);

  return (
    <>
      <button
        type="button"
        className={isListening ? 'primary-button' : 'secondary-button'}
        onClick={() => (isListening ? stop() : recognition.start(language))}
        disabled={status === 'unsupported' || (disabled && !isListening)}
      >
        {isListening ? '■ 멈추기' : '🎤 말하기'}
      </button>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as RecognitionLanguage)}
        aria-label="음성 인식 언어"
        disabled={isListening}
        title="AI 서버의 음성 인식을 쓸 수 없어 브라우저 음성 인식으로 한 언어씩 인식합니다"
      >
        <option value="en-US">영어로 인식</option>
        <option value="ko-KR">한국어로 인식</option>
      </select>
      {notice && <span className="learner-input__notice">{notice}</span>}
    </>
  );
}

/** 음성 또는 텍스트로 말하기(REQ-09·12). 음성 전사와 추천 문장은 보내기 전에 고칠 수 있다. */
export function LearnerInput() {
  const draft = useConversationStore((state) => state.draftText);
  const setDraft = useConversationStore((state) => state.setDraftText);
  const [isDraftFromSpeech, setIsDraftFromSpeech] = useState(false);
  const status = useConversationStore((state) => state.status);
  const submitLearnerText = useConversationStore((state) => state.submitLearnerText);
  const health = useServerHealth();
  const isProcessing = status === 'AI_PROCESSING';
  // 사용량이 없으면 새 음성 인식·응답 요청을 막는다(REQ-29).
  const isQuotaExhausted = status === 'QUOTA_EXHAUSTED';
  // AI 서버에 대화를 열지 못했으면 다시 시도할 때까지 입력을 받지 않는다.
  const hasConversation = useConversationStore((state) => state.conversationId !== null);
  const isInputBlocked = isQuotaExhausted || !hasConversation;

  const handleTranscript = useCallback(
    (transcript: string) => {
      setDraft(transcript);
      setIsDraftFromSpeech(true);
    },
    [setDraft],
  );

  const send = () => {
    if (!draft.trim() || isProcessing) {
      return;
    }
    void submitLearnerText(draft);
    setDraft('');
    setIsDraftFromSpeech(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 입력 중 키가 이동·상호작용 단축키로 전달되지 않게 막는다. ESC는 대화 종료에 쓴다.
    if (event.key !== 'Escape') {
      event.stopPropagation();
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  const voiceProps: VoiceControlProps = {
    onTranscript: handleTranscript,
    disabled: isProcessing || isInputBlocked,
    fallbackNotice: isDraftFromSpeech
      ? '인식된 문장을 확인하고, 틀린 부분은 고친 뒤 보내세요.'
      : null,
  };

  return (
    <form className="learner-input" onSubmit={handleSubmit}>
      <div className="learner-input__voice">
        {/* 서버 상태를 확인하는 동안에는 버튼을 바꿔 끼우지 않도록 아무것도 그리지 않는다. */}
        {health === undefined ? null : health?.sttAvailable ? (
          <ServerVoiceControl {...voiceProps} />
        ) : (
          <BrowserVoiceControl {...voiceProps} />
        )}
      </div>
      <div className="learner-input__row">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="영어로 말해 보세요. 한국어를 섞어도 괜찮아요."
          rows={2}
          aria-label="NPC에게 할 말"
          disabled={isInputBlocked}
        />
        <div className="learner-input__actions">
          <button
            type="submit"
            className="primary-button"
            disabled={isProcessing || isInputBlocked || !draft.trim()}
          >
            보내기
          </button>
        </div>
      </div>
    </form>
  );
}
