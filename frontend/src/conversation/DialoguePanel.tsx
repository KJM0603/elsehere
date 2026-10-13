import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { NPC_PROFILES } from '../npc/npcProfiles';
import { useConversationStore } from './conversationStore';
import { HintBox } from './HintBox';
import { LearnerInput } from './LearnerInput';
import { MessageList } from './MessageList';

/** 1인칭 대화 화면. ESC 또는 종료 버튼으로 언제든 3인칭 탐험으로 돌아간다(REQ-04). */
export function DialoguePanel() {
  const phase = useGameStore((state) => state.phase);
  const activeNpcId = useGameStore((state) => state.activeNpcId);
  const leaveDialogue = useGameStore((state) => state.leaveDialogue);
  const resetConversation = useConversationStore((state) => state.reset);
  const isOpen = phase === 'DIALOGUE_FIRST_PERSON' && activeNpcId !== null;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        resetConversation();
        leaveDialogue();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, leaveDialogue, resetConversation]);

  if (!isOpen) {
    return null;
  }
  const npc = NPC_PROFILES[activeNpcId];
  const endDialogue = () => {
    resetConversation();
    leaveDialogue();
  };

  return (
    <section className="dialogue-panel panel" aria-label={`${npc.name}와 대화`}>
      <header className="dialogue-panel__header">
        <div>
          <strong>{npc.name}</strong> <span className="dialogue-panel__role">{npc.roleLabel}</span>
          <span className="badge" title="실제 AI 모델이 아닌 규칙 기반 목업 응답입니다">
            목업 AI
          </span>
        </div>
        <button type="button" className="secondary-button" onClick={endDialogue}>
          대화 끝내기 <kbd>Esc</kbd>
        </button>
      </header>
      <MessageList npcName={npc.name} />
      <HintBox />
      <LearnerInput />
    </section>
  );
}
