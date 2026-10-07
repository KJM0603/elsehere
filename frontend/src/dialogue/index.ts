import './dialogue.css';
import { DialogueController } from './DialogueController';
import type { EngineFactory } from './DialogueController';

export type { EngineFactory } from './DialogueController';
export type { ConversationEngine, EngineChoice, EngineResult, EngineTurn, LearnerUtterance } from './engine';
export { ScriptedConversationEngine } from './engine';
export { matchesFreeInput, normalizeAnswer } from './textMatcher';

let controller: DialogueController | null = null;

/**
 * 대화창을 한 번만 만들고 'npc:interact' 이벤트를 기다립니다.
 * createEngine을 넘기면 대본 엔진 대신 그 엔진(예: AI 서버 엔진)으로 대화합니다.
 */
export function mountDialogue(root: HTMLElement, createEngine?: EngineFactory): void {
  if (controller) return;
  controller = new DialogueController(root, createEngine);
}
