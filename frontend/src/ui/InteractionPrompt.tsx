import { useEffect } from 'react';
import { useGameStore } from '../game/gameStore';
import { findInteraction } from '../game/interactions';

const INTERACT_KEY = 'KeyF';

export function InteractionPrompt() {
  const nearbyInteractionId = useGameStore((state) => state.nearbyInteractionId);
  const interaction = findInteraction(nearbyInteractionId);

  useEffect(() => {
    if (!interaction) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === INTERACT_KEY && !event.repeat) {
        interaction.run();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [interaction]);

  if (!interaction) {
    return null;
  }
  return (
    <button type="button" className="interaction-prompt" onClick={interaction.run}>
      <kbd>F</kbd> {interaction.label}
    </button>
  );
}
