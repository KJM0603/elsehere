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
      <RecommendationBox />
      <LearnerInput />
    </section>
  );
}
