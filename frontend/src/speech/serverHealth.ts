import { useEffect, useState } from 'react';

/** 로컬 프로토타입 AI 서버(ai/prototype_server)가 알려 주는 준비 상태 */
export interface ServerHealth {
  llmConfigured: boolean;
  llmModel: string | null;
  sttAvailable: boolean;
  sttReady: boolean;
  sttModel: string;
}

let pending: Promise<ServerHealth | null> | null = null;

/**
 * 서버 상태를 한 번 물어 기억한다. 서버가 꺼져 있었으면 다음 호출 때 다시 묻는다.
 * refresh면 기억한 값을 버리고 다시 묻는다(서버 설정을 바꾸고 다시 띄운 경우).
 */
export function fetchServerHealth(refresh = false): Promise<ServerHealth | null> {
  if (refresh) {
    pending = null;
  }
  pending ??= fetch('/api/health')
    .then((response) => (response.ok ? (response.json() as Promise<ServerHealth>) : null))
    .catch(() => null)
    .then((health) => {
      if (!health) {
        pending = null;
      }
      return health;
    });
  return pending;
}

/** 서버 상태. 확인 중이면 undefined, 서버가 꺼져 있으면 null이다. */
export function useServerHealth(): ServerHealth | null | undefined {
  const [health, setHealth] = useState<ServerHealth | null | undefined>(undefined);
  useEffect(() => {
    let isMounted = true;
    void fetchServerHealth().then((result) => {
      if (isMounted) {
        setHealth(result);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);
  return health;
}
