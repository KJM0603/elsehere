import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { NPC_PROFILES } from '../npc/npcProfiles';
import { useConversationStore } from './conversationStore';
import { endDialogue } from './endDialogue';
import { LearnerInput } from './LearnerInput';
import { MessageList } from './MessageList';
import { RecommendationBox } from './RecommendationBox';

/** 마지막 AI 응답의 지연을 보여 주고, 마우스를 올리면 답한 모델과 토큰 수를 알려 준다. */
function AiResponseBadge() {
  const meta = useConversationStore((state) => state.lastResponseMeta);
  const tokens = meta?.tokens ? ` · 토큰 ${meta.tokens.prompt}+${meta.tokens.completion}` : '';
  return (
    <span
      className="badge badge--live"
      title={meta ? `${meta.model}${tokens}` : 'AI 모델이 대답합니다'}
    >
      AI{meta ? ` · ${(meta.latencyMs / 1000).toFixed(1)}초` : ''}
    </span>
  );
}

/** NPC가 마지막 대사를 마친 뒤 대화를 닫기까지 기다리는 시간 */
const CLOSE_AFTER_SPEECH_MS = 1500;
/** 음성 합성이 끝났다는 신호를 놓쳐도 닫히도록, 글자 수로 어림한 읽는 시간에 더하는 여유 */
const SPEECH_MS_PER_CHARACTER = 70;

/**
 * 대화가 마무리되면(작별 인사 등) NPC가 마지막 대사를 마친 뒤 대화를 자동으로 닫는다.
 * 사용자가 더 말하고 싶으면 이어가기를 누르거나 그냥 다시 말하면 된다.
 */
function ClosingNotice() {
  const isClosing = useConversationStore((state) => state.isClosing);
  const status = useConversationStore((state) => state.status);
  const lastNpcText = useConversationStore((state) => state.turns.at(-1)?.text ?? '');
  const cancelClosing = useConversationStore((state) => state.cancelClosing);
  const isSpeaking = status === 'NPC_SPEAKING';

  useEffect(() => {
    if (!isClosing) {
      return;
    }
    const delay = isSpeaking
      ? lastNpcText.length * SPEECH_MS_PER_CHARACTER + CLOSE_AFTER_SPEECH_MS
      : CLOSE_AFTER_SPEECH_MS;
    const timer = window.setTimeout(() => void endDialogue(), delay);
    return () => window.clearTimeout(timer);
  }, [isClosing, isSpeaking, lastNpcText]);

  if (!isClosing) {
    return null;
  }
  return (
    <p className="dialogue-panel__closing" role="status">
      대화가 끝났어요. 잠시 후 닫혀요.
      <button type="button" className="text-button" onClick={cancelClosing}>
        계속 이야기하기
      </button>
    </p>
  );
}

/** 1인칭 대화 화면. ESC 또는 종료 버튼으로 언제든 3인칭 탐험으로 돌아간다(REQ-04). */
export function DialoguePanel() {
  const phase = useGameStore((state) => state.phase);
  const activeNpcId = useGameStore((state) => state.activeNpcId);
  const isOpen = phase === 'DIALOGUE_FIRST_PERSON' && activeNpcId !== null;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        void endDialogue();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }
  const npc = NPC_PROFILES[activeNpcId];

  return (
    <section className="dialogue-panel panel" aria-label={`${npc.name}와 대화`}>
      <header className="dialogue-panel__header">
        <div>
          <strong>{npc.name}</strong> <span className="dialogue-panel__role">{npc.roleLabel}</span>
          <AiResponseBadge />
        </div>
        <button type="button" className="secondary-button" onClick={() => void endDialogue()}>
          대화 끝내기 <kbd>Esc</kbd>
        </button>
      </header>
      <MessageList npcName={npc.name} />
      <ClosingNotice />
      <RecommendationBox />
      <LearnerInput />
    </section>
  );
}
