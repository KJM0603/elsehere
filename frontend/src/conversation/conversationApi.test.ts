import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUsageSnapshot, setRemainingForDemo } from '../usage/mockUsageServer';
import { endConversation, sendTurn, startConversation } from './conversationApi';
import { ServerApiError } from './serverConversationApi';

const FULL_ALLOWANCE = getUsageSnapshot().allowance;
const CONVERSATION_ID = 'conv_0123456789abcdef';

function jsonResponse(status: number, body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

const SERVER_TURN = {
  npcLine: {
    text: 'Sure! Hot or iced?',
    korean: '좋아요! 따뜻하게요, 아이스로요?',
    expects: 'TEMPERATURE',
  },
  analysis: { intent: 'ORDER_DRINK', slots: {}, usedKorean: true },
  suggestion: 'Can I get a latte, please?',
  recommendation: { words: [{ english: 'iced', korean: '아이스' }], sentences: [] },
  glossary: { sure: '물론이죠' },
  meta: {
    provider: 'llm',
    model: 'qwen/qwen3.8-27b',
    latencyMs: 900,
    tokens: { prompt: 10, completion: 5 },
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  setRemainingForDemo(FULL_ALLOWANCE);
});

describe('conversationApi', () => {
  it('첫 대사를 AI 서버 대화 기록에 넣고, AI 응답과 측정값을 그대로 돌려준다', async () => {
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(jsonResponse(200, { conversationId: CONVERSATION_ID }))
      .mockReturnValueOnce(jsonResponse(200, SERVER_TURN));
    vi.stubGlobal('fetch', fetchMock);

    const started = await startConversation('emma', 'PLAYER_INITIATED');
    expect(started.recommendation.sentences.length).toBeGreaterThan(0);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      npcId: 'emma',
      trigger: 'PLAYER_INITIATED',
      introLine: started.introLine.text,
    });

    const turn = await sendTurn(started.conversationId, '라떼 one please');
    expect(turn.glossary).toEqual({ sure: '물론이죠' });
    expect(turn.meta.latencyMs).toBe(900);
    expect(fetchMock).toHaveBeenLastCalledWith(
      `/api/conversations/${CONVERSATION_ID}/turns`,
      expect.objectContaining({ body: JSON.stringify({ text: '라떼 one please' }) }),
    );
    expect(getUsageSnapshot().remaining).toBe(FULL_ALLOWANCE - 2);
  });

  it('AI 서버가 꺼져 있으면 실행 방법을 알리는 오류를 낸다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    const error = await startConversation('emma', 'PLAYER_INITIATED').catch((caught) => caught);
    expect(error).toBeInstanceOf(ServerApiError);
    expect(error.code).toBe('network_error');
    expect(error.message).toContain('ai/prototype_server/server.py');
    expect(getUsageSnapshot().remaining).toBe(FULL_ALLOWANCE);
  });

  it('AI 키가 없으면 키를 넣는 곳을 알리는 오류를 낸다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => jsonResponse(503, { error: 'provider_not_configured' })),
    );
    const error = await startConversation('alex', 'AMBIENT_TRIGGER').catch((caught) => caught);
    expect(error).toBeInstanceOf(ServerApiError);
    expect(error.message).toContain('GROQ_API_KEY');
  });

  it('AI 응답이 실패하면 사용량을 되돌리고 다시 시도할 수 있게 오류를 낸다', async () => {
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(jsonResponse(200, { conversationId: CONVERSATION_ID }))
      .mockReturnValueOnce(jsonResponse(502, { error: 'provider_http_500' }));
    vi.stubGlobal('fetch', fetchMock);

    const { conversationId } = await startConversation('emma', 'PLAYER_INITIATED');
    await expect(sendTurn(conversationId, 'hello')).rejects.toBeInstanceOf(ServerApiError);
    expect(getUsageSnapshot().remaining).toBe(FULL_ALLOWANCE - 1);
  });

  it('한 마디도 하지 않은 대화는 피드백을 만들지 않고 사용량도 쓰지 않는다', async () => {
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(jsonResponse(200, { conversationId: CONVERSATION_ID }))
      .mockReturnValueOnce(jsonResponse(200, { feedback: null }));
    vi.stubGlobal('fetch', fetchMock);
    const { conversationId } = await startConversation('alex', 'AMBIENT_TRIGGER');
    expect(await endConversation(conversationId)).toBeNull();
    expect(getUsageSnapshot().remaining).toBe(FULL_ALLOWANCE - 1);
  });
});
