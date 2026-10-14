import { useEffect } from 'react';
import { openingOf } from '../conversation/introLines';
import { useAmbientGreetingStore } from './ambientGreetingStore';
import { NPC_PROFILES } from './npcProfiles';

const ACCEPT_KEY = 'KeyF';
const DISMISS_KEY = 'Escape';

/**
 * 행인이 먼저 건 말과 대답하기/무시하기 선택지. 말을 걸면 마우스 잠금이 풀려 버튼을 누를 수
 * 있고, 키보드로도 고를 수 있다.
 */
export function AmbientGreeting() {
  const greetingNpcId = useAmbientGreetingStore((state) => state.greetingNpcId);
  const acceptGreeting = useAmbientGreetingStore((state) => state.acceptGreeting);
  const dismissGreeting = useAmbientGreetingStore((state) => state.dismissGreeting);

  useEffect(() => {
    if (!greetingNpcId) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) {
        return;
      }
      if (event.code === ACCEPT_KEY) {
        acceptGreeting();
      } else if (event.code === DISMISS_KEY) {
        dismissGreeting();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [greetingNpcId, acceptGreeting, dismissGreeting]);

  if (!greetingNpcId) {
    return null;
  }
  const npc = NPC_PROFILES[greetingNpcId];
  const greeting = openingOf(greetingNpcId, 'AMBIENT_TRIGGER').line;

  return (
    <section
      className="ambient-greeting panel"
      role="dialog"
      aria-label={`${npc.name}가 말을 걸었어요`}
    >
      <p>
        <strong>{npc.name}</strong>
        <span className="dialogue-panel__role"> {npc.roleLabel}</span>
      </p>
      <p className="ambient-greeting__line" lang="en">
        “{greeting.text}”
      </p>
      <div className="ambient-greeting__actions">
        <button type="button" className="primary-button" onClick={acceptGreeting}>
          <kbd>F</kbd> 대답하기
        </button>
        <button type="button" className="secondary-button" onClick={dismissGreeting}>
          무시하고 지나가기 <kbd>Esc</kbd>
        </button>
      </div>
    </section>
  );
}
