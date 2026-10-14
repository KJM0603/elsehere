import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as conversationApi from '../conversation/conversationApi';
import { AiQuotaExhaustedError, getUsageSnapshot, setRemainingForDemo } from './mockUsageServer';

const FULL_ALLOWANCE = getUsageSnapshot().allowance;

/** 요청 경로에 맞춰 AI 서버 응답을 흉내 낸다. 사용량 정책만 확인하므로 내용은 최소로 둔다. */
function fakeServer(url: string): Promise<Response> {
  const body = url.endsWith('/turns')
    ? {
        npcLine: { text: 'Sure!', korean: '좋아요!', expects: 'OPEN' },
        analysis: { intent: 'GREETING', slots: {}, usedKorean: false },
        suggestion: null,
        recommendation: { words: [], sentences: [] },
        meta: { provider: 'llm', model: 'test', latencyMs: 1, tokens: null },
      }
    : url.endsWith('/end')
      ? { feedback: null }
      : { conversationId: 'conv_0123456789abcdef' };
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(fakeServer));
});

afterEach(() => {
  vi.unstubAllGlobals();
  setRemainingForDemo(FULL_ALLOWANCE);
});

describe('AI 사용량 소진 정책', () => {
  it('사용량이 남아 있으면 AI 작업마다 1씩 차감한다', async () => {
    await conversationApi.startConversation('emma', 'PLAYER_INITIATED');
    expect(getUsageSnapshot().remaining).toBe(FULL_ALLOWANCE - 1);
  });

  it('사용량이 0이면 새 대화를 AI_QUOTA_EXHAUSTED로 거절하고 차감하지 않는다', async () => {
    setRemainingForDemo(0);
    await expect(conversationApi.startConversation('emma', 'PLAYER_INITIATED')).rejects.toThrow(
      AiQuotaExhaustedError,
    );
    expect(getUsageSnapshot()).toMatchObject({
      accessStatus: 'AI_EXHAUSTED',
      remaining: 0,
      resumeAt: null,
    });
  });

  it('대화 도중 소진되면 NPC 응답과 피드백 생성을 모두 거절한다', async () => {
    const { conversationId } = await conversationApi.startConversation('emma', 'PLAYER_INITIATED');
    await conversationApi.sendTurn(conversationId, 'Hello!');
    setRemainingForDemo(0);

    await expect(conversationApi.sendTurn(conversationId, 'Can I get a latte?')).rejects.toThrow(
      AiQuotaExhaustedError,
    );
    await expect(conversationApi.endConversation(conversationId)).rejects.toThrow(
      AiQuotaExhaustedError,
    );
  });

  it('거절된 오류는 장애와 구분되는 코드를 가진다', () => {
    const error = new AiQuotaExhaustedError('NPC_REPLY');
    expect(error.code).toBe('AI_QUOTA_EXHAUSTED');
  });
});
