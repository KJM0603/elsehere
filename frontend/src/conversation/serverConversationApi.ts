import type { DialogueTrigger } from '../game/gameStore';
import type { NpcId } from '../npc/npcProfiles';
import type { AiResponseMeta, FeedbackSummary, TurnResult } from './types';

/*
 * 로컬 프로토타입 AI 서버(ai/prototype_server)의 대화 API를 부른다. 개발 서버가 /api를
 * 그 서버로 넘긴다. NPC 대사는 서버가 부르는 LLM(기본 Groq)이 만든다.
 */

/** 원인별로 사용자가 할 일을 알려 주는 안내 */
const ERROR_MESSAGES: Record<string, string> = {
  network_error:
    'AI 서버가 꺼져 있어요. 저장소 최상위 폴더에서 python ai/prototype_server/server.py 로 실행해 주세요.',
  provider_not_configured:
    'AI 키가 없어요. 저장소 최상위 .env에 GROQ_API_KEY=... 를 넣고 AI 서버를 다시 실행해 주세요.',
  provider_auth_failed: 'AI 키가 거절됐어요. .env의 GROQ_API_KEY 값을 확인해 주세요.',
  claude_cli_login_required:
    'Groq 키 대신 쓰는 Claude CLI의 로그인이 만료됐어요. 터미널에서 claude 를 실행해 /login 으로 로그인한 뒤 다시 시도해 주세요.',
  provider_cli_failed: 'Claude CLI가 대답하지 못했어요. 다시 시도해 주세요.',
  provider_http_429: 'AI 사용 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.',
  conversation_not_found:
    'AI 서버가 다시 시작돼 이 대화를 잃었어요. 대화를 끝내고 다시 말을 걸어 주세요.',
};

const DEFAULT_ERROR_MESSAGE = 'AI가 응답하지 못했어요. 다시 시도해 주세요.';

/** 서버가 요청을 거절했거나 서버에 닿지 못했다. status 0은 네트워크 오류다. */
export class ServerApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(ERROR_MESSAGES[code] ?? DEFAULT_ERROR_MESSAGE);
    this.name = 'ServerApiError';
    this.status = status;
    this.code = code;
  }
}

async function postJson<T>(path: string, payload: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ServerApiError(0, 'network_error');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    // 개발 서버는 AI 서버가 꺼져 있으면 본문 없이 502·504를 돌려준다.
    const code =
      body && typeof body === 'object' && 'error' in body ? String(body.error) : 'network_error';
    throw new ServerApiError(response.status, code);
  }
  return body as T;
}

export interface ServerTurnResult extends TurnResult {
  meta: AiResponseMeta;
}

export function startServerConversation(
  npcId: NpcId,
  trigger: DialogueTrigger,
  introLine: string,
): Promise<{ conversationId: string }> {
  return postJson('/api/conversations', { npcId, trigger, introLine });
}

export function sendServerTurn(conversationId: string, text: string): Promise<ServerTurnResult> {
  return postJson(`/api/conversations/${conversationId}/turns`, { text });
}

export async function endServerConversation(
  conversationId: string,
): Promise<FeedbackSummary | null> {
  const { feedback } = await postJson<{ feedback: FeedbackSummary | null }>(
    `/api/conversations/${conversationId}/end`,
    {},
  );
  return feedback;
}
