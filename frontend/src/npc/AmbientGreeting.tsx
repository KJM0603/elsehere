import { useEffect } from 'react';
import { openingOf } from '../conversation/introLines';
import { useAmbientGreetingStore } from './ambientGreetingStore';
import { NPC_PROFILES } from './npcProfiles';

const ACCEPT_KEY = 'KeyF';

/** 행인이 먼저 건 말과 대답하기/무시하기 선택지 */
export function AmbientGreeting() {
  const greetingNpcId = useAmbientGreetingStore((state) => state.greetingNpcId);
  const acceptGreeting = useAmbientGreetingStore((state) => state.acceptGreeting);
  const dismissGreeting = useAmbientGreetingStore((state) => state.dismissGreeting);

  useEffect(() => {
    if (!greetingNpcId) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === ACCEPT_KEY && !event.repeat) {
        acceptGreeting();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [greetingNpcId, acceptGreeting]);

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
          무시하고 지나가기
        </button>
      </div>
    </section>
  );
}
