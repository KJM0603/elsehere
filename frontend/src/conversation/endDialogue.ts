import { useGameStore } from '../game/gameStore';
import { useFeedbackStore } from '../learning/feedbackStore';
import { useConversationStore } from './conversationStore';

/**
 * 대화를 끝낸다. 사용자가 한 마디라도 했으면 3인칭으로 돌아온 화면에 짧은
 * 피드백(REQ-13)을 띄우고, 아니면 곧바로 탐험으로 돌아간다.
 */
export async function endDialogue() {
  const { phase, activeNpcId, leaveDialogue, closeFeedback } = useGameStore.getState();
  if (phase !== 'DIALOGUE_FIRST_PERSON' || !activeNpcId) {
    return;
  }
  const conversation = useConversationStore.getState();
  const hasLearnerTurns = conversation.turns.some((turn) => turn.speaker === 'learner');
  if (!hasLearnerTurns) {
    leaveDialogue();
    await conversation.finish();
    return;
  }

  const feedback = useFeedbackStore.getState();
  feedback.startGenerating();
  leaveDialogue('FEEDBACK_OPTIONAL');
  const summary = await conversation.finish();
  if (!summary) {
    feedback.closeReport();
    closeFeedback();
    return;
  }
  feedback.showReport({
    ...summary,
    id: `feedback_${Date.now()}`,
    npcId: activeNpcId,
    createdAt: new Date().toISOString(),
  });
}
