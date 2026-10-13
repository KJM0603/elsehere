import { useUsageStore } from './usageStore';

/** 서버가 알려 준 남은 AI 사용량(REQ-29). 시연용 한도라는 것을 함께 표시한다. */
export function UsageBadge() {
  const usage = useUsageStore((state) => state.usage);
  const isExhausted = usage.accessStatus === 'AI_EXHAUSTED';

  return (
    <span
      className={isExhausted ? 'usage-badge usage-badge--exhausted' : 'usage-badge'}
      title="무료 한도와 갱신 주기는 아직 정해지지 않았습니다. 시연용 값입니다."
    >
      {isExhausted ? 'AI 사용량 소진' : `AI 사용 가능 ${usage.remaining}/${usage.allowance}`}
      <span className="usage-badge__note">시연용</span>
    </span>
  );
}
