import { useCallback, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  useSpeechRecognition,
  type RecognitionLanguage,
  type RecognitionStatus,
} from '../speech/useSpeechRecognition';
import { useConversationStore } from './conversationStore';

const LAST_HINT_STAGE = 3;

const RECOGNITION_NOTICES: Partial<Record<RecognitionStatus, string>> = {
  listening: '듣고 있어요… 말을 마치면 자동으로 멈춰요.',
  unsupported: '이 브라우저는 음성 인식을 지원하지 않아요. 텍스트로 입력해 주세요.',
  'permission-denied': '마이크 권한이 없어요. 브라우저에서 허용하거나 텍스트로 입력해 주세요.',
  error: '음성을 인식하지 못했어요. 다시 말하거나 텍스트로 입력해 주세요.',
};

/** 음성 또는 텍스트로 말하기(REQ-09·12)와 힌트 요청. 음성 전사는 보내기 전에 고칠 수 있다. */
export function LearnerInput() {
  const [draft, setDraft] = useState('');
  const [isDraftFromSpeech, setIsDraftFromSpeech] = useState(false);
  const [language, setLanguage] = useState<RecognitionLanguage>('en-US');
  const status = useConversationStore((state) => state.status);
  const hintStage = useConversationStore((state) => state.hintStage);
  const submitLearnerText = useConversationStore((state) => state.submitLearnerText);
  const showNextHint = useConversationStore((state) => state.showNextHint);
  const isProcessing = status === 'AI_PROCESSING';
  // 사용량이 없으면 새 음성 인식·응답·힌트 요청을 막는다(REQ-29).
  const isQuotaExhausted = status === 'QUOTA_EXHAUSTED';

  const handleTranscript = useCallback((transcript: string) => {
    setDraft(transcript);
    setIsDraftFromSpeech(true);
  }, []);
  const recognition = useSpeechRecognition(handleTranscript);
  const isListening = recognition.status === 'listening';

  const send = () => {
    if (!draft.trim() || isProcessing) {
      return;
    }
    recognition.stop();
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

  const notice =
    RECOGNITION_NOTICES[recognition.status] ??
    (isDraftFromSpeech ? '인식된 문장을 확인하고, 틀린 부분은 고친 뒤 보내세요.' : null);

  return (
    <form className="learner-input" onSubmit={handleSubmit}>
      <div className="learner-input__voice">
        <button
          type="button"
          className={isListening ? 'primary-button' : 'secondary-button'}
          onClick={() => (isListening ? recognition.stop() : recognition.start(language))}
          disabled={recognition.status === 'unsupported' || isProcessing || isQuotaExhausted}
        >
          {isListening ? '■ 멈추기' : '🎤 말하기'}
        </button>
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value as RecognitionLanguage)}
          aria-label="음성 인식 언어"
          disabled={isListening}
        >
          <option value="en-US">영어로 인식</option>
          <option value="ko-KR">한국어로 인식</option>
        </select>
        {notice && <span className="learner-input__notice">{notice}</span>}
      </div>
      <div className="learner-input__row">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="영어로 말해 보세요. 한국어를 섞어도 괜찮아요."
          rows={2}
          aria-label="NPC에게 할 말"
          disabled={isQuotaExhausted}
        />
        <div className="learner-input__actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => void showNextHint()}
            disabled={hintStage === LAST_HINT_STAGE || isQuotaExhausted}
          >
            도움 받기 {hintStage}/{LAST_HINT_STAGE}
          </button>
          <button
            type="submit"
            className="primary-button"
            disabled={isProcessing || isQuotaExhausted || !draft.trim()}
          >
            보내기
          </button>
        </div>
      </div>
    </form>
  );
}
