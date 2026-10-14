import { useGameStore } from '../game/gameStore';
import { useFeedbackStore } from '../learning/feedbackStore';
import { AiQuotaExhaustedError } from '../usage/mockUsageServer';
import { useConversationStore } from './conversationStore';
import { ServerApiError } from './serverConversationApi';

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
  let summary;
  try {
    summary = await conversation.finish();
  } catch (error) {
    if (error instanceof AiQuotaExhaustedError) {
      feedback.showUnavailable(
        'AI 사용량을 모두 사용해 이번 대화의 피드백은 만들지 않았어요. 대화는 정상적으로 끝났어요.',
      );
      return;
    }
    if (error instanceof ServerApiError) {
      feedback.showUnavailable(
        'AI 서버가 응답하지 않아 이번 대화의 피드백은 만들지 못했어요. 대화는 정상적으로 끝났어요.',
      );
      return;
    }
    throw error;
  }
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
